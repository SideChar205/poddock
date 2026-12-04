// Weather: the forecast for a race weekend, how the rain comes and goes, and what a wet track does to the tyres.
// The career makes a weekend's weather (always the same for the same weekend, so reloading doesn't change it);
// the race reads it lap by lap. No React, no 3D.
import { makeRng } from './rng.js'

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v))

// how often it rains at each circuit (share of race weekends with rain); anything not listed: 0.18
const CLIMATE = {
  'bh-2002': 0.03, 'sa-2021': 0.03, 'qa-2004': 0.03, 'ae-2009': 0.02, 'us-2023': 0.05, 'mx-1962': 0.12,
  'au-1953': 0.2, 'cn-2004': 0.3, 'us-2022': 0.22, 'it-1953': 0.3, 'mc-1929': 0.2, 'ca-1978': 0.3, 'es-1991': 0.15,
  'at-1969': 0.32, 'gb-1948': 0.4, 'hu-1986': 0.25, 'be-1925': 0.5, 'nl-1948': 0.35, 'it-1922': 0.2, 'az-2016': 0.08,
  'sg-2008': 0.3, 'us-2012': 0.15, 'br-1940': 0.45, 'my-1999': 0.5, 'pt-2008': 0.15, 'de-1927': 0.45,
}
export const rainChance = (trackId) => CLIMATE[trackId] ?? 0.18

// ---- tyres in the wet ----
// how much slower (share of the lap) each kind of tyre is on a track this wet (0 = dry, 1 = soaked).
// Slicks are best on a dry track, intermediates on a damp one, full wets in heavy rain.
export const WET_TYRES = ['inter', 'wet']
export const isWetTyre = (t) => WET_TYRES.includes(t)
export function wetPenalty(tyre, wet) {
  if (tyre === 'inter') return 0.05 + Math.max(0, wet - 0.55) * 0.18
  if (tyre === 'wet') return 0.1 + (1 - wet) * 0.03
  return wet * 0.2 // slicks
}
// the right kind of tyre for the track right now ('slick', 'inter' or 'wet')
export function idealKind(wet) {
  if (wet >= 0.85) return 'wet'
  if (wet >= 0.25) return 'inter'
  return 'slick'
}
export const tyreKind = (t) => (t === 'inter' || t === 'wet' ? t : 'slick')
// wet tyres on a drying track overheat and wear fast; slicks on a damp track barely wear
export const wetWear = (tyre, wet) => (isWetTyre(tyre) ? 1 + (1 - wet) * (tyre === 'wet' ? 4 : 2.5) : 1 - wet * 0.5)

// ---- the weekend's weather ----
// timeline: rain (0..1) at the start of every lap (the race reads between them).
// patterns for a rain race: wet from the start and drying, a shower in the middle, rain arriving late, wet all race
function raceTimeline(rnd, laps, wetRace) {
  const n = laps + 3
  const out = new Array(n).fill(0)
  if (!wetRace) {
    // a dry race: now and then a few spots that come to nothing
    if (rnd() < 0.15) {
      const at = Math.floor(rnd() * laps)
      for (let i = at; i < Math.min(n, at + 2); i++) out[i] = 0.08 + rnd() * 0.08
    }
    return { timeline: out, pattern: 'dry' }
  }
  const r = rnd()
  const heavy = 0.55 + rnd() * 0.45
  const pattern = r < 0.3 ? 'drying' : r < 0.6 ? 'shower' : r < 0.85 ? 'late' : 'wet'
  for (let i = 0; i < n; i++) {
    const x = i / laps
    let v = 0
    if (pattern === 'drying') v = heavy * clamp(1 - x / (0.35 + rnd() * 0.05), 0, 1)
    else if (pattern === 'shower') v = heavy * clamp(1 - Math.abs(x - 0.5) / 0.22, 0, 1)
    else if (pattern === 'late') v = heavy * clamp((x - 0.55) / 0.2, 0, 1)
    else v = heavy * (0.75 + 0.25 * Math.sin(i * 1.3))
    out[i] = +clamp(v, 0, 1).toFixed(2)
  }
  return { timeline: out, pattern }
}

// a weekend's weather. seedText makes it repeatable (career id + season + round).
// force: 'dry' | 'wet' | 'mixed' (the test lab) or null for the real climate
export function weekendWeather({ trackId, laps, seedText, force = null }) {
  let h = 2166136261
  for (const ch of String(seedText)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619)
  const rng = makeRng(h >>> 0)
  const rnd = () => rng.next()
  const chance = rainChance(trackId)
  const wetRace = force === 'dry' ? false : force === 'wet' || force === 'mixed' ? true : rnd() < chance
  let race = raceTimeline(rnd, laps, wetRace)
  if (force === 'wet') race = { timeline: race.timeline.map(() => 0.9), pattern: 'wet' }
  if (force === 'mixed') race = raceTimeline(() => 0.45, laps, true) // a mid-race shower
  // practice and qualifying: rain more likely around a rain race
  const wetDay = wetRace ? 0.55 : chance * 0.6
  const practiceRain = force === 'dry' ? 0 : force === 'wet' ? 0.8 : rnd() < wetDay ? 0.3 + rnd() * 0.6 : 0
  const qualiRain = force === 'dry' ? 0 : force === 'wet' ? 0.85 : rnd() < wetDay ? 0.3 + rnd() * 0.6 : 0
  // the forecast: right more often than not
  const truth = Math.max(...race.timeline) > 0.2
  const raceForecast = clamp(Math.round((truth ? 0.55 + rnd() * 0.4 : chance * (0.3 + rnd()) ) * 100), 0, 95)
  return {
    chance: Math.round(chance * 100),
    race: race.timeline,
    pattern: race.pattern,
    practice: +practiceRain.toFixed(2),
    quali: +qualiRain.toFixed(2),
    forecast: {
      practice: practiceRain > 0 ? clamp(Math.round(60 + rnd() * 35), 0, 95) : Math.round(chance * 40),
      quali: qualiRain > 0 ? clamp(Math.round(55 + rnd() * 40), 0, 95) : Math.round(chance * 40),
      race: raceForecast,
      // when the rain is most likely (only told when the forecasters expect it)
      when: truth ? whenText(race.pattern) : null,
    },
  }
}
const whenText = (p) => (p === 'drying' ? 'wet at the start, drying later' : p === 'shower' ? 'a shower around half distance' : p === 'late' ? 'rain arriving in the second half' : 'wet all race')

export const DRY_WEATHER = { chance: 0, race: [0], pattern: 'dry', practice: 0, quali: 0, forecast: { practice: 0, quali: 0, race: 0, when: null } }

// rain at a point in the race, from the timeline (x = leader laps, can be fractional)
export function rainAt(timeline, x) {
  if (!timeline?.length) return 0
  const i = clamp(Math.floor(x), 0, timeline.length - 1)
  const j = Math.min(timeline.length - 1, i + 1)
  const f = clamp(x - i, 0, 1)
  return timeline[i] + (timeline[j] - timeline[i]) * f
}

export const weatherWord = (rain) => (rain >= 0.7 ? 'Heavy rain' : rain >= 0.35 ? 'Rain' : rain >= 0.12 ? 'Light rain' : 'Dry')
export const wetWord = (wet) => (wet >= 0.85 ? 'Soaked' : wet >= 0.5 ? 'Wet' : wet >= 0.25 ? 'Damp' : wet >= 0.08 ? 'Drying' : 'Dry')
export const weatherIcon = (rain) => (rain >= 0.7 ? '⛈' : rain >= 0.35 ? '🌧' : rain >= 0.12 ? '🌦' : '☀')
