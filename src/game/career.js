// The career: your team, the other teams, drivers, money, sponsors, staff, upgrades and the season.
// A career is one plain object (saved as JSON). Functions here take it and return a changed copy.
import { SERIES, CAREERS, POINTS } from './series.js'
import { TRACKS, SEASON_TRACKS } from './tracks.js'
import { rollTraits, seededFrom } from './traits.js'
import { FIRST, LAST, NATIONS, TEAM_WORDS, TEAM_COLORS, SPONSOR_NAMES } from './names.js'
import { newSeed } from './rng.js'

export const PARTS = { power: 'Power unit', aero: 'Aerodynamics', handling: 'Chassis & handling', reliability: 'Reliability' }
export const STAFF = {
  engineer: { name: 'Race engineer', what: 'Helps your drivers find pace: +1 pace per level above 1.' },
  mechanic: { name: 'Chief mechanic', what: 'Faster pit stops and a more reliable car.' },
  designer: { name: 'Car designer', what: 'Bigger gains from every upgrade.' },
}
export const MAX_STAFF = 5

const rand = (lo, hi) => lo + Math.random() * (hi - lo)
const randInt = (lo, hi) => Math.floor(rand(lo, hi + 1))
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)]
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v))
const shuffle = (a) => {
  const b = [...a]
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[b[i], b[j]] = [b[j], b[i]]
  }
  return b
}

// ---- money ----
// all amounts are "units" multiplied by the series' money scale
export const unit = (seriesId) => 10000 * SERIES[seriesId].money
export const fmtMoney = (n) => {
  const a = Math.abs(n)
  const s = a >= 1e6 ? `$${(a / 1e6).toFixed(a >= 1e8 ? 0 : 1)}M` : a >= 1e3 ? `$${Math.round(a / 1e3)}k` : `$${Math.round(a)}`
  return n < 0 ? `−${s}` : s
}
const PRIZE = [6, 5.2, 4.5, 4, 3.5, 3.1, 2.7, 2.4, 2.1, 1.8, 1.5, 1.3, 1.1, 1, 0.9, 0.8, 0.7, 0.6, 0.5, 0.4] // per car, per race
const TEAM_PRIZE = [30, 25, 21, 18, 15, 12.5, 10.5, 9, 7.5, 6] // end of season, by team position
const STAFF_PAY = 0.35 // per level, per race
const RUNNING_COST = 1 // per race
const UPGRADE_COST = 4 // per upgrade
const UPGRADE_GAIN = 5 // points per upgrade, before the designer's bonus

// ---- drivers ----
// how good drivers are in each series (pace range); they improve with experience as you climb
const DRIVER_LEVEL = { kart: [32, 58], rookie: [40, 64], pro: [46, 72], elite: [52, 80], wgp: [60, 94] }

function makeDriver(seriesId, taken, opts = {}) {
  const [lo, hi] = DRIVER_LEVEL[seriesId]
  let name
  for (let tries = 0; tries < 50; tries++) {
    name = `${pick(FIRST)} ${pick(LAST)}`
    if (!taken.has(name)) break
  }
  taken.add(name)
  const young = opts.young ?? Math.random() < 0.5
  const age = young ? randInt(16, 21) : randInt(22, 33)
  const pace = Math.round(opts.pace ?? rand(lo, hi))
  const potential = Math.round(clamp(pace + (young ? rand(5, 25) : rand(0, 8)), pace, 99))
  const last = name.split(' ').slice(1).join(' ')
  return {
    id: `d${Math.random().toString(36).slice(2, 9)}`,
    name,
    short: last.slice(0, 3).toUpperCase(),
    flag: pick(NATIONS),
    age,
    pace,
    racecraft: Math.round(clamp(pace + rand(-12, 12), 20, 99)),
    consistency: Math.round(clamp(rand(45, 90), 20, 99)),
    potential,
    traits: rollTraits(),
    salary: 0, // set when a team signs them (per season)
    contract: 0,
    teamId: null,
  }
}

// what a driver asks for per season (in units of the series)
export const askingSalary = (d, seriesId) => {
  const [lo, hi] = DRIVER_LEVEL[seriesId]
  const rel = clamp((d.pace - lo) / (hi - lo), 0, 1.3)
  return Math.round((1 + rel * rel * 9) * unit(seriesId))
}
export const driverRating = (d) => Math.round(d.pace * 0.6 + d.racecraft * 0.2 + d.consistency * 0.2)

// ---- teams ----
// how strong the AI teams are in each series (car level = base + spread * the team's level), and how fast they develop
const AI = {
  kart: { base: 40, spread: 26, dev: 0.7 },
  rookie: { base: 41, spread: 27, dev: 0.8 },
  pro: { base: 42, spread: 28, dev: 0.95 },
  elite: { base: 44, spread: 30, dev: 1.15 },
  wgp: { base: 50, spread: 34, dev: 1.7 },
}
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
function colorDistance(a, b) {
  const [x, y] = [rgb(a), rgb(b)]
  return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2])
}

function makeAiTeam(seriesId, takenNames, takenColors, taken) {
  let words
  for (let k = 0; k < 40; k++) {
    words = pick(TEAM_WORDS)
    if (!takenNames.has(words[0])) break
  }
  takenNames.add(words[0])
  // a livery nobody else has (and not too close to one already taken, like your own)
  let colors = shuffle(TEAM_COLORS).find((c) => ![...takenColors].some((t) => colorDistance(t, c[0]) < 75)) ?? TEAM_COLORS.find((c) => !takenColors.has(c[0])) ?? pick(TEAM_COLORS)
  takenColors.add(colors[0])
  const level = rand(0, 1)
  const ai = AI[seriesId]
  const part = () => Math.round(clamp(ai.base + level * ai.spread + rand(-5, 5), 25, 95))
  return {
    id: `t${Math.random().toString(36).slice(2, 9)}`,
    name: `${words[0]} ${words[1]}`,
    short: words[0].slice(0, 3).toUpperCase(),
    color: colors[0],
    color2: colors[1],
    car: { power: part(), aero: part(), handling: part(), reliability: Math.round(clamp(80 + level * 14 + rand(-4, 4), 70, 99)) },
    pitTime: +rand(2.3, 3.4).toFixed(2),
    level,
    drivers: [],
    taken,
  }
}

// fill a series with AI teams (and their drivers) around the player's team
function buildField(c, seriesId) {
  const takenNames = new Set([c.team.name.split(' ')[0]])
  const takenColors = new Set([c.team.color])
  const taken = new Set(Object.values(c.drivers).map((d) => d.name))
  const teams = []
  for (let i = 0; i < SERIES[seriesId].teams - 1; i++) {
    const t = makeAiTeam(seriesId, takenNames, takenColors, null)
    delete t.taken
    for (let k = 0; k < 2; k++) {
      // better teams get better drivers
      const [lo, hi] = DRIVER_LEVEL[seriesId]
      const d = makeDriver(seriesId, taken, { pace: clamp(lo + (hi - lo) * (t.level * 0.7 + rand(0, 0.35)), lo, hi + 4) })
      d.teamId = t.id
      d.salary = askingSalary(d, seriesId)
      d.contract = randInt(1, 3)
      c.drivers[d.id] = d
      t.drivers.push(d.id)
    }
    delete t.level
    teams.push(t)
  }
  return teams
}

function freeAgents(c, seriesId, n = 8) {
  const taken = new Set(Object.values(c.drivers).map((d) => d.name))
  const out = []
  for (let i = 0; i < n; i++) {
    const d = makeDriver(seriesId, taken)
    c.drivers[d.id] = d
    out.push(d.id)
  }
  return out
}

function sponsorOffers(c, kind) {
  const u = unit(c.series)
  const rep = c.team.reputation
  const names = shuffle(SPONSOR_NAMES).filter((n) => !c.team.sponsors.some((s) => s.name === n)).slice(0, 3)
  const goals = [
    { goal: 'points', text: 'Score points in a race', bonus: 1.2 },
    { goal: 'top6', text: 'Finish in the top 6', bonus: 2.2 },
    { goal: 'podium', text: 'Finish on the podium', bonus: 4 },
    { goal: 'both', text: 'Both cars in the points', bonus: 3 },
    { goal: 'win', text: 'Win a race', bonus: 7 },
    { goal: 'finish', text: 'Both cars finish', bonus: 0.8 },
  ]
  const base = kind === 'title' ? 2.2 : 0.9
  return names.map((name, i) => {
    // safer deals pay more per race with a small bonus; riskier deals pay less with a big bonus
    const g = goals[Math.min(goals.length - 1, Math.floor(rand(0, 1) * (kind === 'title' ? 5 : 6)))]
    const perRace = Math.round((base + rep / 60 + rand(-0.3, 0.6) - g.bonus * 0.08) * u)
    return { id: `s${i}${Math.random().toString(36).slice(2, 7)}`, name, kind, perRace, goal: g.goal, goalText: g.text, bonus: Math.round(g.bonus * u * (kind === 'title' ? 1 : 0.5)) }
  })
}

function newCalendar(c) {
  const n = CAREERS[c.length].races[c.series]
  // a random pick of the real circuits, raced in the real calendar's order
  const pick = shuffle(SEASON_TRACKS.map((t, i) => i)).slice(0, Math.min(n, SEASON_TRACKS.length)).sort((a, b) => a - b)
  return pick.map((i) => ({ trackId: SEASON_TRACKS[i].id, done: false }))
}

// ---- older saves ----
// careers started before the real circuits arrived: the rounds still to come move to real circuits
export function migrateCareer(c0) {
  if (!c0?.calendar) return c0
  // drivers from before traits existed get theirs (always the same ones for the same driver)
  if (Object.values(c0.drivers).some((d) => !d.traits)) {
    c0 = structuredClone(c0)
    for (const d of Object.values(c0.drivers)) if (!d.traits) d.traits = rollTraits(seededFrom(d.id))
  }
  const real = new Set(SEASON_TRACKS.map((t) => t.id))
  if (c0.calendar.every((r) => r.done || real.has(r.trackId))) return c0
  const c = structuredClone(c0)
  const used = new Set(c.calendar.map((r) => r.trackId))
  const free = SEASON_TRACKS.filter((t) => !used.has(t.id))
  for (const r of c.calendar) {
    if (r.done || real.has(r.trackId)) continue
    const next = free.shift() ?? SEASON_TRACKS[Math.floor(Math.random() * SEASON_TRACKS.length)]
    r.trackId = next.id
  }
  return c
}

// ---- a new career ----
export function newCareer({ teamName, color, color2, length, slot }) {
  const tiers = CAREERS[length].tiers
  const series = tiers[0]
  const u = unit(series)
  const c = {
    v: 1,
    slot,
    created: Date.now(),
    length,
    tiers,
    tierIndex: 0,
    series,
    season: 1,
    year: 2027,
    phase: 'preseason', // preseason (pick sponsors) -> season -> seasonEnd -> (next season) ... -> champion
    round: 0,
    team: {
      id: 'player',
      name: teamName,
      short: teamName.replace(/[^A-Za-z]/g, '').slice(0, 3).toUpperCase() || 'YOU',
      color,
      color2,
      budget: Math.round(CAREERS[length].startBudget * u),
      reputation: 20,
      car: { power: CAREERS[length].startCar, aero: CAREERS[length].startCar, handling: CAREERS[length].startCar, reliability: 86 },
      staff: { engineer: 1, mechanic: 1, designer: 1 },
      sponsors: [],
      drivers: [],
      upgrades: [], // { part, gain, ready: round }
    },
    drivers: {},
    teams: [],
    market: [],
    offers: null,
    standings: { drivers: {}, teams: {} },
    calendar: [],
    lastRace: null,
    history: [],
    news: [],
  }
  c.teams = buildField(c, series)
  // two rookies to start with (cheap, not great)
  const taken = new Set(Object.values(c.drivers).map((d) => d.name))
  const [lo, hi] = DRIVER_LEVEL[series]
  for (let k = 0; k < 2; k++) {
    const d = makeDriver(series, taken, { pace: lo + (hi - lo) * rand(0.3, 0.45), young: true })
    d.teamId = 'player'
    d.salary = askingSalary(d, series)
    d.contract = 1
    c.drivers[d.id] = d
    c.team.drivers.push(d.id)
  }
  c.market = freeAgents(c, series)
  c.offers = { title: sponsorOffers(c, 'title'), minor: sponsorOffers(c, 'minor') }
  c.calendar = newCalendar(c)
  resetStandings(c)
  addNews(c, `Welcome to ${SERIES[series].name}! Pick your sponsors and get ready for round 1.`)
  return c
}

// ---- the test lab: a throwaway team (never saved) to try things out ----
export function testCareer({ series = 'wgp', trackId, car = 100, maxDrivers = true, traits = [[], []] }) {
  const c = newCareer({ teamName: 'Test Team', color: '#e11d48', color2: '#fde047', length: 'long', slot: 0 })
  c.test = true
  if (series !== c.series) {
    for (const t of c.teams) for (const id of t.drivers) delete c.drivers[id]
    for (const id of c.market) delete c.drivers[id]
    c.series = series
    c.teams = buildField(c, series)
    c.market = freeAgents(c, series)
  }
  c.team.car = { power: car, aero: car, handling: car, reliability: Math.min(99, car) }
  c.team.staff = maxDrivers ? { engineer: MAX_STAFF, mechanic: MAX_STAFF, designer: MAX_STAFF } : c.team.staff
  c.team.budget = 1000 * unit(series)
  c.team.drivers.forEach((id, k) => {
    const d = c.drivers[id]
    if (maxDrivers) {
      d.pace = 99
      d.racecraft = 99
      d.consistency = 99
      d.potential = 99
    }
    if (traits[k]?.length) d.traits = [...traits[k]]
  })
  c.calendar = [{ trackId: trackId ?? SEASON_TRACKS[0].id, done: false }]
  c.round = 0
  c.offers = null
  c.phase = 'season'
  resetStandings(c)
  return c
}

function resetStandings(c) {
  c.standings = { drivers: {}, teams: {} }
  for (const t of allTeams(c)) {
    c.standings.teams[t.id] = { points: 0, wins: 0, podiums: 0, best: 99 }
    for (const id of t.drivers) c.standings.drivers[id] = { points: 0, wins: 0, podiums: 0, best: 99 }
  }
}

function addNews(c, text) {
  c.news = [{ id: `${Date.now()}${Math.random()}`, season: c.season, round: c.round, text }, ...c.news].slice(0, 40)
}

export const allTeams = (c) => [c.team, ...c.teams]
export const teamById = (c, id) => allTeams(c).find((t) => t.id === id)
export const playerCar = (c) => {
  // the car as it races: reliability gets the chief mechanic's bonus
  const car = { ...c.team.car }
  car.reliability = clamp(car.reliability + (c.team.staff.mechanic - 1) * 2, 0, 99)
  return car
}
export const pitTimeOf = (c) => +(3.6 - (c.team.staff.mechanic - 1) * 0.35).toFixed(2)

// ---- spending ----
const copy = (c) => structuredClone(c)

export function pickSponsors(c0, titleId, minorId) {
  const c = copy(c0)
  const title = c.offers.title.find((s) => s.id === titleId)
  const minor = c.offers.minor.find((s) => s.id === minorId)
  c.team.sponsors = [title, minor].filter(Boolean)
  c.offers = null
  c.phase = 'season'
  addNews(c, `${[title, minor].filter(Boolean).map((s) => s.name).join(' and ')} sign on as sponsors.`)
  return c
}

// upgrades get harder as a part gets better: they cost more and give less near the top
export const upgradeCost = (c, part) => Math.round(UPGRADE_COST * unit(c.series) * (1 + (c.team.car[part] ?? 50) / 80))
export const upgradeGain = (c, part) => +(UPGRADE_GAIN * CAREERS[c.length].dev * (1 + (c.team.staff.designer - 1) * 0.2) * Math.max(0.2, (100 - (c.team.car[part] ?? 50)) / 55)).toFixed(1)

export function buyUpgrade(c0, part) {
  const c = copy(c0)
  const cost = upgradeCost(c, part)
  if (c.team.budget < cost || c.phase === 'seasonEnd' || c.team.upgrades.some((u) => u.part === part)) return c0 // one order per part at a time
  c.team.budget -= cost
  c.team.upgrades.push({ part, gain: upgradeGain(c, part), ready: c.round + 1 })
  addNews(c, `New ${PARTS[part].toLowerCase()} parts ordered: on the car from round ${Math.min(c.calendar.length, c.round + 2)}.`)
  return c
}

export const staffHireCost = (c, level) => Math.round(4 * level * unit(c.series))
export function upgradeStaff(c0, role) {
  const c = copy(c0)
  const next = c.team.staff[role] + 1
  const cost = staffHireCost(c, next)
  if (next > MAX_STAFF || c.team.budget < cost) return c0
  c.team.budget -= cost
  c.team.staff[role] = next
  addNews(c, `You hire a better ${STAFF[role].name.toLowerCase()} (level ${next}).`)
  return c
}

// swap one of your drivers for a free agent (the old one leaves; the new one signs for `years` seasons)
export function signDriver(c0, newId, replaceId, years = 2) {
  const c = copy(c0)
  const d = c.drivers[newId]
  if (!d || !c.market.includes(newId)) return c0
  const salary = askingSalary(d, c.series)
  const fee = Math.round(salary * 0.25) // signing bonus
  if (c.team.budget < fee) return c0
  c.team.budget -= fee
  const slot = c.team.drivers.indexOf(replaceId)
  if (slot < 0) return c0
  const old = c.drivers[replaceId]
  old.teamId = null
  old.contract = 0
  c.market = c.market.filter((id) => id !== newId)
  c.market.push(replaceId)
  d.teamId = 'player'
  d.salary = salary
  d.contract = years
  c.team.drivers[slot] = newId
  if (!c.standings.drivers[newId]) c.standings.drivers[newId] = { points: 0, wins: 0, podiums: 0, best: 99 }
  addNews(c, `${d.name} joins the team, replacing ${old.name}.`)
  return c
}

// ---- race weekends ----
export const nextTrack = (c) => TRACKS.find((t) => t.id === c.calendar[c.round]?.trackId)

// AI strategies: a few sensible plans (the lap numbers move about a bit)
export function aiStrategy(laps) {
  const r = Math.random()
  const at = (f) => clamp(Math.round(laps * f + rand(-1, 1)), 2, laps - 2)
  if (r < 0.4) return { start: 'medium', stops: [{ lap: at(0.5), tyre: 'hard' }] }
  if (r < 0.65) return { start: 'soft', stops: [{ lap: at(0.33), tyre: 'hard' }] }
  if (r < 0.85) return { start: 'hard', stops: [{ lap: at(0.6), tyre: 'medium' }] }
  return { start: 'soft', stops: [{ lap: at(0.3), tyre: 'medium' }, { lap: at(0.66), tyre: 'soft' }] }
}

// suggested plans shown on your strategy screen
export function strategyPresets(laps) {
  const at = (f) => clamp(Math.round(laps * f), 2, laps - 2)
  return [
    { id: 'mh', name: '1 stop: Medium → Hard', start: 'medium', stops: [{ lap: at(0.5), tyre: 'hard' }] },
    { id: 'sh', name: '1 stop: Soft → Hard', start: 'soft', stops: [{ lap: at(0.33), tyre: 'hard' }] },
    { id: 'hm', name: '1 stop: Hard → Medium', start: 'hard', stops: [{ lap: at(0.6), tyre: 'medium' }] },
    { id: 'sms', name: '2 stops: Soft → Medium → Soft', start: 'soft', stops: [{ lap: at(0.3), tyre: 'medium' }, { lap: at(0.66), tyre: 'soft' }] },
  ]
}

// how well prepared a car is from practice. Every team does a normal practice programme;
// running your own practice well can do better than that (it never makes things worse).
export const BASE_PREP = { pace: 0.002, wear: 0.97, qualiPace: 0.0008, qualiMistake: 0.65 }
export function prepFromPractice(data) {
  const d = data ?? { setup: 0, tyres: 0, quali: 0 }
  return {
    pace: Math.max(BASE_PREP.pace, (d.setup / 100) * 0.0045),
    wear: Math.min(BASE_PREP.wear, 1 - (d.tyres / 100) * 0.08),
    qualiPace: Math.max(BASE_PREP.qualiPace, (d.quali / 100) * 0.0018),
    qualiMistake: Math.min(BASE_PREP.qualiMistake, 1 - (d.quali / 100) * 0.75),
  }
}

// everyone in this race, with what they race with (playerPrep: { driverId: prep } from practice)
export function entrants(c, playerStrategies, playerPrep = {}) {
  const series = SERIES[c.series]
  const engineerBonus = (c.team.staff.engineer - 1) * 1
  const list = []
  for (const t of allTeams(c)) {
    t.drivers.forEach((id, k) => {
      const d = c.drivers[id]
      const isPlayer = t.id === 'player'
      list.push({
        id,
        teamId: t.id,
        team: t.name,
        color: t.color,
        color2: t.color2,
        isPlayer,
        driver: { name: d.name, short: d.short, flag: d.flag, pace: clamp(d.pace + (isPlayer ? engineerBonus : 0), 1, 110), racecraft: d.racecraft, consistency: d.consistency, traits: d.traits ?? [] },
        car: isPlayer ? playerCar(c) : { ...t.car },
        pitTime: isPlayer ? pitTimeOf(c) : t.pitTime,
        strategy: isPlayer ? { push: 'normal', ...playerStrategies[k] } : { push: 'normal', ...aiStrategy(series.laps) },
        prep: isPlayer ? playerPrep[id] ?? BASE_PREP : BASE_PREP,
        number: k,
      })
    })
  }
  return list
}

// after the race: points, prize money, sponsor money, costs, reputation, AI development, news
export function applyResults(c0, res) {
  const c = copy(c0)
  const u = unit(c.series)
  const isMine = (r) => r.teamId === 'player'
  let income = 0
  let bonus = 0
  for (const r of res) {
    const ds = c.standings.drivers[r.id] ?? (c.standings.drivers[r.id] = { points: 0, wins: 0, podiums: 0, best: 99 })
    const ts = c.standings.teams[r.teamId]
    ds.points += r.points
    ts.points += r.points
    if (!r.dnf) {
      ds.best = Math.min(ds.best, r.pos)
      ts.best = Math.min(ts.best, r.pos)
      if (r.pos === 1) {
        ds.wins++
        ts.wins++
      }
      if (r.pos <= 3) {
        ds.podiums++
        ts.podiums++
      }
    }
    if (isMine(r) && !r.dnf) income += Math.round(PRIZE[r.pos - 1] * u)
  }
  // sponsors: per race, plus their bonus target
  const mine = res.filter(isMine)
  const met = {
    points: mine.some((r) => r.points > 0),
    top6: mine.some((r) => !r.dnf && r.pos <= 6),
    podium: mine.some((r) => !r.dnf && r.pos <= 3),
    both: mine.length === 2 && mine.every((r) => r.points > 0),
    win: mine.some((r) => !r.dnf && r.pos === 1),
    finish: mine.every((r) => !r.dnf),
  }
  const sponsorLines = []
  for (const s of c.team.sponsors) {
    income += s.perRace
    if (met[s.goal]) {
      bonus += s.bonus
      sponsorLines.push(`${s.name} bonus: ${fmtMoney(s.bonus)}`)
    }
  }
  // costs: salaries (per race share), staff, running the car
  const races = c.calendar.length
  const salaries = c.team.drivers.reduce((a, id) => a + c.drivers[id].salary / races, 0)
  const staff = Object.values(c.team.staff).reduce((a, l) => a + l * STAFF_PAY * u, 0)
  const running = RUNNING_COST * u
  const costs = Math.round(salaries + staff + running)
  c.team.budget += income + bonus - costs

  // reputation: up with good results, down a little with bad ones
  const best = Math.min(...mine.map((r) => (r.dnf ? 30 : r.pos)))
  const repChange = best <= 1 ? 6 : best <= 3 ? 4 : best <= 6 ? 2 : best <= 10 ? 1 : -1
  c.team.reputation = clamp(c.team.reputation + repChange, 0, 100)

  // upgrades that were ordered arrive
  for (const up of c.team.upgrades.filter((u2) => u2.ready <= c.round + 1)) c.team.car[up.part] = clamp(+(c.team.car[up.part] + up.gain).toFixed(1), 0, 100)
  c.team.upgrades = c.team.upgrades.filter((u2) => u2.ready > c.round + 1)
  // the AI teams develop their cars too (better teams a bit faster)
  const dev = AI[c.series].dev
  for (const t of c.teams) {
    for (const p of ['power', 'aero', 'handling']) t.car[p] = clamp(+(t.car[p] + rand(0, dev) * Math.max(0.3, (100 - t.car[p]) / 50)).toFixed(1), 0, 100)
    t.car.reliability = clamp(+(t.car.reliability + rand(0, 0.5)).toFixed(1), 0, 99)
  }

  const track = nextTrack(c)
  c.calendar[c.round].done = true
  c.calendar[c.round].winner = res[0].id
  c.lastRace = { round: c.round, track: track?.name, res, income, bonus, costs, sponsorLines, repChange }
  const winner = c.drivers[res[0].id]
  addNews(c, `${track?.name}: ${winner.name} wins for ${teamById(c, res[0].teamId).name}.${mine.length ? ` Your best: ${best > 20 ? 'no finish' : `P${best}`}.` : ''}`)
  c.round += 1
  if (c.round >= c.calendar.length) endSeason(c)
  return c
}

export const teamTable = (c) =>
  allTeams(c)
    .map((t) => ({ team: t, ...c.standings.teams[t.id] }))
    .sort((a, b) => b.points - a.points || b.wins - a.wins || a.best - b.best)
export const driverTable = (c) =>
  Object.entries(c.standings.drivers)
    .filter(([id]) => c.drivers[id]?.teamId)
    .map(([id, s]) => ({ driver: c.drivers[id], ...s }))
    .sort((a, b) => b.points - a.points || b.wins - a.wins || a.best - b.best)

// ---- the end of a season ----
function endSeason(c) {
  const u = unit(c.series)
  const table = teamTable(c)
  const pos = table.findIndex((r) => r.team.id === 'player') + 1
  const prize = Math.round((TEAM_PRIZE[pos - 1] ?? 4) * u)
  c.team.budget += prize
  const top = c.tierIndex === c.tiers.length - 1
  const canPromote = !top && pos <= 3
  const champion = top && pos === 1
  c.history.push({ season: c.season, year: c.year, series: c.series, pos, points: table[pos - 1].points, wins: table[pos - 1].wins })
  c.seasonEnd = { pos, prize, canPromote, champion, broke: c.team.budget < -10 * u }
  c.phase = c.seasonEnd.broke ? 'gameover' : 'seasonEnd'
  addNews(c, `Season over: you finish P${pos} in the teams' championship (${fmtMoney(prize)} prize money).`)
}

// start the next season: promoted (move up a series) or not
export function nextSeason(c0, promote) {
  const c = copy(c0)
  const wasSeries = c.series
  if (promote && c.seasonEnd?.canPromote) {
    c.tierIndex += 1
    c.series = c.tiers[c.tierIndex]
    // a new, faster series: your car starts near the back (you'll build it up again)
    c.team.car = { power: 50, aero: 50, handling: 50, reliability: 86 }
    c.team.upgrades = []
    c.team.reputation = clamp(c.team.reputation - 10, 0, 100)
    c.team.budget += Math.round(20 * unit(c.series)) // promotion money from new backers
    // your drivers come with you (their pay is renegotiated for the bigger series)
    for (const id of c.team.drivers) c.drivers[id].salary = askingSalary(c.drivers[id], c.series)
    // the old series' teams and drivers stay behind
    for (const t of c.teams) for (const id of t.drivers) delete c.drivers[id]
    for (const id of c.market) delete c.drivers[id]
    c.teams = buildField(c, c.series)
    addNews(c, `Promoted to ${SERIES[c.series].name}!`)
  }
  c.season += 1
  c.year += 1
  c.round = 0
  // drivers age and develop (young ones improve towards their potential, older ones slow down)
  for (const d of Object.values(c.drivers)) {
    d.age += 1
    if (d.age <= 26) d.pace = Math.round(Math.min(d.potential, d.pace + rand(1, 5)))
    else if (d.age >= 33) d.pace = Math.round(d.pace - rand(0, 3))
    d.racecraft = Math.round(clamp(d.racecraft + rand(-1, 3), 1, 99))
    d.consistency = Math.round(clamp(d.consistency + rand(-1, 3), 1, 99))
    if (d.teamId) d.contract -= 1
  }
  // contracts that ran out: AI drivers re-sign, your drivers re-sign too (at their new asking price) -
  // you can always replace them from the driver market
  for (const id of c.team.drivers) {
    const d = c.drivers[id]
    if (d.contract <= 0) {
      d.salary = askingSalary(d, c.series)
      d.contract = 1
      addNews(c, `${d.name} signs a new 1-year deal (${fmtMoney(d.salary)} a season).`)
    }
  }
  for (const t of c.teams) for (const id of t.drivers) if (c.drivers[id].contract <= 0) c.drivers[id].contract = randInt(1, 3)
  if (wasSeries === c.series) {
    // the same series again: a fresh market, the old free agents leave
    for (const id of c.market) delete c.drivers[id]
  }
  c.market = freeAgents(c, c.series)
  c.team.sponsors = []
  c.offers = { title: sponsorOffers(c, 'title'), minor: sponsorOffers(c, 'minor') }
  c.calendar = newCalendar(c)
  c.seasonEnd = null
  c.lastRace = null
  resetStandings(c)
  c.phase = 'preseason'
  addNews(c, `Season ${c.season} (${c.year}) of ${SERIES[c.series].name}: pick your sponsors.`)
  return c
}

export const POINTS_TABLE = POINTS
