// Cars have hitboxes (src/game/hitbox.js: 5.6 m by 2.0 m, laid along the track). No two cars' boxes may ever overlap,
// during overtaking moves, side by side, behind the safety car, anywhere, apart from cars in the pit lane / pit entry and exit.
import * as C from '../src/game/career.js'
import { createRace, stepRace, qualifying } from '../src/game/race.js'
import { carsOverlap, boxOf, alongGap, CAR_LEN_M, CAR_BODY_M } from '../src/game/hitbox.js'
import { SERIES } from '../src/game/series.js'
import { SEASON_TRACKS } from '../src/game/tracks.js'
let pass = 0, fail = 0, closest = Infinity, steps = 0, moves = 0
const ok = (c, m) => { if (c) pass++; else { fail++; if (fail < 8) console.log('FAIL', m) } }
for (let r = 0; r < 10; r++) {
  let c = C.newCareer({ teamName: 'T', color: '#e11d48', color2: '#fde047', length: 'short', slot: 1 })
  c = { ...c, series: 'wgp' }
  const series = SERIES.wgp
  const track = SEASON_TRACKS[(r * 3) % SEASON_TRACKS.length]
  const pre = C.strategyPresets(series.laps)
  let ent = C.entrants(c, [pre[0], pre[1]])
  const q = qualifying({ series, track, entrants: ent, seed: r })
  const by = Object.fromEntries(ent.map((e) => [e.id, e]))
  ent = q.map((x) => by[x.id])
  const race = createRace({ series, track, entrants: ent, seed: r })
  const g = race.geo
  let bad = 0
  for (let k = 0; k < 4000 && !race.done; k++) {
    stepRace(race, 0.5)
    const run = race.cars.filter((x) => !x.dnf && !x.finished && x.pitTimer <= 0 && x.progress > 0.02 && !x.merging && !x.entering)
    steps++
    for (let i = 0; i < run.length; i++) for (let j = i + 1; j < run.length; j++) {
      const a = run[i], b = run[j]
      const gap = Math.abs(alongGap(g, boxOf(g, a), boxOf(g, b)))
      if (Math.abs((a.off ?? 0) - (b.off ?? 0)) < CAR_BODY_M) closest = Math.min(closest, gap) // in the same line: how close nose to tail
      if (carsOverlap(g, a, b)) {
        bad++
        if (a.move || b.move) moves++
        if (bad <= 2) console.log('  ', track.id, 't', race.t, a.driver.short, b.driver.short, 'along', gap.toFixed(2), 'across', Math.abs(a.off - b.off).toFixed(2), 'lap', a.lap, 'sc', !!race.sc, 'moves', !!a.move, !!b.move)
      }
    }
  }
  ok(bad === 0, `${track.id}: ${bad} moments with two cars' hitboxes overlapping`)
}
console.log('closest nose-to-tail in the same line (m):', closest.toFixed(2), '(a car is', CAR_LEN_M, 'm long)')
console.log(pass, 'passed', fail, 'failed')
if (fail) process.exit(1)
