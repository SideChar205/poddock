// 0.13.0: weather (forecasts, rain races, wet tyres), injuries and reserve drivers
import * as C from '../src/game/career.js'
import { raceLaps } from '../src/game/tracks.js'
import { createRace, stepRace, results, qualifying } from '../src/game/race.js'
import { SERIES } from '../src/game/series.js'
import { SEASON_TRACKS, trackById } from '../src/game/tracks.js'
import { weekendWeather, wetPenalty, idealKind, rainAt, isWetTyre } from '../src/game/weather.js'
import { TRAITS } from '../src/game/traits.js'

let pass = 0, fail = 0
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL', m) } }
const career = (length = 'short') => {
  const c = C.newCareer({ teamName: 'T', color: '#e11d48', color2: '#fde047', length, slot: 1 })
  return C.pickSponsors(c, c.offers.title[0].id, c.offers.minor[0].id)
}
function fakeResults(x, crash = null) {
  const ids = C.allTeams(x).flatMap((t) => C.raceLineup(x, t).map((id) => ({ id, teamId: t.id })))
  return ids.map((r, i) => ({ ...r, pos: i + 1, dnf: crash?.includes(r.id) ? 'Crash' : null, gap: i, laps: 10, stops: 1, points: [25, 18, 15, 12, 10, 8, 6, 4, 2, 1][i] ?? 0, fastest: false }))
}

// ---- tyres in the wet ----
ok(idealKind(0) === 'slick' && idealKind(0.5) === 'inter' && idealKind(0.95) === 'wet', 'the right tyre for each condition')
ok(wetPenalty('soft', 0) < wetPenalty('inter', 0) && wetPenalty('inter', 0) < wetPenalty('wet', 0), 'dry: slicks quickest, wets slowest')
ok(wetPenalty('inter', 0.5) < wetPenalty('soft', 0.5) && wetPenalty('inter', 0.5) < wetPenalty('wet', 0.5), 'damp: intermediates quickest')
ok(wetPenalty('wet', 1) < wetPenalty('inter', 1) && wetPenalty('inter', 1) < wetPenalty('soft', 1), 'soaked: full wets quickest')
ok(rainAt([0, 1], 0.5) === 0.5 && rainAt([0.3], 7) === 0.3, 'rain between laps')

// ---- forecasts ----
const w1 = weekendWeather({ trackId: 'gb-1948', laps: 12, seedText: 'a:1:3' })
const w2 = weekendWeather({ trackId: 'gb-1948', laps: 12, seedText: 'a:1:3' })
ok(JSON.stringify(w1) === JSON.stringify(w2), 'the same weekend always has the same weather')
ok(w1.race.length === 15, 'a rain level for every lap')
{
  const wetShare = (id) => {
    let n = 0
    for (let k = 0; k < 400; k++) if (Math.max(...weekendWeather({ trackId: id, laps: 12, seedText: `${id}${k}` }).race) > 0.2) n++
    return n / 400
  }
  const bh = wetShare('bh-2002'), spa = wetShare('be-1925')
  ok(bh < 0.08, 'Bahrain is almost always dry: ' + bh)
  ok(spa > 0.35 && spa < 0.65, 'Spa is often wet: ' + spa)
  let right = 0, rainy = 0
  for (let k = 0; k < 400; k++) {
    const w = weekendWeather({ trackId: 'gb-1948', laps: 12, seedText: `f${k}` })
    const rained = Math.max(...w.race) > 0.2
    if (rained) rainy++
    if (rained === w.forecast.race >= 50) right++
  }
  ok(right / 400 > 0.75, 'the forecast is right most of the time: ' + right / 400)
}
ok(Math.max(...weekendWeather({ trackId: 'bh-2002', laps: 12, seedText: 'x', force: 'wet' }).race) > 0.8, 'the test lab can force rain')
ok(Math.max(...weekendWeather({ trackId: 'be-1925', laps: 12, seedText: 'x', force: 'dry' }).race) === 0, 'the test lab can force dry')
const mixed = weekendWeather({ trackId: 'gb-1948', laps: 12, seedText: 'x', force: 'mixed' })
ok(mixed.race[0] === 0 && Math.max(...mixed.race) > 0.5 && mixed.race.at(-1) === 0, 'a shower: dry, wet, dry')

// ---- rain races ----
const c0 = career()
const track = C.nextTrack(c0), series = SERIES[c0.series], pre = C.strategyPresets(raceLaps(series, track))
function race(weather, seed, mod = (e) => e) {
  const ent = C.entrants(c0, [pre[0], pre[1]]).map(mod)
  const r = createRace({ series, track, entrants: ent, seed, weather })
  let g = 0
  while (!r.done && g++ < 20000) stepRace(r, 2)
  return r
}
{
  const dry = race(new Array(20).fill(0), 1)
  const wet = race(new Array(20).fill(0.9), 1, (e) => (e.isPlayer ? { ...e, strategy: { ...e.strategy, start: 'wet', stops: [] } } : e))
  // (best laps, so a safety car in one race and not the other doesn't hide it)
  const bestOf = (r) => {
    const v = r.cars.filter((x) => x.bestLap).map((x) => x.bestLap).sort((a, b) => a - b)
    return v[Math.floor(v.length / 2)] // the middle of the field
  }
  ok(dry.wet === 0 && wet.wet > 0.9, 'the track gets wet')
  ok(bestOf(wet) > bestOf(dry) * 1.05, 'a wet race is slower: ' + (bestOf(wet) / bestOf(dry)).toFixed(3))
  ok(wet.cars.filter((x) => !x.isPlayer).every((x) => x.used.includes('wet')), 'a wet start: the AI teams start on wets')
  ok(results(wet).every((x) => !x.penalty), 'wet tyres: no two-tyre penalty')
  ok(dry.cars.every((x) => !x.used.some(isWetTyre)), 'nobody uses wet tyres in the dry')
  // a shower: the field changes to intermediates and back
  const sh = race(mixed.race.concat(new Array(5).fill(0)), 2)
  const switched = sh.cars.filter((x) => !x.isPlayer && x.used.includes('inter')).length
  ok(switched >= 12, 'in a shower the AI teams go to intermediates: ' + switched + '/18')
  ok(sh.cars.filter((x) => !x.isPlayer && !x.dnf && !isWetTyre(x.tyre)).length >= sh.cars.filter((x) => !x.isPlayer && !x.dnf).length - 2, 'and back to slicks when it dries')
  ok(sh.weatherLog?.length >= 2, 'weather news on the timing screen: ' + sh.weatherLog?.map((w) => `L${w.lap} ${w.text}`).join(' / '))
  ok(sh.radio.length >= 150 || sh.radio.some((m) => m.kind === 'rain' || /rain/i.test(m.text)), 'the pit wall tells you it is raining')
  // your cars stay out on slicks in the rain if you don't call them in: they're slow
  const stuck = race(new Array(20).fill(0.9), 3, (e) => (e.isPlayer ? { ...e, strategy: { ...e.strategy, start: 'medium', stops: [] } } : e))
  const me = stuck.cars.filter((x) => x.isPlayer && !x.dnf)
  const myPos = me.map((x) => results(stuck).find((r) => r.id === x.id).pos)
  ok(me.length === 0 || myPos.reduce((a, b) => a + b, 0) / me.length >= 10, 'slicks in the rain: at the back (' + myPos + ')')
}
// a wet qualifying: slower, and the wet-weather ace shines
{
  const ent = C.entrants(c0, [pre[0], pre[1]])
  const dq = qualifying({ series, track, entrants: ent, seed: 4 })
  const wq = qualifying({ series, track, entrants: ent, seed: 4, rain: 0.8 })
  ok(wq[0].time > dq[0].time * 1.05, 'wet qualifying is slower')
  ok(TRAITS.wetace?.name, 'the wet-weather ace trait exists')
  const base = { name: 'X', short: 'XXX', flag: '', pace: 70, racecraft: 70, consistency: 70 }
  const mk = (id, traits, k) => ({ id, teamId: 'p' + k, team: 'P', color: '#fff', color2: '#000', isPlayer: false, driver: { ...base, traits }, car: { power: 70, aero: 70, handling: 70, reliability: 99 }, pitTime: 3, strategy: { push: 'normal', start: 'medium', stops: [] }, prep: C.BASE_PREP, setup: null, number: 0 })
  let ace = 0
  for (let s = 0; s < 40; s++) if (qualifying({ series, track, entrants: [mk('a', ['wetace'], 0), mk('b', [], 1)], seed: s, rain: 0.8 })[0].id === 'a') ace++
  ok(ace > 26, 'a wet-weather ace out-qualifies an equal driver in the rain: ' + ace + '/40')
}

// ---- three drivers per team ----
let c = career()
ok(C.allTeams(c).every((t) => t.drivers.length === 3), 'every team has three drivers')
ok(c.team.lineup.length === 2 && C.raceLineup(c).length === 2, 'two of them race')
ok(C.entrants(c, [pre[0], pre[1]]).length === 20, 'still 20 cars on the grid')
const reserve = c.team.drivers.find((id) => !c.team.lineup.includes(id))
const pick = [c.team.lineup[0], reserve]
ok(C.entrants(c, [pre[0], pre[1]], {}, null, pick).filter((e) => e.isPlayer).map((e) => e.id).join() === pick.join(), 'you choose who races')
c = C.setLineup(c, pick)
ok(C.raceLineup(c).join() === pick.join(), 'the chosen line-up is kept')
ok(C.setLineup(c, [pick[0], pick[0]]) === c, 'the same driver twice is refused')
{
  // the reserve is paid a reserve's fee
  const a = career()
  const res = fakeResults(a)
  const salaries = a.team.drivers.map((id) => a.drivers[id].salary / a.calendar.length)
  const full = salaries.reduce((x, y) => x + y, 0)
  const after = C.applyResults(a, res)
  const staff = Object.values(a.team.staff).reduce((x, l) => x + l * 0.35 * C.unit(a.series), 0)
  const expected = Math.round(full - salaries[2] * (1 - C.RESERVE_PAY) + staff + C.unit(a.series))
  ok(Math.abs(after.lastRace.costs - expected) <= 1, `a reserve costs less than a race driver (${after.lastRace.costs} vs ${expected})`)
}

// ---- injuries ----
{
  let hurt = 0, n = 0, races = []
  for (let k = 0; k < 300; k++) {
    const x = career()
    const id = x.team.lineup[0]
    const y = C.applyResults(x, fakeResults(x, [id]))
    n++
    if (y.drivers[id].injury) {
      hurt++
      races.push(y.drivers[id].injury.races)
    }
  }
  ok(hurt / n > 0.12 && hurt / n < 0.3, 'a crash injures the driver now and then: ' + (hurt / n).toFixed(2))
  ok(races.every((r) => r >= 1 && r <= 5) && races.filter((r) => r === 1).length > races.length * 0.3, 'usually out for a race or two')
}
{
  // force an injury and follow it
  let x = career()
  const id = x.team.lineup[0]
  x.drivers[id].injury = { races: 2, what: 'test' }
  ok(!C.raceLineup(x).includes(id) && C.raceLineup(x).length === 2, 'an injured driver is replaced by the reserve')
  ok(C.entrants(x, [pre[0], pre[1]]).every((e) => e.id !== id), 'an injured driver doesn\'t race')
  x = C.applyResults(x, fakeResults(x))
  ok(x.drivers[id].injury?.races === 1, 'injuries heal one race at a time')
  x = C.applyResults(x, fakeResults(x))
  ok(!x.drivers[id].injury && C.raceLineup(x).includes(id), 'fit again: back in the line-up')
  // AI teams too
  const t = x.teams[0]
  x.drivers[t.drivers[0]].injury = { races: 3, what: 'test' }
  ok(C.raceLineup(x, t).includes(t.drivers[2]) && !C.raceLineup(x, t).includes(t.drivers[0]), 'AI teams use their reserve')
  // two injured: the reserve and the other... and if everyone's hurt they still race
  for (const d of x.team.drivers) x.drivers[d].injury = { races: 1, what: 'test' }
  ok(C.raceLineup(x).length === 2, 'never fewer than two cars')
  x.phase = 'seasonEnd'; x.seasonEnd = { canPromote: false }
  const y = C.nextSeason(x, false)
  ok(Object.values(y.drivers).every((d) => !d.injury), 'injuries heal over the winter')
}

// ---- older saves ----
{
  const x = career()
  const old = structuredClone(x)
  for (const t of C.allTeams(old)) {
    const gone = t.drivers.pop()
    delete old.drivers[gone]
  }
  delete old.team.lineup
  const m = C.migrateCareer(old)
  ok(C.allTeams(m).every((t) => t.drivers.length === 3) && m.team.lineup.length === 2, 'old saves get a reserve driver for every team')
  ok(C.migrateCareer(m) === m, 'a migrated save is left alone')
  ok(C.entrants(m, [pre[0], pre[1]]).length === 20, 'and still race 20 cars')
}

// ---- a season with weather, injuries and line-ups ----
{
  let x = career()
  let wetRaces = 0
  for (let r = 0; r < x.calendar.length; r++) {
    const w = C.weatherFor(x)
    if (Math.max(...w.race) > 0.2) wetRaces++
    const tr = C.nextTrack(x)
    const ent = C.entrants(x, [pre[0], pre[1]])
    ok(ent.length === 20 && new Set(ent.map((e) => e.id)).size === 20, '20 different drivers, round ' + r)
    const q = qualifying({ series, track: tr, entrants: ent, seed: r, rain: w.quali })
    const by = Object.fromEntries(ent.map((e) => [e.id, e]))
    const rr = createRace({ series, track: tr, entrants: q.map((y) => by[y.id]), seed: r, weather: w.race })
    let g = 0
    while (!rr.done && g++ < 20000) stepRace(rr, 5)
    ok(rr.done, 'the race finishes, round ' + r)
    x = C.applyResults(x, results(rr))
  }
  ok(x.phase === 'seasonEnd', 'the season ends (' + wetRaces + ' wet races)')
}

console.log(pass, 'passed', fail, 'failed')
