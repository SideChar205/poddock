// The race simulation. It knows nothing about drawing: the 3D view just reads where every car is.
//
// Every car has `progress` in laps (2.5 = halfway round its third lap). Each step, cars move on by
// (time / their lap time). Lap times come from the car, the driver, the tyres, fuel, push level and a
// little randomness. A faster car that catches the one ahead tries to overtake; if it fails it is held up.
// Pit stops happen when a car crosses the line (planned, called by you, or forced by worn tyres).
import { trackPace, trackGeometry, raceLaps } from './tracks.js'
import { distanceAt, speedAt } from './profile.js'
import { pointAt } from './geometry.js'
import { has } from './traits.js'
import { setupPace, setupWear, setupOvertake } from './setup.js'
import { rainAt, wetPenalty, wetWear, isWetTyre, tyreKind, idealKind, weatherWord } from './weather.js'
import { makeRng } from './rng.js'
import { TYRES, PUSH, POINTS } from './series.js'
import { say, sayAll } from './radio.js'
import { CAR_LEN_M, CAR_WIDTH_M, alongGap, boxOf } from './hitbox.js'

const DT = 0.25 // simulation step, seconds
const GAP = 0.24 // the closest (in seconds) a car can follow the one ahead when it can't pass
const START_SPACING = 0.0016 // grid spacing (in laps)
// the pit lane runs alongside the start of the lap: a pitting car leaves the track at the line and rejoins this far on
export const PIT_LANE = 0.08
// the pit lane speed limit: 80 km/h. Driving down the lane (with the slowing into the box and the pull away) always takes
// at least as long as the limit allows, whatever the circuit or series (the 3D view drives it at the limit)
export const PIT_LIMIT_MS = 80 / 3.6
export const pitDriveTime = (race) => (distanceAt(race.geo, PIT_LANE) * race.geo.length / PIT_LIMIT_MS) * 1.12

// how good a car is on this track (0-100): power tracks favour the engine, twisty ones aero and handling
export const carScore = (car, track) => car.power * track.power + ((car.aero + car.handling) / 2) * (1 - track.power)

// the base lap time for this series on this track (seconds)
// a lap at the series' average speed, made quicker on fast circuits and slower on twisty ones
export const baseLapTime = (series, track) => track.length / (series.speed * trackPace(track))

function lapTimeFor(race, car, rng) {
  const tyre = TYRES[car.tyre]
  const push = PUSH[car.push]
  const lifeLaps = tyre.life * race.laps
  const age = car.tyreAge
  let f = 0
  f -= (carScore(car.car, race.track) - 50) * 0.0005 // the car: about ±2.5%
  f -= (car.driver.pace - 50) * 0.00032 // the driver: about ±1.6%
  f -= tyre.pace
  f += tyre.wear * age * race.track.wear * push.wear * (car.prep?.wear ?? 1) * setupWear(car.setup) * (has(car.driver, 'tyres') ? 0.85 : 1) * wetWear(car.tyre, race.wet ?? 0)
  f -= car.prep?.pace ?? 0 // how well the car was set up in practice
  f -= setupPace(car.setup, race.track) // wing and suspension: right (or wrong) for this circuit
  if (race.track.street && has(car.driver, 'street')) f -= 0.003
  if (age > lifeLaps) f += (age - lifeLaps) * 0.006 // past the tyre's life: the "cliff"
  f += push.pace
  f += 0.012 * Math.max(0, 1 - car.lap / race.laps) * (has(car.driver, 'saver') ? 0.8 : 1) // heavy with fuel early on (a fuel saver starts lighter)
  if (car.lap === 0 && !race.practice) f += (has(car.driver, 'starter') ? 0.018 : 0.035) + (has(car.driver, 'rookie') ? 0.01 : 0) // standing start
  if (has(car.driver, 'racer')) f -= 0.002 // quicker over a race distance
  if (has(car.driver, 'wild')) f -= 0.001
  if (has(car.driver, 'wetace')) f -= 0.006 * (race.wet ?? 0) // at home in the rain
  f += rng.gauss() * 0.004 * (race.wet ?? 0) // the wet makes everyone a bit less consistent
  f += rng.gauss() * 0.004 * (1.3 - car.driver.consistency / 100) * (has(car.driver, 'wild') ? 1.4 : has(car.driver, 'cool') ? 0.7 : 1) * (has(car.driver, 'veteran') ? 0.85 : 1)
  return race.baseLap * (1 + f)
}

/**
 * entrants: [{ id, teamId, team, color, driver: { name, short, pace, racecraft, consistency },
 *              car: { power, aero, handling, reliability }, pitTime, isPlayer,
 *              strategy: { start, stops: [{ lap, tyre }], push } }]  (in grid order)
 */
// practice: a free practice session of that many seconds instead of a race (no start, no result, just laps)
// weather: rain (0..1) at the start of each lap (see weather.js); empty = a dry race
export function createRace({ series, track, entrants, laps = raceLaps(series, track), seed = 1, practice = 0, weather = null }) {
  const rng = makeRng(seed)
  const n = entrants.length
  const race = {
    t: 0,
    practice: practice > 0,
    session: practice,
    laps,
    track: { id: track.id, name: track.name, length: track.length, power: track.power, overtaking: track.overtaking, wear: track.wear, street: !!track.street, official: !!track.official, noPit: !!track.v2 }, // noPit: a circuit from a 3D model has no pit lane in the game yet (the model's own is not wired in)
    series: { id: series.id, pitLoss: series.pitLoss, speed: series.speed },
    baseLap: baseLapTime(series, track),
    sectors: sectorShares(track), // where sectors 2 and 3 start (share of the lap time)
    pitEntry: pitEntryShare(track), // where the pit entry lane starts, before the line (share of the lap time)
    bestSectors: [null, null, null],
    fuelStart: 18 + Math.min(laps, 18) * 5, // kg (a long official race starts on the same fuel as the longest series race: the cars run lighter per lap)
    // weather: the rain timeline, the rain now, and how wet the track is (it lags behind the rain: it takes a while to
    // soak and longer to dry)
    rainTL: weather?.length ? [...weather] : [0],
    rain: rainAt(weather, 0),
    wet: Math.min(1, rainAt(weather, 0) * 1.15),
    wetKind: idealKind(Math.min(1, rainAt(weather, 0) * 1.15)),
    sc: null, // safety car: { untilLap }
    checkered: false,
    done: false,
    finishOrder: [],
    fastest: null, // { id, time, lap }
    events: [],
    eventId: 0,
    radio: [], // team radio: what your drivers and the pit wall say (see radio.js)
    radioId: 0,
    rng: 0,
    cars: entrants.map((e, i) => ({
      ...e,
      grid: i + 1,
      // in practice the cars are spread around the lap, starting their run (an out lap)
      progress: practice ? 0 : -(i * START_SPACING) - 0.0004,
      outLap: practice > 0,
      program: 'setup',
      data: { setup: 0, tyres: 0, quali: 0 }, // what the team learned in practice, %
      log: [], // practice / test day: every timed lap { lap, time, tyre, age, setup, sectors }
      setupNext: null, // practice / test day: a set-up change waiting for the next pit stop
      lap: 0,
      tyre: e.strategy.start,
      tyreAge: 0,
      used: [e.strategy.start],
      push: e.strategy.push ?? 'normal',
      plan: [...(e.strategy.stops ?? [])].sort((a, b) => a.lap - b.lap),
      boxNext: null, // tyre for a pit stop called by the player
      pitTimer: 0,
      pitTotal: 0,
      newTyre: null,
      stops: 0,
      lapStart: 0,
      lapTime: 0,
      lastLap: null,
      bestLap: null,
      finished: false,
      dnf: null,
      total: null,
      penalty: 0,
      battle: 0,
      lane: 0, // sideways position for the 3D view (-1 .. 1), when side by side
      off: 0, // how far across (metres) the car has actually steered towards that lane: it can only move over so fast
      passFx: 0,
      move: null, // an overtaking move in progress: { on: id, side, t, success }
      order: null, // from the pit wall: 'attack' (go for the overtake), 'defend', 'hold' (no attacking), or null
      underAttack: false,
      chasing: null, // the car just ahead, when close enough to attack (for the 3D view: weaving, slipstream)
      // telemetry
      tyreTemp: 78, // °C, the tyres come off the blankets warm
      ers: 100, // battery, %
      fuel: 18 + laps * 5, // kg
      sector: 0,
      sectorTimes: [null, null, null], // this lap
      lastSectors: [null, null, null],
      bestSectors: [null, null, null],
    })),
  }
  // a wet start: the AI teams start on the right tyres (your cars start on what you chose)
  if (race.wetKind !== 'slick')
    for (const car of race.cars)
      if (!car.isPlayer && !isWetTyre(car.tyre)) {
        car.tyre = race.wetKind
        car.used = [race.wetKind]
      }
  Object.defineProperty(race, 'geo', { value: trackGeometry(track), enumerable: false })
  // DRS (circuits with DRS data, see officialTracks.js): detection points, activation zones (as shares of the lap time),
  // who crossed each detection point last, and from which lap it may be used. Not in practice.
  const drsInfo = race.geo.info?.drs
  race.drs = drsInfo && !race.practice
    ? { dets: drsInfo.detections.map((d) => d.clock), zones: drsInfo.zones.map((z) => ({ n: z.n, from: z.fromClock, to: z.toClock, det: z.det })), last: drsInfo.detections.map(() => null), fromLap: 3 }
    : null
  race.trapAt = race.geo.info?.speedTrap?.clock ?? null // the speed trap (share of the lap time)
  race.trap = null // the fastest through the trap: { id, kmh, lap }
  for (const car of race.cars) car.lapTime = lapTimeFor(race, car, rng)
  if (race.practice) {
    // practice starts in the garages: cars leave one by one when the pit lane opens (team-mates one after the other)
    race.cars.forEach((car, i) => {
      const wait = 3 + rng.range(0, 40) + (car.number ?? 0) * 14
      car.progress = 0
      car.lap = 0
      car.pitStart = 0
      car.garageStart = true
      car.pitStationary = wait
      car.pitTotal = car.pitTimer = wait + Math.max(PIT_LANE * race.baseLap * 0.6, pitDriveTime(race))
      car.newTyre = car.tyre
      car.sector = 0
      car.lapStart = 0
    })
  }
  race.rng = rng.state
  race.order = race.cars.map((c) => c.id)
  if (!race.practice) for (const car of race.cars) say(race, car, 'grid', { pos: car.grid })
  return race
}

// sector lines at a third and two thirds of the distance, as shares of the lap time
function sectorShares(track) {
  const g = trackGeometry(track)
  const at = (frac) => {
    const i = g.cum.findIndex((d) => d >= frac * g.length)
    return g.profile.share[Math.max(0, i)]
  }
  return [at(1 / 3), at(2 / 3)]
}

// the pit entry lane leaves the track about 330 m before the line
export const PIT_ENTRY_M = 330
export const PIT_EXIT_M = 330
function pitEntryShare(track) {
  const g = trackGeometry(track)
  const i = g.cum.findIndex((d) => d >= g.length - PIT_ENTRY_M)
  return g.profile.share[Math.max(0, i)]
}

// AI drivers make their own calls every couple of seconds, in their own style: attack when they're close and have
// battery, defend when they're under pressure, save tyres that are going off, push at the end
function aiTactics(race, car, rng) {
  if ((car.tacticsAt ?? 0) > race.t) return
  car.tacticsAt = race.t + rng.range(1.5, 2.5)
  const lapsLeft = race.laps - car.lap
  const d = car.driver
  const aggressive = has(d, 'aggressive')
  const pressed = race.t - (car.attackedAt ?? -99) < 3
  let order = null
  if (!race.sc && car.chasing && car.ers > (aggressive ? 20 : 40) && (aggressive || has(d, 'overtaker') || lapsLeft <= 4 || rng.chance(0.35))) order = 'attack'
  else if (!race.sc && pressed && car.ers > 20 && (has(d, 'defender') || lapsLeft <= 4 || rng.chance(0.4))) order = 'defend'
  car.order = order
  const life = TYRES[car.tyre].life * race.laps * (has(d, 'tyres') ? 1.15 : 1)
  if (race.sc) car.push = 'normal'
  else if (car.tyreAge > life * 0.85 && lapsLeft > 2) car.push = 'save'
  else if (lapsLeft <= 3 && car.tyreAge < life) car.push = 'push'
  else if (aggressive && car.chasing && car.tyreAge < life * 0.6) car.push = 'push'
  else car.push = 'normal'
}

// which way the next corner goes (+1 left, -1 right): the inside is that side
function nextCornerSide(race, car) {
  const g = race.geo
  if (!g) return 1
  const d = distanceAt(g, car.progress)
  const a = pointAt(g, d)
  const b = pointAt(g, d + 160 / g.length)
  let turn = Math.atan2(b.dy, b.dx) - Math.atan2(a.dy, a.dx)
  while (turn > Math.PI) turn -= 2 * Math.PI
  while (turn < -Math.PI) turn += 2 * Math.PI
  return turn >= 0 ? 1 : -1
}

// the tyres' working window: around 100 °C. Pushing heats them, saving and the safety car cool them.
const TYRE_HEAT = { soft: 6, medium: 0, hard: -6, inter: -4, wet: -8 }
const PUSH_HEAT = { save: -12, normal: 0, push: 12 }
const ERS_RATE = { save: 0.7, normal: 0.15, push: -1.0 } // % per second
const FUEL_RATE = { save: 0.9, normal: 1, push: 1.12 }
export const tyreGripLoss = (temp) => Math.max(0, Math.abs(temp - 100) - 12) * 0.0005

function updateTelemetry(race, car, dt) {
  // defending off-line (and attacking in the dirty air) heats the tyres
  const fight = (car.order === 'defend' && car.underAttack) || (car.order === 'attack' && car.chasing) ? 9 : 0
  const eq = 100 + TYRE_HEAT[car.tyre] + PUSH_HEAT[car.push] + (race.track.wear - 1) * 20 - (race.sc ? 28 : 0) + fight - (has(car.driver, 'tyres') ? 4 : 0)
  // a wet track cools slicks right down; wet tyres on a dry track overheat
  const w = race.wet ?? 0
  const eqWet = eq - (isWetTyre(car.tyre) ? 0 : w * 30) + (isWetTyre(car.tyre) ? (1 - w) * (car.tyre === 'wet' ? 34 : 22) : 0)
  car.tyreTemp += (eqWet - car.tyreTemp) * Math.min(1, dt / 25)
  // team orders use the battery: attacking (overtake mode) and defending burn it faster
  const orderDrain = car.order === 'attack' && car.chasing ? 2.5 : car.order === 'defend' && car.underAttack ? 1.5 : 0
  const saver = has(car.driver, 'saver')
  const regen = ERS_RATE[car.push] > 0 && saver ? 1.3 : 1
  car.ers = Math.max(0, Math.min(100, car.ers + (race.sc ? 1 : ERS_RATE[car.push] * regen - orderDrain) * dt))
  car.fuel = Math.max(0.5, car.fuel - (race.fuelStart / (race.laps * race.baseLap)) * FUEL_RATE[car.push] * (saver ? 0.9 : 1) * (race.sc ? 0.6 : 1) * dt)
}

// how much slower than its planned lap the car is right now (cold or overheated tyres, a flat battery when pushing)
// (and the weather: how much grip these tyres have on a track this wet)
const paceNow = (car, race) => 1 + tyreGripLoss(car.tyreTemp) + (car.push === 'push' && car.ers <= 0 ? -PUSH.push.pace : 0) + (car.damage?.pace ?? 0) + wetPenalty(car.tyre, race.wet ?? 0)

function sectorTick(race, car, prev, dt) {
  const frac = car.progress - Math.floor(car.progress)
  if (car.progress < 0) return
  while (car.sector < 2 && frac >= race.sectors[car.sector]) {
    // the exact moment it crossed the sector line, between the last step and this one
    const line = Math.floor(car.progress) + race.sectors[car.sector]
    const alpha = car.progress > prev ? Math.max(0, Math.min(1, (line - prev) / (car.progress - prev))) : 1
    const sinceLap = race.t - dt * (1 - alpha) - car.lapStart
    const done = car.sectorTimes.slice(0, car.sector).reduce((a, b) => a + (b ?? 0), 0)
    recordSector(race, car, car.sector, sinceLap - done)
    car.sector += 1
  }
}
function recordSector(race, car, k, time) {
  car.sectorTimes[k] = time
  if (car.lap === 0 || car.outLap) return // the standing start and out laps don't count
  if (car.bestSectors[k] === null || time < car.bestSectors[k]) car.bestSectors[k] = time
  if (!race.sc && (race.bestSectors[k] === null || time < race.bestSectors[k])) race.bestSectors[k] = time
}

// The closest a car can get behind the one ahead, as a share of the lap. Cars are about 5.6 m long, so the gap is
// set in metres (not seconds): in a slow hairpin a few tenths of a second is only a few metres, and the cars
// would drive into each other. Side by side (a move in progress) they can overlap end to end.
const FOLLOW_M = 9 // nose to tail, plus a little room
const ALONGSIDE_M = 2.5
const LANE_M = 3.4 // metres across the track for a lane of 1 (the same as the 3D view)
const STEER = 0.075 // metres a car can move sideways for every metre it drives (the same as the 3D view)
function gapShare(race, ahead, metres) {
  const g = race.geo
  if (!g) return GAP / race.baseLap
  const d = distanceAt(g, ahead.progress) - metres / g.length / 2
  const v = Math.max(15, speedAt(g, d))
  return Math.max(0.05 / race.baseLap, metres / v / g.profile.total)
}

// ---- DRS ----
// As in the real thing: at a detection point, a car within one second of the car ahead may open its rear wing in the
// activation zones that follow (until the next detection point). Not in the first two laps, not behind the safety car or
// for two laps after it (the restart), and not on a wet track. With the wing open the car is quicker down the straight.
const DRS_WINDOW = 1.0 // seconds
const DRS_GAIN = 0.045 // how much quicker it goes through an activation zone
const drsAllowed = (race, car) =>
  race.drs && !race.sc && (race.wet ?? 0) < 0.25 && leaderLap(race) >= race.drs.fromLap && car.pitTimer <= 0 && !car.entering && !car.merging && running(car)
const inLapRange = (p, a, b) => (a <= b ? p >= a && p < b : p >= a || p < b) // (a zone can run across the line)
function drsDetect(race, car, from, to, dt) {
  if (to <= from) return
  const d = race.drs
  for (let i = 0; i < d.dets.length; i++) {
    const p = d.dets[i]
    const k = Math.floor(to - p)
    if (k <= Math.floor(from - p)) continue
    const tc = race.t - dt * (1 - (k + p - from) / (to - from)) // the exact moment it crossed
    const ahead = d.last[i]
    const ok = !!ahead && ahead.id !== car.id && tc - ahead.t <= DRS_WINDOW && drsAllowed(race, car)
    ;(car.drsOk ??= [])[i] = ok
    d.last[i] = { id: car.id, t: tc }
    if (ok && car.isPlayer) say(race, car, 'drs')
  }
}
// the speed trap: how fast each car is going at that spot (km/h)
function trapCheck(race, car, from, to) {
  const p = race.trapAt
  if (to <= from || Math.floor(to - p) <= Math.floor(from - p)) return
  const g = race.geo
  const v = speedAt(g, distanceAt(g, p)) // m/s, top-series car
  const kmh = Math.round(v * 3.6 * ((race.series.speed ?? 58) / 58) * (0.945 + (car.car?.power ?? 50) * 0.0006) + (car.drs ? 11 : 0) + (car.chasing ? 4 : 0))
  car.trap = Math.max(car.trap ?? 0, kmh)
  if (!race.trap || kmh > race.trap.kmh) race.trap = { id: car.id, kmh, lap: car.lap }
}

// Contact: when a move goes wrong. Usually a damaged front wing (slower until it's changed),
// sometimes a puncture or a car out of the race.
function contact(race, a, b, rng) {
  if (!running(a) || !running(b)) return // the other car has just taken the flag
  const victim = rng.chance(0.5) ? a : b
  if (rng.chance(0.14)) {
    addEvent(race, 'dnf', `Contact between ${a.driver.short} and ${b.driver.short}!`, victim.id)
    return retire(race, victim, 'Collision', rng)
  }
  victim.damage = rng.chance(0.3) ? { kind: 'puncture', pace: 0.06 } : { kind: 'front wing', pace: rng.range(0.008, 0.02) }
  addEvent(race, 'contact', `Contact! ${a.driver.short} and ${b.driver.short} touch: ${victim.driver.short} has a damaged ${victim.damage.kind === 'puncture' ? 'tyre' : 'front wing'}`, victim.id)
  say(race, victim, 'damage', { part: victim.damage.kind === 'puncture' ? 'tyre' : 'front wing' })
}

const running = (c) => !c.finished && !c.dnf
const frac = (x) => ((x % 1) + 1) % 1
function addEvent(race, kind, text, car = null) {
  race.events.push({ id: ++race.eventId, t: race.t, lap: leaderLap(race), kind, text, car })
  if (kind === 'weather') (race.weatherLog ??= []).push({ lap: leaderLap(race), text }) // kept for the whole race
  if (race.events.length > 60) race.events.shift()
}
export const leaderLap = (race) => Math.min(race.laps, Math.max(0, ...race.cars.map((c) => c.lap)) + 1)

function startPit(race, car, rng, reason) {
  const lapsLeft = race.laps - car.lap
  let tyre = car.boxNext
  if (!tyre) {
    const next = car.plan.find((s) => s.lap >= car.lap)
    tyre = next?.tyre ?? slickFor(race, lapsLeft)
    // the plan was made for the dry (or the wet): the engineers fit what the track needs now
    const want = wantedKind(isWetTyre(tyre) ? tyre : 'soft', race.wet ?? 0)
    if (want !== tyreKind(tyre)) tyre = want === 'slick' ? slickFor(race, lapsLeft) : want
  }
  car.plan = car.plan.filter((s) => s.lap > car.lap)
  car.boxNext = null
  let stationary = car.pitTime + rng.range(-0.3, 0.6)
  if (car.damage) {
    if (car.damage.kind === 'front wing') stationary += rng.range(3, 5) // a new nose
    car.damage = null
  }
  if (rng.chance(0.06)) {
    stationary += rng.range(3, 7)
    addEvent(race, 'pit', `Slow stop for ${car.driver.short}!`, car.id)
  }
  // the time in the pit lane: the stop itself plus driving down the lane (which also moves the car PIT_LANE on)
  const loss = Math.max((race.series.pitLoss + stationary) * (race.sc ? 0.55 : 1) + PIT_LANE * race.baseLap, stationary + pitDriveTime(race))
  car.pitTimer = loss
  car.pitTotal = loss
  car.pitStart = car.progress
  car.pitStationary = stationary
  car.newTyre = tyre
  car.move = null
  car.look = null
  car.lane = 0
  addEvent(race, 'pit', `${car.driver.short} pits${reason ? ` (${reason})` : ''}: ${stationary.toFixed(1)}s stop, ${TYRES[tyre].name}s`, car.id)
}

function retire(race, car, reason, rng) {
  if (car.finished || car.dnf) return
  car.dnf = reason
  car.total = null
  addEvent(race, 'dnf', `${car.driver.short} is out: ${reason}`, car.id)
  say(race, car, reason === 'Crash' || reason === 'Collision' ? 'crash' : 'breakdown', { part: reason.toLowerCase() })
  if (!race.sc && !race.checkered && (reason === 'Crash' || reason === 'Collision' ? rng.chance(0.75) : rng.chance(0.3))) {
    race.sc = { untilLap: leaderLap(race) + rng.int(2, 3) }
    for (const o of race.cars) o.drs = false // the safety car: all DRS is closed at once
    addEvent(race, 'sc', 'Safety car!')
    sayAll(race, 'sc')
  }
}

// a car crosses the line: lap time, tyre wear, finish, pit stop, problems
function crossLine(race, car, rng, at = race.t) {
  if (race.practice) return practiceLap(race, car, rng, at)
  const time = at - car.lapStart
  if (car.sector === 2) recordSector(race, car, 2, time - (car.sectorTimes[0] ?? 0) - (car.sectorTimes[1] ?? 0))
  car.lastSectors = car.sector === 2 ? [...car.sectorTimes] : [null, null, null]
  car.sectorTimes = [null, null, null]
  car.sector = 0
  car.lap += 1
  car.lapStart = at
  // a lap with the safety car out (at either end of it) doesn't count as a best lap
  const scLap = !!race.sc || car.scLap
  car.scLap = !!race.sc
  if (car.lap > 1 || time > 0) {
    car.lastLap = time
    if (car.lap > 1 && !scLap && (car.bestLap === null || time < car.bestLap)) car.bestLap = time
    if (car.lap > 1 && !scLap && (race.fastest === null || time < race.fastest.time)) {
      race.fastest = { id: car.id, time, lap: car.lap }
      if (car.lap > 3) {
        addEvent(race, 'fastest', `Fastest lap: ${car.driver.short} ${fmtLap(time)}`, car.id)
        say(race, car, 'fastest')
      }
    }
  }
  car.tyreAge += 1

  // the finish: the leader takes the flag after the last lap, then everyone else on their next crossing
  if (race.checkered || car.lap >= race.laps) {
    if (!race.checkered) {
      race.checkered = true
      addEvent(race, 'finish', `${car.driver.name} wins!`, car.id)
    }
    car.finished = true
    car.total = at
    if (car.used.length < 2 && !car.used.some(isWetTyre)) {
      car.penalty = 25
      car.total += 25
      addEvent(race, 'penalty', `${car.driver.short}: +25s, didn't use two tyre types`, car.id)
    }
    race.finishOrder.push(car.id)
    const place = race.finishOrder.length
    say(race, car, place === 1 ? 'win' : place <= 3 ? 'podium' : place <= 10 ? 'points' : 'finishLow', { pos: place })
    return
  }

  // problems (checked once a lap)
  const push = PUSH[car.push]
  if (rng.chance((1 - car.car.reliability / 100) * 0.012 * (0.5 + push.risk / 2) * (has(car.driver, 'sympathy') ? 0.7 : 1))) return retire(race, car, rng.pick(['Engine', 'Gearbox', 'Hydraulics', 'Brakes']), rng)
  const crashTrait =
    (has(car.driver, 'wild') ? 1.8 : has(car.driver, 'cool') ? 0.6 : 1) *
    (race.track.street && has(car.driver, 'street') ? 0.7 : 1) *
    (car.lap <= 2 && has(car.driver, 'rookie') ? 2 : 1) *
    weatherRisk(race, car)
  if (rng.chance(0.0055 * push.risk * crashTrait * (1.3 - car.driver.consistency / 100) * (1.3 - race.track.overtaking * 0.5))) return retire(race, car, 'Crash', rng)

  // safety car ends at the line once its laps are done
  if (race.sc && leaderLap(race) > race.sc.untilLap) {
    race.sc = null
    if (race.drs) {
      race.drs.fromLap = leaderLap(race) + 2 // no DRS for two laps after the restart
      race.drs.last = race.drs.last.map(() => null)
      for (const o of race.cars) o.drsOk = null
    }
    addEvent(race, 'sc', 'Safety car in: green flag!')
    sayAll(race, 'scEnd')
  }

  // team radio, once a lap: tyres going off, the gap to the car ahead, the last lap
  if (car.isPlayer) {
    if (car.tyreAge > TYRES[car.tyre].life * race.laps * 0.8 && car.warnedStint !== car.stops) {
      car.warnedStint = car.stops
      say(race, car, 'tyres')
    }
    if (race.laps - car.lap === 1) say(race, car, 'lastLap')
    const want = wantedKind(car.tyre, race.wet ?? 0)
    if (want !== tyreKind(car.tyre) && car.weatherWarned !== want + car.stops) {
      car.weatherWarned = want + car.stops
      say(race, car, want === 'slick' ? 'drying' : 'wetTyres', { tyre: want === 'slick' ? 'slick' : TYRES[want].name })
    }
    const rival = car.chasing && !race.sc ? race.cars.find((o) => o.id === car.chasing) : null
    if (rival) say(race, car, 'gapAhead', { r: rival.driver.short, gap: ((rival.progress - car.progress) * race.baseLap).toFixed(1) })
  }

  // pit stops: decided at the pit entry, before the line (see pitCall); the car is already in the entry lane
  const lapsLeft = race.laps - car.lap
  if (car.pitNext && lapsLeft >= 1) startPit(race, car, rng, car.pitNext.reason)
  car.pitNext = null
  car.entering = false
  car.lapTime = lapTimeFor(race, car, rng)
}

// the tyre a car will put on at its next stop (for the radio call: the same choice startPit makes)
function stopTyre(race, car) {
  if (car.boxNext) return car.boxNext
  const next = car.plan.find((s) => s.lap >= car.lap + 1)
  if (next) return next.tyre
  const lapsLeft = race.laps - (car.lap + 1)
  return lapsLeft <= TYRES.soft.life * race.laps ? 'soft' : lapsLeft <= TYRES.medium.life * race.laps ? 'medium' : 'hard'
}

// Should this car come in at the end of this lap? Decided as it reaches the pit entry. `lap` is the lap it's
// about to start. Returns the reason (an empty string for a planned stop), or null to stay out.
function pitCall(race, car, lap) {
  const lapsLeft = race.laps - lap
  if (lapsLeft < 1) return null
  if (car.boxNext) return ''
  if (!car.isPlayer) {
    // the weather: the AI teams change to the right tyres (some react a lap sooner than others)
    const want = wantedKind(car.tyre, race.wet ?? 0)
    if (want !== tyreKind(car.tyre) && rng01(race, car) < 0.5 + car.driver.racecraft / 250) {
      car.boxNext = want === 'slick' ? slickFor(race, lapsLeft) : want
      return want === 'slick' ? 'slicks: the track is drying' : `${TYRES[want].name.toLowerCase()}s for the rain`
    }
  }
  if (car.damage && !car.isPlayer) {
    const kind = wantedKind(car.tyre, race.wet ?? 0)
    car.boxNext = kind !== 'slick' ? kind : lapsLeft <= TYRES.soft.life * race.laps ? 'soft' : car.tyre === 'hard' ? 'medium' : 'hard'
    return `${car.damage.kind} damage`
  }
  const life = TYRES[car.tyre].life * race.laps
  const planned = car.plan.find((s) => s.lap === lap)
  if (!car.isPlayer) {
    const worn = car.tyreAge > life + 1 && lapsLeft > 2
    const cheapStop = race.sc && car.tyreAge > life * 0.4 && lapsLeft > 3 && car.plan.length > 0
    const mustStop = car.used.length < 2 && !car.used.some(isWetTyre) && lapsLeft === 1
    if (planned || worn || cheapStop || mustStop) return cheapStop && !planned ? 'under the safety car' : worn && !planned ? 'worn tyres' : ''
    return null
  }
  if (car.used.length < 2 && !car.used.some(isWetTyre) && race.wetKind === 'slick' && lapsLeft === 1 && car.plan.length === 0) {
    // the player forgot: the team calls them in so they don't get a penalty
    car.boxNext = car.tyre === 'hard' ? 'medium' : 'hard'
    return 'mandatory stop'
  }
  return planned ? '' : null
}

// ---- weather ----
// rain from the timeline (leader laps in a race, session time in practice); the track soaks quickly and dries slowly
function updateWeather(race, dt) {
  const x = race.practice ? race.t / race.baseLap : Math.max(0, ...race.cars.map((c) => c.progress))
  const rain = rainAt(race.rainTL, x)
  const wasRaining = (race.rain ?? 0) >= 0.12
  race.rain = rain
  const target = Math.min(1, rain * 1.15)
  const w = race.wet ?? 0
  const rate = target > w ? 1 / (0.7 * race.baseLap) : 1 / (3.2 * race.baseLap)
  race.wet = Math.max(0, Math.min(1, w + (target - w) * Math.min(1, dt * rate * 3)))
  if (!wasRaining && rain >= 0.12) {
    addEvent(race, 'weather', `${weatherWord(rain)} is falling!`)
    for (const car of race.cars) if (car.isPlayer && running(car)) say(race, car, 'rain')
  } else if (wasRaining && rain < 0.12) addEvent(race, 'weather', 'The rain has stopped.')
  const kind = wantedKind(race.wetKind === 'slick' ? 'soft' : race.wetKind, race.wet)
  if (kind !== race.wetKind) {
    race.wetKind = kind
    addEvent(race, 'weather', kind === 'slick' ? 'The track is drying: time for slicks' : kind === 'inter' ? 'The track is wet: intermediates are the tyre now' : 'Standing water: full wets needed')
  }
}
// the kind of tyre a car on these tyres should change to (a gap between the switch points, so nobody flip-flops)
function wantedKind(tyre, wet) {
  const kind = tyreKind(tyre)
  if (kind === 'slick') return wet >= 0.3 ? (wet >= 0.85 ? 'wet' : 'inter') : 'slick'
  if (kind === 'inter') return wet < 0.18 ? 'slick' : wet >= 0.88 ? 'wet' : 'inter'
  return wet < 0.18 ? 'slick' : wet < 0.72 ? 'inter' : 'wet'
}
// the slick for the laps that are left
const slickFor = (race, lapsLeft) => (lapsLeft <= TYRES.soft.life * race.laps ? 'soft' : lapsLeft <= TYRES.medium.life * race.laps ? 'medium' : 'hard')
// a repeatable "dice roll" for a car's weather call that doesn't touch the race's random numbers
function rng01(race, car) {
  let h = 2166136261
  for (const ch of `${car.id}:${car.lap}:${race.wetKind}`) h = Math.imul(h ^ ch.charCodeAt(0), 16777619)
  return ((h >>> 0) % 1000) / 1000
}
// how much more likely a mistake is in these conditions (slicks on a wet track are a handful)
function weatherRisk(race, car) {
  const w = race.wet ?? 0
  if (w < 0.05) return 1
  const wrong = !isWetTyre(car.tyre) ? Math.max(0, w - 0.25) * 8 : 0
  return (1 + w * 1.2 + wrong) * (has(car.driver, 'wetace') ? 0.6 : 1)
}

// practice: a lap is done. Timed laps count towards the programme the car is running.
const PROGRAMMES = {
  setup: { push: 'normal', gain: { setup: 22 } }, // trying set-up changes
  long: { push: 'normal', gain: { tyres: 20 } }, // a long run on used tyres: how they wear
  quali: { push: 'push', gain: { quali: 34 } }, // a qualifying lap on fresh soft tyres
}
function practiceLap(race, car, rng, at) {
  const time = at - car.lapStart
  if (car.sector === 2) recordSector(race, car, 2, time - (car.sectorTimes[0] ?? 0) - (car.sectorTimes[1] ?? 0))
  car.lastSectors = car.sector === 2 ? [...car.sectorTimes] : [null, null, null]
  car.sectorTimes = [null, null, null]
  car.sector = 0
  car.lapStart = at
  car.lap += 1
  car.tyreAge += 1
  if (!car.outLap) {
    car.lastLap = time
    car.laps = (car.laps ?? 0) + 1
    if (car.bestLap === null || time < car.bestLap) car.bestLap = time
    if (race.fastest === null || time < race.fastest.time) race.fastest = { id: car.id, time, lap: car.lap }
    const prog = PROGRAMMES[car.program] ?? PROGRAMMES.setup
    const ok = car.program !== 'quali' || ((car.tyre === 'soft' || isWetTyre(car.tyre)) && car.tyreAge <= 3)
    const okLong = car.program !== 'long' || car.tyreAge >= 2
    const learn = has(car.driver, 'learner') ? 1.3 : 1
    if (ok && okLong) for (const [k, v] of Object.entries(prog.gain)) car.data[k] = Math.min(100, Math.round(car.data[k] + v * learn))
    car.log.push({ lap: car.laps, time, tyre: car.tyre, age: car.tyreAge, setup: car.setup ? { ...car.setup } : null, sectors: car.lastSectors.slice(), proto: !!car.proto, inLap: !!car.boxNext })
    if (car.log.length > 80) car.log.shift()
  }
  car.outLap = false
  car.pitNext = null
  car.entering = false
  // practice: the team changes to the right tyres for the weather by itself
  const want = wantedKind(car.tyre, race.wet ?? 0)
  if (!car.boxNext && want !== tyreKind(car.tyre)) car.boxNext = want === 'slick' ? 'medium' : want
  if (car.boxNext) {
    startPit(race, car, rng, '')
    car.outLap = true // the lap out of the pits isn't a timed lap
    if (car.setupNext) {
      // the mechanics change the wing and suspension while it's in
      car.setup = { ...car.setupNext }
      car.setupNext = null
    }
  }
  car.lapTime = lapTimeFor(race, car, rng)
}

export function fmtLap(t) {
  const m = Math.floor(t / 60)
  const s = t - m * 60
  return `${m}:${s.toFixed(3).padStart(6, '0')}`
}

function sortOrder(race) {
  // finishers in order of total time (a time penalty can drop a car behind others)
  const finished = race.finishOrder.map((id) => race.cars.find((c) => c.id === id)).sort((a, b) => a.total - b.total)
  const run = race.cars.filter(running).sort((a, b) => b.progress - a.progress)
  const out = race.cars.filter((c) => c.dnf).sort((a, b) => b.progress - a.progress)
  race.order = [...finished, ...run, ...out].map((c) => c.id)
}

// move the race on by `seconds`
export function stepRace(race, seconds) {
  if (race.done) return race
  const rng = makeRng(race.rng)
  const byId = Object.fromEntries(race.cars.map((c) => [c.id, c]))
  let left = seconds
  while (left > 1e-9 && !race.done) {
    const dt = Math.min(DT, left)
    left -= dt
    race.t += dt
    updateWeather(race, dt)
    const scSpeed = race.sc ? 1 / (race.baseLap * 1.45) : null
    // leader first, so each car reacts to where the car ahead already is
    const order = race.order.map((id) => byId[id]).filter(running)
    for (const c of race.cars) c.drs = false // (DRS is worked out again below for the cars still racing)
    const onTrack = order.filter((c) => c.pitTimer <= 0 && c.progress > -0.5)
    for (const c of order) c.underAttack = false
    let ahead = null
    for (const car of order) {
      car.passFx = Math.max(0, car.passFx - dt)
      updateTelemetry(race, car, dt)
      if (car.isPlayer && !race.practice && car.push === 'push' && car.ers <= 0) say(race, car, 'ers')
      if (!car.isPlayer && !race.practice) aiTactics(race, car, rng)
      // where the driver wants to be across the track: looking up the inside (or round the outside) of the car ahead,
      // covering the line when someone's attacking, otherwise back on the racing line
      if (!car.move) {
        let target = 0
        if (car.chasing && car.look) target = car.look.side * 0.45
        else if (car.cover && race.t - car.cover.t < 0.8) target = car.cover.side * 0.35
        car.lane += (target - car.lane) * Math.min(1, dt * 1.4)
      }
      if (car.pitTimer > 0) {
        car.pitTimer -= dt
        // driving down the pit lane (the others go past on the track)
        car.progress = car.pitStart + PIT_LANE * Math.min(1, 1 - car.pitTimer / car.pitTotal)
        if (car.pitTimer <= 0) {
          // out of the pits into the exit lane alongside the track: it merges when there's a gap
          car.merging = { t: 0 }
        }
        if (car.pitTimer <= 0) {
          car.progress = car.pitStart + PIT_LANE
          car.pitTimer = 0
          car.tyre = car.newTyre
          car.tyreAge = 0
          car.tyreTemp = 76 // fresh tyres off the blankets
          if (car.garageStart) {
            car.garageStart = false
            car.stops = 0
            car.lapStart = race.t
          }
          car.stops += 1
          if (!car.used.includes(car.tyre)) car.used.push(car.tyre)
          car.lapTime = lapTimeFor(race, car, rng)
          onTrack.push(car) // back on the track: the next car out of the pits must wait for it
        }
        continue // in the pit lane: the others go past
      }
      let speed = 1 / (car.lapTime * paceNow(car, race))
      if (scSpeed !== null) {
        // behind the safety car: slow, but cars catch up to the queue
        const gapLaps = ahead ? ahead.progress - car.progress : 0
        speed = ahead && gapLaps > gapShare(race, ahead, 25) ? Math.max(scSpeed * 1.6, speed * 0.8) : scSpeed
      }
      // DRS: in an activation zone with the right to use it, the rear wing is open
      car.drs = false
      if (race.drs && car.drsOk && drsAllowed(race, car)) {
        const p = frac(car.progress)
        for (const z of race.drs.zones)
          if (car.drsOk[z.det] && inLapRange(p, z.from, z.to)) {
            car.drs = true
            speed *= 1 + DRS_GAIN
            break
          }
      }
      // an overtaking move takes a few seconds: pull out of the slipstream, go side by side, then complete it (or back off)
      const mv = car.move
      if (mv) {
        mv.t -= dt
        const target = byId[mv.on]
        if (mv.success) speed *= mv.boost ?? 1.014 // the tow and the run out of the corner: enough to get fully past
        car.lane = mv.side
        if (target && running(target) && target.pitTimer <= 0) target.lane = -mv.side * 0.55
        // done once the other car is clearly behind on the road (this also works when lapping a backmarker)
        const g = target ? frac(target.progress - car.progress) : 0
        const behind = g > 0.5 && 1 - g > 0.0016
        const done = !target || !running(target) || target.pitTimer > 0 || behind
        // a move that didn't stick: stay alongside (on its own line) and drop back until there's room to tuck in
        // (whichever of the two is slightly ahead: the line is only given up once they're a car length apart, either way)
        if (!done && !mv.success && mv.t <= 0 && Math.min(g, 1 - g) < gapShare(race, { progress: car.progress + g }, FOLLOW_M)) {
          mv.t = 0.25
          speed *= g > 0.5 ? 1.01 : 0.985
        }
        if (done || mv.t <= 0) {
          // completes the move (only if the two are in different lines: otherwise it can't get past, and just gives up)
          if (!done && mv.success && target && Math.abs((car.off ?? 0) - (target.off ?? 0)) > CAR_WIDTH_M) car.progress += Math.max(0, g + 0.0016)
          car.move = null
        }
      }
      let next = car.progress + speed * dt
      car.chasing = null
      // the car physically ahead on the road (it may be a lap down, or a lap up)
      let A = null
      let gA = 1
      for (const o of onTrack) {
        if (o === car || o.entering || o.merging) continue // in their own lane (pit entry / exit)
        const g = frac(o.progress - car.progress)
        if (g > 1e-9 && g < gA) {
          gA = g
          A = o
        }
      }
      // the pit entry and exit lanes run alongside the track: no queueing there
      if (car.merging) {
        car.merging.t += dt
        const room = gapShare(race, { progress: car.progress }, FOLLOW_M)
        const clear = onTrack.every((o) => o === car || o.merging || o.entering || (frac(o.progress - car.progress) > room && 1 - frac(o.progress - car.progress) > room))
        if (clear || car.merging.t > 14) car.merging = null
      }
      if (car.entering) {
        // braking for the pit entry: down towards the speed limit by the line
        const u = Math.max(0, Math.min(1, (frac(car.progress) - race.pitEntry) / Math.max(0.01, 1 - race.pitEntry)))
        next = car.progress + speed * (1 - 0.3 * u) * dt
      }
      if (A && gA < 0.5 && !car.merging && !car.entering) {
        const aheadP = car.progress + gA // where the car ahead is, in this car's lap count
        const lapping = Math.round(A.progress - aheadP) < 0 // it's a lap (or more) down: it lets this car by
        // only side by side once it has really steered across: until then the two are still in the same line
        const apart = Math.abs((car.off ?? 0) - (A.off ?? 0)) > CAR_WIDTH_M
        const alongside = car.move && apart
        const minGap = gapShare(race, { progress: aheadP }, alongside ? ALONGSIDE_M : FOLLOW_M)
        const limit = aheadP - minGap
        const gapS = gA * race.baseLap
        // close behind on a racing lap (not on the opening lap or behind the safety car): looking for a way past
        const early = car.lap > 0 || car.progress > (has(car.driver, 'starter') ? 0.03 : 0.12)
        if (gapS < (car.order === 'attack' ? 1.0 : 0.6) && early && !race.sc && !lapping) {
          car.chasing = A.id
          if (gapS < 0.8) {
            A.underAttack = true
            A.attackedAt = race.t
          }
          // where to look for a way past: up the inside of the next corner, round the outside, or switching sides
          if (!car.look || car.look.target !== A.id || race.t > car.look.until) {
            const inside = nextCornerSide(race, car)
            const r = rng.next()
            const side = r < 0.55 ? inside : r < 0.85 ? -inside : car.look?.side ? -car.look.side : inside
            car.look = { target: A.id, side, until: race.t + rng.range(2.5, 5) }
          }
          // the car ahead covers that side if it's defending (or it's a driver who always does)
          if (gapS < 0.7 && (A.order === 'defend' || has(A.driver, 'defender') || A.driver.racecraft > 72)) A.cover = { side: car.look.side, t: race.t }
        }
        // overtake mode: an attacking car with battery left closes in on the car ahead
        const attacking = car.order === 'attack' && car.ers > 5 && !race.sc
        if (attacking && car.chasing) next = car.progress + speed * 1.005 * dt
        if (car.move?.success && car.move.on === A.id && apart) {
          // going past, and now alongside: not held up
        } else if (next > limit) {
          if (lapping && !race.sc) {
            // blue flags: the backmarker moves over and lets the leaders through
            const need = gA + 0.0022
            const t = Math.max(2, (need * car.lapTime) / 0.05)
            car.move = { on: A.id, side: rng.chance(0.5) ? 1 : -1, t: t + 0.5, success: true, boost: 1 + (need * car.lapTime) / t }
          } else if (!race.sc && early && !car.move && car.order !== 'hold') {
            car.battle -= dt
            if (car.battle <= 0) {
              const attack = car.order === 'attack' && car.ers > 5
              const defend = A.order === 'defend' && A.ers > 5
              const quicker = (A.lapTime - car.lapTime) / race.baseLap // e.g. 0.01 = 1% quicker
              const skill = (car.driver.racecraft - A.driver.racecraft) / 100
              // in practice nobody fights: a faster car is let past
              let chance = race.practice ? 0.95 : Math.max(0, Math.min(0.85, (0.04 + quicker * 16 + skill * 0.22) * (0.25 + race.track.overtaking)))
              if (!race.practice) {
                if (attack) chance = Math.min(0.9, chance * 2.2 + 0.08) // told to go for it: more, and braver, attempts
                if (defend) chance *= 0.7 // the car ahead covers the inside
                if (has(car.driver, 'overtaker')) chance *= 1.4
                if (has(A.driver, 'defender')) chance *= 0.7
                if (car.lap === 0 && has(car.driver, 'starter')) chance *= 1.5
                chance *= setupOvertake(car.setup) // low wing: quicker down the straights
                chance *= 1 - (race.wet ?? 0) * 0.25 // spray and less grip: harder to pass in the wet
                if (car.drs) chance = Math.min(0.92, chance * 1.6 + 0.05) // DRS: a big speed advantage on the straight
                // a team player waves a quicker team-mate through
                if (A.teamId === car.teamId && has(A.driver, 'teamplayer') && quicker > 0) chance = 0.95
                chance = Math.min(0.95, chance)
              }
              car.battle = (attack ? 1.0 : 2.2) * (has(car.driver, 'aggressive') ? 0.6 : 1)
              const side = car.look?.side ?? (rng.chance(0.5) ? 1 : -1) // the side it's been showing a nose
              if (rng.chance(chance)) {
                // how much faster it needs to be, over the move, to get clean past (never more than 6%)
                const need = gA + 0.0022
                let t = rng.range(2.5, 4.5)
                t = Math.max(t, (need * car.lapTime) / 0.06)
                const boost = 1 + (need * car.lapTime) / t
                car.move = { on: A.id, side, t: t + 0.5, success: true, boost }
                car.passFx = 3
                A.battle = Math.max(A.battle, 6) // the passed car needs a few seconds before it can strike back
                if (!race.practice) {
                  addEvent(race, 'overtake', `${car.driver.short} passes ${A.driver.short}`, car.id)
                  say(race, car, 'pass', { r: A.driver.short })
                  say(race, A, 'passed', { r: car.driver.short })
                }
              } else if (rng.chance(attack ? 0.6 : 0.45)) {
                // a look up the inside that doesn't stick: alongside for a moment, then back in line
                car.move = { on: A.id, side, t: rng.range(1.2, 2.2), success: false }
                if (!race.practice && (car.isPlayer || A.isPlayer) && attack) addEvent(race, 'attempt', `${car.driver.short} has a look at ${A.driver.short}: no way through this time`, car.id)
                // ...and now and then it ends in contact (more likely for drivers with less racecraft, and when it's on the limit)
                const risk = 0.035 * (1.6 - (car.driver.racecraft + A.driver.racecraft) / 200) * (attack ? 0.8 : 1) * (defend ? 1.1 : 1) * (has(car.driver, 'aggressive') ? 1.4 : 1) * (has(car.driver, 'cool') ? 0.7 : 1) * (1 + (race.wet ?? 0) * 0.8)
                const friendly = A.teamId === car.teamId && (has(A.driver, 'teamplayer') || has(car.driver, 'teamplayer'))
                if (!race.practice && !friendly && rng.chance(risk)) contact(race, car, A, rng)
              }
            }
          }
          if (!(car.move?.success && car.move.on === A.id && apart)) next = Math.max(car.progress, Math.min(next, limit))
        }
      }
      const prevProg = car.progress
      const before = Math.floor(car.progress)
      if (race.geo && !car.entering && !car.merging) {
        // HITBOXES (see hitbox.js). Whatever was decided above, a car's box never goes into another car's box:
        // 1) it is held back behind a car that is in its line, 2) it won't steer over into a car that's beside it.
        const g = race.geo
        const cur = car.off ?? 0
        const d0 = distanceAt(g, prevProg) * g.length
        const me = { d: d0, off: cur }
        // only cars within about 120 m matter (a step is at most a few tens of metres): the rest are skipped, which keeps this cheap
        const near = 120 / g.length
        const others = onTrack.filter((o) => {
          if (o === car || o.entering || o.merging || o.pitTimer > 0) return false
          const gp = frac(o.progress - prevProg)
          return gp < near || gp > 1 - near
        })
        // where it steers to over this step (a step is a lot of road: it can only move over so fast)
        const boxes = others.map((o) => boxOf(g, o))
        const steer = (to) => {
          const dTo = distanceAt(g, to) * g.length
          const travel = Math.max(0, Math.min(60, dTo - d0))
          const step = travel * STEER + dt * 0.05
          let cand = cur + Math.max(-step, Math.min(step, car.lane * LANE_M - cur))
          const meTo = { d: dTo, off: cur }
          for (let i = 0; i < others.length; i++) {
            const o = others[i]
            const ob = boxes[i]
            const g0 = alongGap(g, me, ob)
            const g1 = alongGap(g, meTo, ob)
            if (Math.min(Math.abs(g0), Math.abs(g1)) > CAR_LEN_M + 1 && g0 * g1 > 0) continue // not near, and not driving past it
            const now = Math.abs(cur - (o.off ?? 0))
            const then = Math.abs(cand - (o.off ?? 0))
            if (then < CAR_WIDTH_M && then < now) cand = cur // holds its line until the other car is clear
          }
          return cand
        }
        let cand = steer(next)
        for (let i = 0; i < others.length; i++) {
          const o = others[i]
          const gapNow = frac(o.progress - prevProg)
          if (gapNow > 0.5) continue // behind
          if (Math.abs(cand - (o.off ?? 0)) >= CAR_WIDTH_M) continue // in a different line: not in the way
          // the nose of this car stays a car length (plus the margin) off the other's tail, measured in real metres
          const oD = boxes[i]
          const room = (p) => alongGap(g, { d: distanceAt(g, p) * g.length, off: 0 }, oD) // metres from here to the other car
          if (room(next) >= CAR_LEN_M + 0.8) continue
          let lo = prevProg
          let hi = next
          if (room(lo) < CAR_LEN_M + 0.8) {
            // already too close (a car that has just been passed, with the other one back in its line just ahead): it doesn't
            // stop dead, it keeps the same distance (a touch more) behind the car in front and lets it pull away
            const follow = prevProg + Math.max(0, o.step ?? 0) * 0.97
            next = Math.max(prevProg, Math.min(next, follow))
          }
          else {
            for (let i = 0; i < 10; i++) {
              const mid = (lo + hi) / 2
              if (room(mid) >= CAR_LEN_M + 0.8) lo = mid
              else hi = mid
            }
            next = lo
          }
          cand = steer(next) // it travels less now, so it steers over less
        }
        car.off = cand
      }
      car.step = next - prevProg // how far it went this step (a car close behind keeps pace with it instead of stopping)
      car.progress = next
      if (race.drs && running(car)) drsDetect(race, car, prevProg, next, dt)
      if (race.trapAt !== null && running(car)) trapCheck(race, car, prevProg, next)
      if (Math.floor(next) > before && before >= 0) {
        // the exact moment it crossed the line, between the last step and this one (so lap times aren't rounded)
        const alpha = next > prevProg ? (Math.floor(next) - prevProg) / (next - prevProg) : 1
        crossLine(race, car, rng, race.t - dt * (1 - alpha))
      }
      if (running(car)) sectorTick(race, car, Math.floor(next) > before ? Math.floor(next) : prevProg, dt)
      // reaching the pit entry: does it come in this lap? (it then moves over into the pit entry lane)
      if (running(car) && car.pitTimer <= 0 && !race.checkered) {
        const f0 = frac(prevProg)
        const f1 = frac(car.progress)
        if (f1 >= race.pitEntry && (f0 < race.pitEntry || f1 < f0) && car.progress > 0.5 && !car.pitNext && !race.track.noPit) {
          if (race.practice) {
            if (car.boxNext) car.pitNext = { reason: '' }
          } else {
            const why = pitCall(race, car, car.lap + 1)
            if (why !== null) {
              car.pitNext = { reason: why }
              say(race, car, 'box', { tyre: TYRES[stopTyre(race, car)].name })
            }
          }
        }
        car.entering = !!car.pitNext && frac(car.progress) >= race.pitEntry
      }
      if (!car.finished && !car.dnf && car.pitTimer <= 0) ahead = car
      else if (car.finished || car.dnf) {
        // leaves the track
      }
    }
    sortOrder(race)
    if (race.checkered && race.cars.every((c) => c.finished || c.dnf)) race.done = true
    if (race.practice && race.t >= race.session) race.done = true
  }
  race.rng = rng.state
  return race
}

// the team on the pit wall: change push level, call a car in, or cancel the call
export function command(race, id, cmd) {
  const car = race.cars.find((c) => c.id === id)
  if (!car || !running(car)) return race
  if (cmd.push) {
    const was = car.push
    car.push = cmd.push
    if (was !== cmd.push) say(race, car, cmd.push === 'push' ? 'pushOn' : cmd.push === 'save' ? 'saveOn' : 'normalOn')
  }
  if (cmd.order !== undefined) {
    const was = car.order ?? null
    car.order = cmd.order // 'attack' | 'defend' | 'hold' | null
    if (was !== (cmd.order ?? null)) say(race, car, cmd.order ?? 'raceOn')
  }
  if (cmd.box !== undefined && !race.track.noPit) {
    const was = car.boxNext
    car.boxNext = cmd.box // a tyre name, or null to cancel
    if (cmd.box) say(race, car, 'boxAck', { tyre: TYRES[cmd.box].name })
    else if (was) say(race, car, 'boxCancel')
  }
  if (cmd.setup && race.practice) {
    // practice / test day: a new set-up. The car comes in for it on its next lap (same tyres back on).
    if (car.garageStart && car.pitTimer > 0) car.setup = { wing: cmd.setup.wing, susp: cmd.setup.susp } // still in the garage: done before it goes out
    else {
      car.setupNext = { wing: cmd.setup.wing, susp: cmd.setup.susp }
      if (!car.boxNext) car.boxNext = car.tyre
    }
  }
  if (cmd.program && race.practice) {
    // practice: switch programme. The car pits for the tyres the programme needs.
    car.program = cmd.program
    car.push = PROGRAMMES[cmd.program].push
    const wetKind = wantedKind(car.tyre, race.wet ?? 0)
    const want = wetKind !== 'slick' ? wetKind : cmd.program === 'quali' ? 'soft' : cmd.program === 'long' ? (car.tyre === 'soft' || isWetTyre(car.tyre) ? 'medium' : car.tyre) : isWetTyre(car.tyre) ? 'medium' : car.tyre
    car.boxNext = want !== car.tyre || cmd.program === 'quali' ? want : null
    say(race, car, cmd.program === 'quali' ? 'progQuali' : cmd.program === 'long' ? 'progLong' : 'progSetup')
  }
  return race
}

// gaps for the timing screen: to the leader and to the car ahead, in seconds (or laps behind)
export function timing(race) {
  const byId = Object.fromEntries(race.cars.map((c) => [c.id, c]))
  const order = race.order.map((id) => byId[id])
  const leader = order[0]
  return order.map((c, i) => {
    let gap = null
    let lapsDown = 0
    if (c.dnf) gap = null
    else if (c.finished && leader.finished) gap = c.total - leader.total
    else {
      const d = leader.progress - c.progress
      lapsDown = Math.floor(d)
      gap = d * race.baseLap
    }
    const prev = order[i - 1]
    let interval = null
    if (prev && !c.dnf && !prev.dnf) interval = c.finished && prev.finished ? c.total - prev.total : (prev.progress - c.progress) * race.baseLap
    return { car: c, pos: i + 1, gap, interval, lapsDown }
  })
}

// final classification with points
export function results(race) {
  const rows = timing(race)
  return rows.map((r) => ({
    id: r.car.id,
    teamId: r.car.teamId,
    pos: r.pos,
    dnf: r.car.dnf,
    gap: r.gap,
    laps: r.car.lap,
    stops: r.car.stops,
    bestLap: r.car.bestLap,
    penalty: r.car.penalty,
    points: !r.car.dnf && r.pos <= POINTS.length ? POINTS[r.pos - 1] : 0,
    fastest: race.fastest?.id === r.car.id,
  }))
}

// qualifying: one flying lap each on fresh softs (with some risk of a mistake)
// rain: how wet qualifying is (0..1): everyone on the right tyres, slower, more mistakes, wet-weather aces shine
export function qualifying({ series, track, entrants, seed = 1, rain = 0 }) {
  const wet = Math.min(1, rain * 1.15)
  const kind = idealKind(wet)
  const rng = makeRng(seed)
  const base = baseLapTime(series, track)
  return entrants
    .map((e) => {
      let f = 0
      f -= (carScore(e.car, track) - 50) * 0.0007
      f -= (e.driver.pace - 50) * 0.0005
      f -= kind === 'slick' ? TYRES.soft.pace : 0
      f += kind === 'slick' ? wetPenalty('soft', wet) : wetPenalty(kind, wet)
      if (has(e.driver, 'wetace')) f -= 0.006 * wet
      f += rng.gauss() * 0.005 * wet
      f -= (e.prep?.pace ?? 0) + (e.prep?.qualiPace ?? 0)
      f -= setupPace(e.setup, track)
      if (track.street && has(e.driver, 'street')) f -= 0.003
      if (has(e.driver, 'qualifier')) f -= 0.003
      if (has(e.driver, 'racer')) f += 0.001
      f += rng.gauss() * 0.004 * (1.3 - e.driver.consistency / 100)
      const slip = (has(e.driver, 'cool') ? 0.5 : has(e.driver, 'wild') ? 1.8 : 1) * (has(e.driver, 'veteran') ? 0.7 : 1) * (has(e.driver, 'rookie') ? 1.5 : 1)
      if (rng.chance(0.04 * (1 + wet * 2) * slip * (1.3 - e.driver.consistency / 100) * (e.prep?.qualiMistake ?? 1))) f += rng.range(0.01, 0.03) // a mistake
      return { id: e.id, time: base * (1 + f) }
    })
    .sort((a, b) => a.time - b.time)
}
