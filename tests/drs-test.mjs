// Official circuits and DRS: the official Melbourne circuit (numbered turns, sectors, DRS zones, speed trap) and the
// DRS rules in the race: only in activation zones, only after a detection point within a second, not in the first two
// laps, not behind the safety car or for two laps after it, not on a wet track.
import * as C from '../src/game/career.js'
import { createRace, stepRace, qualifying, leaderLap, PIT_LANE, PIT_LIMIT_MS, pitDriveTime } from '../src/game/race.js'
import { distanceAt } from '../src/game/profile.js'
import { SERIES } from '../src/game/series.js'
import { trackById, trackGeometry, SEASON_TRACKS, TRACKS, raceLaps } from '../src/game/tracks.js'
import { REAL_TRACKS } from '../src/game/realTracks.js'
import { OFFICIAL_TRACKS } from '../src/game/officialTracks.js'
import { bridgeHeight } from '../src/game/elevation.js'
let pass = 0, fail = 0
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL', m) } }

// ---- the official circuit's data ----
for (const t of OFFICIAL_TRACKS) {
  ok(t.official === true, t.id + ' is marked official')
  ok(trackById(t.id) === t && TRACKS.includes(t), t.id + ' is in the track list')
  ok(t.turns.length >= 1 && t.turns.every((x, i) => x.n === i + 1 && (x.side === 'L' || x.side === 'R') && x.at >= 0 && x.at < 1), t.id + ': turns are numbered in order')
  ok(t.turns.every((x, i) => i === 0 || x.at > t.turns[i - 1].at), t.id + ': turns run in lap order')
  ok(t.sectorsAt.length === 2 && 0 < t.sectorsAt[0] && t.sectorsAt[0] < t.sectorsAt[1] && t.sectorsAt[1] < 1, t.id + ': sectors')
  ok(t.speedTrap > 0 && t.speedTrap < 1, t.id + ': speed trap')
  ok(t.drs.detections.length >= 1 && t.drs.zones.length >= 1 && t.drs.zones.every((z) => z.det >= 0 && z.det < t.drs.detections.length), t.id + ': DRS zones belong to a detection point')
  ok(t.drs.detections.every((d) => d > 0 && d < 1) && t.drs.zones.every((z) => z.from >= 0 && z.from < 1 && z.to >= 0 && z.to < 1 && z.from !== z.to), t.id + ': DRS points are on the lap')
  ok(SEASON_TRACKS.includes(t) && (!t.replaces || (trackById(t.replaces) && !SEASON_TRACKS.some((x) => x.id === t.replaces))), t.id + ' is in the calendar' + (t.replaces ? ' in the place of ' + t.replaces + ' (which still loads)' : ''))
  ok(SEASON_TRACKS.length === REAL_TRACKS.length + OFFICIAL_TRACKS.filter((o) => !o.replaces).length, 'the calendar has the real circuits plus the official ones that replace none')
  const g = trackGeometry(t)
  ok(Math.abs(g.length - t.length) < 1, t.id + ': the lap is the official length (' + t.length + ' m)')
  ok(g.info?.official && g.info.drs.zones.length === t.drs.zones.length, t.id + ': the geometry carries the official info')
  ok(g.info.drs.zones.every((z) => z.fromClock >= 0 && z.fromClock < 1 && z.toClock >= 0 && z.toClock < 1), t.id + ': zone clocks')
  // each zone is a straight: long, and the cars are quick there
  for (const z of g.info.drs.zones) {
    const len = ((z.to - z.from + 1) % 1) * g.length
    ok(len > 300, t.id + ' zone ' + z.n + ' is ' + Math.round(len) + ' m long')
    const mid = (z.from + ((z.to - z.from + 1) % 1) / 2) % 1
    const i = Math.floor(mid * g.profile.v.length)
    ok(g.profile.v[i] * 3.6 > 200, t.id + ' zone ' + z.n + ' is quick: ' + Math.round(g.profile.v[i] * 3.6) + ' km/h in the middle')
  }
}
const mel = trackById('au-1996')
ok(mel.facts.record.time === '1:24.125' && mel.turns.length === 14 && mel.drs.zones.length === 4 && mel.drs.detections.length === 2, 'Melbourne: 14 turns, 4 DRS zones, 2 detection points, the lap record')

const sha = trackById('cn-2004-f1')
ok(sha.facts.record.time === '1:32.238' && sha.turns.length === 16 && sha.drs.zones.length === 2 && sha.drs.detections.length === 2 && sha.facts.laps === 56, 'Shanghai: 16 turns, 2 DRS zones, 2 detection points, 56 laps, the lap record')

const suz = trackById('jp-1987')
ok(suz.facts.record.time === '1:30.983' && suz.turns.length === 18 && suz.drs.zones.length === 1 && suz.drs.detections.length === 1 && suz.facts.laps === 53 && !suz.replaces, 'Suzuka: 18 turns, 1 DRS zone, 1 detection point, 53 laps, the lap record, replaces nothing')

// ---- Suzuka crosses itself: the bridge must be where the lap crosses itself, and nowhere else ----
{
  const g = trackGeometry(suz), n = g.pts.length
  const hits = []
  const X = (a, b, c, d) => { const r = [b[0] - a[0], b[1] - a[1]], q = [d[0] - c[0], d[1] - c[1]]; const den = r[0] * q[1] - r[1] * q[0]; if (Math.abs(den) < 1e-9) return false; const t = ((c[0] - a[0]) * q[1] - (c[1] - a[1]) * q[0]) / den, u = ((c[0] - a[0]) * r[1] - (c[1] - a[1]) * r[0]) / den; return t >= 0 && t < 1 && u >= 0 && u < 1 }
  for (let i = 0; i < n; i++) for (let j = i + 60; j < n; j++) { if (i < 60 && j > n - 60) continue; if (X(g.pts[i], g.pts[(i + 1) % n], g.pts[j], g.pts[(j + 1) % n])) hits.push([g.cum[i], g.cum[j]]) }
  const merged = hits.filter((h, k) => k === 0 || Math.abs(h[0] - hits[k - 1][0]) > 20)
  ok(merged.length === 1, 'the Suzuka lap crosses itself once (' + merged.length + ')')
  const over = merged[0] ? merged[0][0] : -1
  ok(Math.abs(suz.bridge.at * g.length - over) < 40, 'the bridge is on the Degner road, where the lap crosses itself (' + Math.round(suz.bridge.at * g.length) + ' m, crossing at ' + Math.round(over) + ' m)')
  const t9 = suz.turns[8].at * g.length, t10 = suz.turns[9].at * g.length
  ok(Math.abs(over - t9) < 100 && over < t10, 'the crossing is at turn 9, before turn 10 (turn 9 at ' + Math.round(t9) + ' m)')
  ok(merged[0] && over / g.length > suz.sectorsAt[0] && over / g.length < suz.sectorsAt[1] && merged[0][1] / g.length > suz.sectorsAt[1], 'the road on top is in sector 2 and the road underneath is the back straight (sector 3)')
  const b = suz.bridge
  ok(bridgeHeight(b, b.at) === b.height && bridgeHeight(b, b.at + b.half + b.ramp + 0.001) === 0 && bridgeHeight(b, b.at - b.half - b.ramp - 0.001) === 0 && bridgeHeight(b, 0.3) === 0 && bridgeHeight(null, 0.5) === 0, 'the bridge is high on top, flat ground away from it')
  let mono = true, prev = 0
  for (let k = 0; k <= 50; k++) { const h = bridgeHeight(b, b.at - b.half - b.ramp + (b.ramp * k) / 50); if (h < prev - 1e-9) mono = false; prev = h }
  ok(mono && b.height > 4 && b.height < 9, 'the ramp rises smoothly to a sensible height (' + b.height + ' m)')
  ok(g.bridge === suz.bridge && !trackGeometry(mel).bridge, 'only Suzuka has a bridge')
}

// ---- official circuits run the official laps ----
ok(raceLaps(SERIES.wgp, mel) === 58 && raceLaps(SERIES.pro, mel) === 58 && raceLaps(SERIES.wgp, sha) === 56 && raceLaps(SERIES.kart, suz) === 53, 'official circuits use their official laps whatever the series')
ok(raceLaps(SERIES.wgp, trackById('bh-2002')) === SERIES.wgp.laps && raceLaps(SERIES.kart, trackById('au-1953')) === SERIES.kart.laps, 'other circuits use the laps of the series')
ok(OFFICIAL_TRACKS.every((t) => t.facts.laps * t.length / 1000 > t.facts.raceKm - 0.5 && t.facts.laps * t.length / 1000 < t.facts.raceKm + 0.5), 'laps times length match the official race distance')

// ---- older saves move to the official circuit ----
{
  const c = C.newCareer({ teamName: 'Test', color: '#e11d48', color2: '#fde047', length: 'short', slot: 1 })
  c.calendar = [{ trackId: 'au-1953', done: true }, { trackId: 'au-1953', done: false }, { trackId: 'bh-2002', done: false }]
  const m = C.migrateCareer(c)
  ok(m.calendar[0].trackId === 'au-1953' && m.calendar[1].trackId === 'au-1996' && m.calendar[2].trackId === 'bh-2002', 'a save with Albert Park still to come moves to the official Melbourne; played rounds stay')
  c.calendar = [{ trackId: 'cn-2004', done: false }]
  ok(C.migrateCareer(c).calendar[0].trackId === 'cn-2004-f1', 'a save with Shanghai still to come moves to the official Shanghai')
}

// ---- DRS in races ----
const careerFor = () => ({ ...C.newCareer({ teamName: 'T', color: '#e11d48', color2: '#fde047', length: 'short', slot: 1 }), series: 'wgp' })
function setup(trackId, seed) {
  const c = careerFor(), series = SERIES.wgp, track = trackById(trackId)
  const pre = C.strategyPresets(series.laps)
  let ent = C.entrants(c, [pre[0], pre[1]])
  const q = qualifying({ series, track, entrants: ent, seed }); const by = Object.fromEntries(ent.map((e) => [e.id, e])); ent = q.map((x) => by[x.id])
  return { series, track, entrants: ent, seed: 70 + seed }
}
const makeRace = (trackId, seed, opts = {}) => createRace({ ...setup(trackId, seed), ...opts })
const frac = (x) => ((x % 1) + 1) % 1
// (the check runs after a whole step (two substeps), the car has moved on since it was given DRS: a small allowance after the zone end)
const SLACK = 0.008
const inZone = (p, z) => { const to = (z.to + SLACK) % 1; return z.from <= to ? p >= z.from && p < to : p >= z.from || p < to }
function run(race, check) {
  for (let k = 0; k < 20000 && !race.done; k++) { stepRace(race, 0.5); for (const car of race.cars) check(car, race) }
}
{
  let used = 0, outside = 0, early = 0, underSc = 0, wetUse = 0, beforeRestart = 0, scs = 0, trapBad = 0
  for (let r = 0; r < 8; r++) {
    const race = makeRace('au-1996', r)
    ok(race.drs && race.drs.zones.length === 4 && race.drs.dets.length === 2 && race.trapAt > 0, 'a Melbourne race has DRS')
    ok(race.track.official === true, 'the race knows the circuit is official')
    ok(race.laps === 58, 'a Melbourne race is 58 laps (' + race.laps + ')')
    let sawSc = false
    run(race, (car) => {
      if (race.sc) sawSc = true
      if (!car.drs) return
      used++
      if (!race.drs.zones.some((z) => inZone(frac(car.progress), z))) outside++
      if (leaderLap(race) < 3) early++
      if (race.sc) underSc++
      if ((race.wet ?? 0) >= 0.25) wetUse++
      if (leaderLap(race) < race.drs.fromLap) beforeRestart++
    })
    if (sawSc) scs++
    if (!(race.trap && race.trap.kmh > 250 && race.trap.kmh < 360)) trapBad++
    ok(race.cars.filter((c) => !c.dnf).every((c) => c.trap > 200 && c.trap < 360), 'every finisher has a speed-trap reading')
  }
  ok(used > 500, 'DRS gets used (' + used + ' car-steps over 8 races)')
  ok(outside === 0, 'DRS is only open inside an activation zone (' + outside + ' outside)')
  ok(early === 0, 'no DRS in the first two laps (' + early + ')')
  ok(underSc === 0, 'no DRS behind the safety car (' + underSc + ')')
  ok(beforeRestart === 0, 'no DRS before the lap DRS is allowed again (' + beforeRestart + ', ' + scs + ' of 8 races had a safety car)')
  ok(wetUse === 0, 'no DRS on a wet track (' + wetUse + ')')
  ok(trapBad === 0, 'the speed trap records sensible speeds')
}

// a whole Shanghai race
{
  let used = 0, outside = 0, early = 0
  for (let r = 0; r < 3; r++) {
    const race = makeRace('cn-2004-f1', r)
    ok(race.laps === 56 && race.drs.zones.length === 2, 'a Shanghai race is 56 laps with 2 DRS zones')
    run(race, (car) => { if (!car.drs) return; used++; if (!race.drs.zones.some((z) => inZone(frac(car.progress), z))) outside++; if (leaderLap(race) < 3) early++ })
    ok(race.done && race.cars.filter((c) => !c.dnf).length >= 6 && race.cars.filter((c) => !c.dnf).every((c) => c.trap > 200 && c.trap < 360), 'the Shanghai race finishes with a speed-trap reading for everyone (done ' + race.done + ', running ' + race.cars.filter((c) => !c.dnf).length + ', t ' + Math.round(race.t) + ')')
  }
  ok(used > 200 && outside === 0 && early === 0, 'Shanghai DRS: used ' + used + ', outside zones ' + outside + ', early ' + early)
}

// the pit lane speed limit (80 km/h): driving down the lane never takes less time than the limit allows
{
  ok(Math.abs(PIT_LIMIT_MS * 3.6 - 80) < 1e-9, 'the pit lane limit is 80 km/h')
  let tooFast = 0, n = 0
  for (const sid of ['kart', 'wgp'])
    for (const t of SEASON_TRACKS) {
      const c = { ...careerFor(), series: sid }, series = SERIES[sid], pre = C.strategyPresets(series.laps)
      const ent = C.entrants(c, [pre[0], pre[1]])
      const race = createRace({ series, track: t, entrants: ent, seed: 1, practice: 600 }) // practice: the cars leave the garages down the lane
      const lane = distanceAt(race.geo, PIT_LANE) * race.geo.length
      n++
      if (race.cars.some((x) => x.pitTotal - x.pitStationary < lane / PIT_LIMIT_MS) || pitDriveTime(race) < lane / PIT_LIMIT_MS) tooFast++
    }
  ok(tooFast === 0 && n > 40, 'no circuit or series drives the pit lane faster than 80 km/h (' + tooFast + ' of ' + n + ' too fast)')
}

// a whole Suzuka race (a figure of eight: cars cross over each other's road and must not hold each other up)
{
  let used = 0, outside = 0, early = 0
  for (let r = 0; r < 2; r++) {
    const race = makeRace('jp-1987', r)
    ok(race.laps === 53 && race.drs.zones.length === 1, 'a Suzuka race is 53 laps with 1 DRS zone')
    run(race, (car) => { if (!car.drs) return; used++; if (!race.drs.zones.some((z) => inZone(frac(car.progress), z))) outside++; if (leaderLap(race) < 3) early++ })
    ok(race.done && race.cars.filter((c) => !c.dnf).length >= 6, 'the Suzuka race finishes (done ' + race.done + ', running ' + race.cars.filter((c) => !c.dnf).length + ', t ' + Math.round(race.t) + ')')
    const best = Math.min(...race.cars.filter((c) => c.bestLap).map((c) => c.bestLap))
    ok(best > 75 && best < 130, 'a sensible fastest lap at Suzuka (' + best.toFixed(1) + ' s)')
  }
  ok(used > 100 && outside === 0 && early === 0, 'Suzuka DRS: used ' + used + ', outside the zone ' + outside + ', early ' + early)
}

// rain: never DRS while the track is wet
{
  let late = 0, used = 0
  const race = makeRace('au-1996', 3, { weather: Array(20).fill(1) })
  run(race, (car, rc) => { if (car.drs) { used++; if ((rc.wet ?? 0) >= 0.25) late++ } })
  ok(late === 0, 'never DRS while wet (' + late + ' of ' + used + ' DRS steps in a rainy race)')
}

// practice and circuits without DRS data: nothing changes
ok(makeRace('au-1996', 1, { practice: 600 }).drs === null, 'no DRS in practice')
{
  const bh = makeRace('bh-2002', 1)
  ok(bh.drs === null && bh.trapAt === null, 'a circuit without DRS data has no DRS and no trap')
  let any = 0
  run(bh, (car) => { if (car.drs) any++ })
  ok(any === 0, 'no DRS on a circuit without DRS data')
}

// DRS helps overtaking: same seeds, the official circuit (DRS) against the old layout of the same place (none)
{
  const count = (id) => { let n = 0; for (let r = 0; r < 16; r++) { const race = makeRace(id, r, { laps: 16 }); run(race, () => {}); n += race.events.filter((e) => e.kind === 'overtake').length } return n / 16 }
  const withDrs = count('au-1996'), without = count('au-1953')
  ok(withDrs > without * 1.05, 'DRS means more overtakes (' + withDrs.toFixed(1) + ' a race against ' + without.toFixed(1) + ' without)')
}

// the same seed gives the same race, DRS and all
{
  const s5 = setup('au-1996', 5) // the same line-up for both
  const a = createRace(s5), b = createRace(s5)
  let da = 0, db = 0
  run(a, (c) => { if (c.drs) da++ }); run(b, (c) => { if (c.drs) db++ })
  ok(da === db && a.finishOrder.join() === b.finishOrder.join(), 'the same seed gives the same race')
}

console.log(pass, 'passed', fail, 'failed')
if (fail) process.exit(1)
