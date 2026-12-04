// 0.12.0: R&D projects, worn parts, set-ups, test days, the new traits, and old saves
import * as C from '../src/game/career.js'
import { createRace, stepRace, results, qualifying, command, baseLapTime } from '../src/game/race.js'
import { SERIES } from '../src/game/series.js'
import { SEASON_TRACKS, trackById } from '../src/game/tracks.js'
import { TRAITS, rollTraits, canPair } from '../src/game/traits.js'
import { idealSetup, baselineSetup, setupScore, setupPace, setupFeedback } from '../src/game/setup.js'

let pass = 0, fail = 0
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL', m) } }

function career(length = 'short') {
  let c = C.newCareer({ teamName: 'T', color: '#e11d48', color2: '#fde047', length, slot: 1 })
  return C.pickSponsors(c, c.offers.title[0].id, c.offers.minor[0].id)
}
function playRace(c, setups = null) {
  const track = C.nextTrack(c), series = SERIES[c.series]
  const pre = C.strategyPresets(series.laps)
  let ent = C.entrants(c, [pre[0], pre[1]], {}, setups)
  const q = qualifying({ series, track, entrants: ent, seed: 7 })
  const by = Object.fromEntries(ent.map((e) => [e.id, e]))
  const race = createRace({ series, track, entrants: q.map((x) => by[x.id]), seed: 9 })
  let g = 0
  while (!race.done && g++ < 2000) stepRace(race, 60)
  return results(race)
}

// ---- set-ups ----
for (const t of SEASON_TRACKS) {
  const best = idealSetup(t), base = baselineSetup(t)
  ok(best.wing >= 5 && best.wing <= 95 && best.susp >= 5 && best.susp <= 95, 'ideal set-up in range ' + t.id)
  ok(Math.abs(best.wing - base.wing) <= 13 && Math.abs(best.susp - base.susp) <= 13, 'textbook set-up is close to the best ' + t.id)
  ok(setupScore(best, t) === 1, 'the best set-up scores 1 ' + t.id)
  ok(setupPace(best, t) > setupPace(base, t) || setupScore(base, t) === 1, 'the best set-up is quicker than the textbook one ' + t.id)
  ok(setupPace({ wing: best.wing > 50 ? 0 : 100, susp: best.susp > 50 ? 0 : 100 }, t) < 0, 'a bad set-up is slower than an AI team ' + t.id)
}
ok(setupPace(null, SEASON_TRACKS[0]) === 0, 'no set-up (AI) = 0')
const mon = trackById('mc-1929')
ok(mon.street && baselineSetup(mon).susp <= 25, 'Monaco is a street circuit with a soft car')
ok(setupFeedback({ wing: 50, susp: 50 }, mon, 0).every((l) => l.level === 'none'), 'no data: no advice')
ok(setupFeedback(idealSetup(mon), mon, 100).every((l) => l.level === 'good' && l.best !== undefined), 'full data: exact numbers')
ok(setupFeedback({ wing: 0, susp: 100 }, mon, 40).some((l) => l.level === 'off'), 'some data: points the right way')

// ---- R&D projects ----
let c = career()
const b0 = c.team.budget
const cost = C.projectCost(c, 'aero', 'big')
c = C.startProject(c, 'aero', 'big')
ok(c.team.budget === b0 - cost && c.team.rnd.length === 1, 'a project costs money')
ok(C.startProject(c, 'aero', 'small') === c, 'one project per part')
ok(C.projectGain(c, 'power', 'big') > C.projectGain(c, 'power', 'medium') && C.projectGain(c, 'power', 'medium') > C.projectGain(c, 'power', 'small'), 'bigger projects give more')
ok(C.projectOdds(c, 'big').fail > C.projectOdds(c, 'small').fail, 'bigger projects are riskier')
ok(C.projectOdds(c, 'big', true).fail < C.projectOdds(c, 'big').fail, 'testing makes a project safer')
c = C.startProject(c, 'power', 'small')
const aero0 = c.team.car.aero, power0 = c.team.car.power
c = C.applyResults(c, playRace(c))
ok(c.team.car.power > power0 && c.team.rnd.length === 1, 'a quick fix arrives after one race')
ok(c.team.car.aero === aero0, 'a redesign is not ready after one race')
c = C.applyResults(c, playRace(c))
c = C.applyResults(c, playRace(c))
ok(c.team.car.aero > aero0 && c.team.rnd.length === 0, 'the redesign arrives after three races')
ok(c.team.rndLog?.length === 2, 'R&D results are logged')
let cc = C.startProject(c, 'handling', 'medium')
const bb = cc.team.budget
cc = C.cancelProject(cc, cc.team.rnd[0].id)
ok(cc.team.rnd.length === 0 && cc.team.budget === bb + Math.round(C.projectCost(c, 'handling', 'medium') / 2), 'stopping a project gives half back')
// outcomes over many projects: some fail, some beat expectations, the average is about as promised
{
  let fails = 0, greats = 0, n = 0, sum = 0, exp = 0
  for (let k = 0; k < 120; k++) {
    let x = career()
    x.team.budget = 1e12
    x = C.startProject(x, 'aero', 'big')
    const e = x.team.rnd[0].gain
    for (let r = 0; r < 3; r++) x = C.applyResults(x, fakeResults(x))
    const log = x.team.rndLog[0]
    n++; sum += log.gain; exp += e
    if (log.outcome === 'fail') fails++
    if (log.outcome === 'great') greats++
  }
  ok(fails > 5 && fails < 50, 'big projects sometimes disappoint: ' + fails + '/120')
  ok(greats > 5 && greats < 55, 'big projects sometimes beat expectations: ' + greats + '/120')
  ok(sum / exp > 0.8 && sum / exp < 1.15, 'on average they give about what was promised: ' + (sum / exp).toFixed(2))
}
// a quick result list (no race), for the many-careers checks
function fakeResults(x) {
  const ids = C.allTeams(x).flatMap((t) => C.raceLineup(x, t).map((id) => ({ id, teamId: t.id })))
  return ids.map((r, i) => ({ ...r, pos: i + 1, dnf: null, gap: i, laps: 10, stops: 1, points: [25, 18, 15, 12, 10, 8, 6, 4, 2, 1][i] ?? 0, fastest: false }))
}

// ---- parts that wear out ----
c = career()
const car0 = C.playerCar(c)
for (let r = 0; r < 5; r++) c = C.applyResults(c, fakeResults(c))
ok(c.team.parts.engine.wear > 0.8 && c.team.parts.gearbox.wear > 1, 'races wear the engine and gearbox: ' + JSON.stringify(c.team.parts))
const worn = C.playerCar(c)
ok(worn.reliability < car0.reliability - 3 && worn.power <= C.playerCar({ ...c, team: { ...c.team, parts: { engine: { wear: 0 }, gearbox: { wear: 0 } } } }).power, 'worn parts cost reliability and power')
const pb = c.team.budget
c = C.fitNewPart(c, 'gearbox')
ok(c.team.parts.gearbox.wear === 0 && c.team.budget === pb - C.partCost(c, 'gearbox'), 'a new gearbox costs money and is fresh')
ok(C.playerCar(c).reliability > worn.reliability, 'a new gearbox makes the car more reliable')
// mechanical sympathy
{
  let a = career(), s = career()
  for (const id of s.team.drivers) s.drivers[id].traits = ['sympathy']
  for (const id of a.team.drivers) a.drivers[id].traits = []
  let wa = 0, ws = 0
  for (let k = 0; k < 30; k++) {
    wa += C.applyResults(a, fakeResults(a)).team.parts.engine.wear
    ws += C.applyResults(s, fakeResults(s)).team.parts.engine.wear
  }
  ok(ws < wa * 0.92, 'drivers with mechanical sympathy wear the car less')
}

// ---- test days ----
c = career()
const track = C.nextTrack(c)
ok(C.canTestDay(c), 'a test day can be booked')
const tb = c.team.budget
c = C.startProject(c, 'aero', 'big')
let t = C.bookTestDay(c, track.id)
ok(t.team.budget === c.team.budget - C.testDayCost(c) && t.team.parts.engine.wear > 0, 'a test day costs money and engine life')
ok(!C.canTestDay(t) && C.bookTestDay(t, track.id) === t, 'one test day between two races')
const series = SERIES[t.series]
const pre = C.strategyPresets(series.laps)
const setups = [idealSetup(track), { wing: 95, susp: 5 }]
const ent = C.entrants(t, [pre[0], pre[0]], {}, setups).filter((e) => e.isPlayer).map((e) => ({ ...e, car: C.protoCar(t), proto: true }))
ok(ent.length === 2 && ent[0].car.aero > C.playerCar(t).aero, 'prototype parts are on the test car')
const tr = createRace({ series, track, entrants: ent, seed: 4, practice: Math.round(baseLapTime(series, track) * 9) })
let g = 0
while ((tr.cars[1].laps ?? 0) < 2 && g++ < 5000) stepRace(tr, 1)
command(tr, tr.cars[1].id, { setup: { wing: 50, susp: 50 } })
ok(tr.cars[1].setupNext && tr.cars[1].boxNext, 'a set-up change on track waits for a pit stop')
while (!tr.done && g++ < 5000) stepRace(tr, 1)
ok(tr.done && tr.cars.every((x) => (x.laps ?? 0) >= 4), 'a test day runs only your cars: ' + tr.cars.map((x) => x.laps))
ok(tr.cars[1].log.some((l) => l.setup?.wing === 50) && tr.cars[1].setup.wing === 50, 'a set-up change is fitted at the pit stop')
ok(tr.cars[1].log.some((l) => l.inLap), 'the lap into the pits is marked')
const learned = C.testDayLearned(tr.cars)
const best = C.bestTriedSetup(tr.cars, track)
ok(best && best.wing === setups[0].wing, 'the engineers pick the better set-up')
t = C.finishTestDay(t, { trackId: track.id, laps: tr.cars.reduce((a, x) => a + x.laps, 0), best, proto: true, learned })
ok(C.trackKnowledge(t, track.id) > 30, 'the test teaches the team about the circuit: ' + C.trackKnowledge(t, track.id))
ok(t.team.rnd.every((p) => p.tested), 'running prototype parts tests the projects')
ok(C.startingSetup(t, track).wing === best.wing, 'the race weekend starts from the test set-up')
ok(C.entrants(t, [pre[0], pre[1]]).filter((e) => e.isPlayer).every((e) => e.setup.wing === best.wing), 'entrants carry the set-up')
ok(C.entrants(t, [pre[0], pre[1]]).filter((e) => !e.isPlayer).every((e) => e.setup === null), 'AI cars have no set-up')
ok(C.practiceKnowledge(t, track.id, 100) === Math.min(100, C.trackKnowledge(t, track.id) + 60), 'practice adds to test-day knowledge')
t = C.applyResults(t, playRace(t))
ok(C.canTestDay(t), 'after the race you can test again')

// ---- the new traits ----
const NEW = ['street', 'saver', 'teamplayer', 'magnet', 'learner', 'veteran', 'rookie', 'sympathy']
ok(NEW.every((k) => TRAITS[k]?.name && TRAITS[k]?.icon && TRAITS[k]?.what), 'eight new traits')
ok(!canPair('veteran', 'rookie') && !canPair('cool', 'wild') && canPair('street', 'saver'), 'clashing traits never go together')
{
  const seen = new Set()
  let badAge = 0
  for (let k = 0; k < 3000; k++) {
    const age = 16 + (k % 20)
    const tr2 = rollTraits(Math.random, age)
    tr2.forEach((x) => seen.add(x))
    if ((tr2.includes('rookie') && age > 22) || (tr2.includes('veteran') && age < 29) || (tr2.includes('learner') && age > 25)) badAge++
    for (const a of tr2) for (const b2 of tr2) if (a !== b2 && !canPair(a, b2)) badAge++
  }
  ok(NEW.every((k) => seen.has(k)), 'every new trait turns up')
  ok(badAge === 0, 'traits fit the driver\'s age and never clash: ' + badAge)
}
// sponsor magnet
{
  let a = career(), m = career()
  m.team.sponsors = a.team.sponsors.map((s) => ({ ...s }))
  for (const id of a.team.drivers) a.drivers[id].traits = []
  for (const id of m.team.drivers) m.drivers[id].traits = ['magnet']
  const dnf = (x) => fakeResults(x).map((r) => ({ ...r, dnf: 'x', points: 0 }))
  const ia = C.applyResults(a, dnf(a)).lastRace.income
  const im = C.applyResults(m, dnf(m)).lastRace.income
  const per = a.team.sponsors.reduce((x, s) => x + s.perRace, 0)
  ok(im - ia === m.team.sponsors.reduce((x, s) => x + Math.round(s.perRace * 0.2), 0) && per > 0, 'two sponsor magnets: +20% sponsor money')
}
// rookie nerves fade; fast learners improve faster
{
  let lost = 0, learnGain = 0, normGain = 0
  for (let k = 0; k < 40; k++) {
    let x = career()
    const [d1, d2] = x.team.drivers.map((id) => x.drivers[id])
    d1.traits = ['rookie', 'learner']; d1.age = 18; d1.pace = 50; d1.potential = 95
    d2.traits = []; d2.age = 18; d2.pace = 50; d2.potential = 95
    x.phase = 'seasonEnd'; x.seasonEnd = { canPromote: false }
    const y = C.nextSeason(x, false)
    if (!y.drivers[d1.id].traits.includes('rookie')) lost++
    learnGain += y.drivers[d1.id].pace - 50
    normGain += y.drivers[d2.id].pace - 50
  }
  ok(lost > 8 && lost < 36, 'rookie nerves often go after a season: ' + lost + '/40')
  ok(learnGain > normGain * 1.2, 'fast learners improve faster')
}
// trait effects in a race: a street fighter on a street circuit, a fuel saver, rookie nerves in qualifying
{
  const base = { name: 'X', short: 'XXX', flag: '', pace: 70, racecraft: 70, consistency: 70 }
  const mk = (id, traits, k) => ({ id, teamId: 'p', team: 'P', color: '#fff', color2: '#000', isPlayer: false, driver: { ...base, traits }, car: { power: 70, aero: 70, handling: 70, reliability: 99 }, pitTime: 3, strategy: { push: 'normal', start: 'medium', stops: [{ lap: 6, tyre: 'hard' }] }, prep: C.BASE_PREP, setup: null, number: k })
  let sf = 0, plain = 0
  for (let s = 0; s < 30; s++) {
    const q = qualifying({ series: SERIES.wgp, track: mon, entrants: [mk('a', ['street'], 0), mk('b', [], 1)], seed: s })
    if (q[0].id === 'a') sf++; else plain++
  }
  ok(sf > plain, 'a street fighter is quicker in Monaco: ' + sf + '-' + plain)
  const fr = createRace({ series: SERIES.wgp, track: SEASON_TRACKS[0], entrants: [mk('a', ['saver'], 0), mk('b', [], 1)], seed: 3 })
  for (let k = 0; k < 400; k++) stepRace(fr, 0.25)
  ok(fr.cars.find((x) => x.id === 'a').fuel > fr.cars.find((x) => x.id === 'b').fuel, 'a fuel saver uses less fuel')
}

// ---- older saves ----
{
  let x = career()
  const old = structuredClone(x)
  delete old.team.rnd; delete old.team.parts; delete old.carHistory; delete old.testDays
  old.team.upgrades = [{ part: 'aero', gain: 3, ready: 1 }]
  const m = C.migrateCareer(old)
  ok(m.team.rnd.length === 1 && m.team.rnd[0].sure && !m.team.upgrades, 'old upgrade orders become (sure) R&D projects')
  ok(m.team.parts.engine.wear === 0 && m.carHistory.length === 1 && m.testDays, 'old saves get parts, history and test days')
  const a0 = m.team.car.aero
  const after = C.applyResults(m, fakeResults(m))
  ok(after.team.car.aero === +(a0 + 3).toFixed(1) && after.team.rnd.length === 0, 'an old order arrives as promised')
  ok(C.migrateCareer(m) === m, 'a migrated save is left alone')
}

// ---- car history ----
c = career()
for (let r = 0; r < 3; r++) c = C.applyResults(c, fakeResults(c))
ok(c.carHistory.length === 4 && c.carHistory.at(-1).round === 3 && c.carHistory.at(-1).avg.aero > 0, 'a car snapshot after every round')

console.log(pass, 'passed', fail, 'failed')
