// Car set-up for a circuit: the wing level (downforce) and the suspension (soft or stiff), both 0..100.
// Every circuit has a best set-up. The textbook guess (from what kind of track it is) gets close;
// the last few clicks are only found by running the car: in practice, or better, at a private test day.
// Used by the race (lap times) and the career (the strategy screen, test days). No React, no 3D.

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v))
const snap = (v) => Math.round(v / 5) * 5

// a small, fixed nudge per circuit (the part of the best set-up that isn't obvious from the track type)
function nudge(id, salt) {
  let h = 2166136261
  for (const ch of `${id}:${salt}`) h = Math.imul(h ^ ch.charCodeAt(0), 16777619)
  return (((h >>> 0) % 1000) / 1000) * 24 - 12 // -12 .. +12
}

// what the textbook says for this kind of circuit (where the engineers start)
export function baselineSetup(track) {
  if (!track) return { wing: 50, susp: 50 }
  const wing = (1 - track.power) * 100
  const susp = track.street ? 20 : 35 + track.power * 40 - ((track.wear ?? 1) - 1) * 30
  return { wing: clamp(snap(wing), 5, 95), susp: clamp(snap(susp), 5, 95) }
}

// the real best set-up for this circuit
export function idealSetup(track) {
  const b = baselineSetup(track)
  if (!track) return b
  return { wing: clamp(Math.round(b.wing + nudge(track.id, 'wing')), 5, 95), susp: clamp(Math.round(b.susp + nudge(track.id, 'susp')), 5, 95) }
}

// how good a set-up is here: 1 = perfect, 0 = hopeless
export function setupScore(setup, track) {
  if (!setup) return null
  const best = idealSetup(track)
  return clamp(1 - (Math.abs(setup.wing - best.wing) / 60) * 0.6 - (Math.abs(setup.susp - best.susp) / 60) * 0.4, 0, 1)
}

// share of the lap time gained (+) or lost (−) against a team that runs the textbook set-up.
// No set-up given (the AI teams) = 0.
export function setupPace(setup, track) {
  const s = setupScore(setup, track)
  return s === null ? 0 : (s - 0.85) * 0.012
}

// more wing = more grip = the tyres slide less (and the other way round)
export const setupWear = (setup) => (setup ? 1 - ((setup.wing - 50) / 50) * 0.06 : 1)
// less wing = more top speed = easier to pass on the straights
export const setupOvertake = (setup) => (setup ? 1 + ((50 - setup.wing) / 50) * 0.15 : 1)

// what the race engineer can tell you, from how much the team knows about this circuit (0..100)
//   below 20: nothing yet; 20-59: rough direction; 60-99: finer; 100: the exact numbers
export function setupFeedback(setup, track, knowledge = 0) {
  const best = idealSetup(track)
  const k = clamp(knowledge, 0, 100)
  const line = (key, more, less, ok) => {
    if (k < 20) return { key, text: 'No data yet: run the car to find out', level: 'none' }
    const off = setup[key] - best[key]
    if (k >= 100) return { key, text: Math.abs(off) <= 2 ? `${ok} (best: ${best[key]})` : `${off < 0 ? more : less}: best is ${best[key]}`, level: Math.abs(off) <= 2 ? 'good' : 'off', best: best[key] }
    const dead = k >= 60 ? 6 : 15
    if (Math.abs(off) <= dead) return { key, text: k >= 60 ? `${ok}, or very close` : `${ok}, roughly`, level: 'good' }
    return { key, text: `${off < 0 ? more : less}${Math.abs(off) > 25 ? ', a lot' : ''}`, level: 'off' }
  }
  return [line('wing', 'More wing', 'Less wing', 'Wing level is right'), line('susp', 'Stiffer', 'Softer', 'Suspension is right')]
}

export const WING_LABEL = (w) => (w < 25 ? 'Low downforce' : w < 45 ? 'Low-medium' : w < 60 ? 'Medium' : w < 80 ? 'Medium-high' : 'High downforce')
export const SUSP_LABEL = (s) => (s < 30 ? 'Soft' : s < 45 ? 'Soft-medium' : s < 60 ? 'Medium' : s < 75 ? 'Stiff-medium' : 'Stiff')
