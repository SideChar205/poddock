// Team radio: only your cars talk, messages make sense, nothing is left unfilled, and it never changes a race.
import * as C from '../src/game/career.js'
import { createRace, stepRace, command, results, qualifying, baseLapTime } from '../src/game/race.js'
import { KINDS, voiceOf } from '../src/game/radio.js'
import { SERIES } from '../src/game/series.js'
import { SEASON_TRACKS } from '../src/game/tracks.js'
let pass = 0, fail = 0
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL', m) } }

// 1. every message template only uses placeholders the game fills in
const KNOWN = new Set(['r', 'tyre', 'gap', 'pos', 'part', 'lap'])
for (const [kind, k] of Object.entries(KINDS)) {
  const lines = [...(k.team ?? []), ...Object.values(k.driver ?? {}).flat()]
  ok(lines.length > 0, kind + ' has lines')
  ok(!k.driver || ['plain', 'calm', 'fiery'].every((v) => k.driver[v]?.length), kind + ' has all three voices')
  for (const l of lines) for (const [, p] of l.matchAll(/\{(\w+)\}/g)) ok(KNOWN.has(p), kind + ' uses unknown placeholder ' + p)
}
ok(voiceOf({ traits: ['cool'] }) === 'calm' && voiceOf({ traits: ['wild'] }) === 'fiery' && voiceOf({ traits: [] }) === 'plain', 'voices follow traits')

// 2. races: radio only from your cars, filled in, in time order
const seen = {}
// careers and AI strategies are random, so a weekend is set up once and can then be raced more than once
const setup = (r) => {
  const c = C.newCareer({ teamName: 'T', color: '#e11d48', color2: '#fde047', length: ['short', 'medium', 'long'][r % 3], slot: 1 })
  const series = SERIES[c.series]
  const track = SEASON_TRACKS[r % SEASON_TRACKS.length]
  const pre = C.strategyPresets(series.laps)
  let ent = C.entrants(c, [pre[0], pre[1]])
  const q = qualifying({ series, track, entrants: ent, seed: r })
  const by = Object.fromEntries(ent.map((e) => [e.id, e]))
  ent = q.map((x) => by[x.id])
  return { series, track, ent, r }
}
const run = (r, weekend = setup(r)) => {
  const { series, track, ent } = weekend
  const race = createRace({ series, track, entrants: ent, seed: r + 50 })
  // some pit wall calls on the way
  const mine = race.cars.filter((x) => x.isPlayer)
  let g = 0
  while (!race.done && g++ < 20000) {
    stepRace(race, 1)
    if (g === 60) { command(race, mine[0].id, { order: 'attack' }); command(race, mine[1].id, { push: 'save' }) }
    if (g === 120) { command(race, mine[0].id, { order: null }); command(race, mine[1].id, { box: 'hard' }) }
    if (g === 130) command(race, mine[1].id, { box: null })
  }
  return race
}
for (let r = 0; r < 12; r++) {
  const race = run(r)
  ok(race.done, 'race finishes ' + r)
  ok(race.radio.length > 3, 'there is chatter on the radio: ' + race.radio.length)
  ok(race.radio.every((m) => race.cars.find((c) => c.id === m.car)?.isPlayer), 'only your cars talk')
  ok(race.radio.every((m) => m.text && !/[{}]/.test(m.text)), 'no empty or unfilled messages: ' + race.radio.find((m) => /[{}]/.test(m.text))?.text)
  ok(race.radio.every((m, i, a) => i === 0 || (m.t >= a[i - 1].t - 1e-9 && m.id > a[i - 1].id)), 'in time order')
  ok(race.radio.length <= 150, 'log is capped')
  // (a long official race fills the capped log, and the oldest messages go first)
  ok(race.radio.length >= 150 || race.radio.some((m) => m.kind === 'grid'), 'radio check on the grid')
  ok(race.radio.some((m) => m.who === 'team') && race.radio.some((m) => m.who === 'driver'), 'both sides speak')
  for (const m of race.radio) seen[m.kind] = (seen[m.kind] ?? 0) + 1
}
ok(seen.attack > 0 && seen.saveOn > 0 && seen.boxAck > 0, 'pit wall calls get an answer: ' + JSON.stringify(seen))
ok(['win', 'podium', 'points', 'finishLow'].some((k) => seen[k] > 0), 'finishing messages')

// 3. the same seed gives the same race and the same radio (it never uses the race's random numbers)
const w = setup(3)
const a = run(3, w)
const b = run(3, w)
ok(JSON.stringify(results(a)) === JSON.stringify(results(b)), 'same seed, same result')
ok(JSON.stringify(a.radio) === JSON.stringify(b.radio), 'same seed, same radio')

// 4. practice: programme changes are acknowledged, and a repeat is not spammed
const c = C.newCareer({ teamName: 'T', color: '#e11d48', color2: '#fde047', length: 'medium', slot: 1 })
const series = SERIES[c.series]
const track = SEASON_TRACKS[0]
const pre = C.strategyPresets(series.laps)
const prac = createRace({ series, track, entrants: C.entrants(c, [pre[0], pre[1]]), seed: 4, practice: Math.round(baseLapTime(series, track) * 7) })
const [p1] = prac.cars.filter((x) => x.isPlayer)
command(prac, p1.id, { program: 'quali' })
command(prac, p1.id, { program: 'quali' })
ok(prac.radio.filter((m) => m.kind === 'progQuali' && m.who === 'team').length === 1, 'the same programme twice only gets one call')
ok(!prac.radio.some((m) => m.kind === 'grid'), 'no grid radio check in practice')

console.log('radio kinds heard:', seen)
console.log(pass, 'passed', fail, 'failed')
if (fail) process.exit(1)
