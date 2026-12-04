// Driver traits: what kind of racer someone is. Every driver has one or two, and they change how the driver races
// (and what an AI driver decides to do on track).
export const TRAITS = {
  aggressive: { name: 'Aggressive', icon: '🔥', what: 'Attacks more often and more boldly. More contact.' },
  overtaker: { name: 'Late braker', icon: '🎯', what: 'Makes overtakes stick much more often.' },
  defender: { name: 'The wall', icon: '🧱', what: 'Very hard to pass: always covers the line.' },
  tyres: { name: 'Tyre whisperer', icon: '🛞', what: 'Looks after the tyres: about 15% less wear.' },
  qualifier: { name: 'One-lap ace', icon: '⏱', what: 'Finds extra speed in qualifying.' },
  racer: { name: 'Race pace', icon: '🏁', what: 'Quicker over a race distance than over one lap.' },
  starter: { name: 'Rocket starts', icon: '🚀', what: 'Great getaways and gains places on the opening lap.' },
  cool: { name: 'Ice cool', icon: '🧊', what: 'Rarely makes mistakes, even under pressure.' },
  wild: { name: 'Error-prone', icon: '⚠', what: 'Fast but makes mistakes: more crashes and spins.' },
  street: { name: 'Street fighter', icon: '🏙', what: 'Quicker and safer between the walls of street circuits.' },
  saver: { name: 'Fuel saver', icon: '⛽', what: 'Runs light on fuel and recharges the battery faster.' },
  teamplayer: { name: 'Team player', icon: '🤝', what: 'Lets a quicker team-mate by without a fight (no team-mate crashes).' },
  magnet: { name: 'Sponsor magnet', icon: '💰', what: 'Sponsors love them: +10% sponsor money each race while they drive for you.' },
  learner: { name: 'Fast learner', icon: '📈', what: 'Gathers practice and test data faster, and improves quickly between seasons.' },
  veteran: { name: 'Veteran', icon: '🎖', what: 'Steady over a race, few qualifying mistakes, and slows down later in life.' },
  rookie: { name: 'Rookie nerves', icon: '😰', what: 'Nervous at the start and in qualifying. Often grows out of it after a season.' },
  wetace: { name: 'Wet-weather ace', icon: '🌧', what: 'Quicker and safer in the rain, in qualifying and the race.' },
  sympathy: { name: 'Mechanical sympathy', icon: '🔧', what: 'Easy on the car: engine and gearbox wear less, fewer breakdowns.' },
}
const WEIGHTS = [
  ['aggressive', 12], ['overtaker', 10], ['defender', 10], ['tyres', 11], ['qualifier', 10], ['racer', 10], ['starter', 9], ['cool', 9], ['wild', 7],
  ['street', 7], ['saver', 7], ['teamplayer', 6], ['magnet', 5], ['learner', 7], ['veteran', 7], ['rookie', 7], ['sympathy', 7], ['wetace', 7],
]
// traits that can't go together (both ways)
const CLASH_PAIRS = [['cool', 'wild'], ['qualifier', 'racer'], ['veteran', 'rookie'], ['veteran', 'learner'], ['cool', 'rookie'], ['wild', 'sympathy'], ['aggressive', 'teamplayer']]
const clashes = (a, b) => CLASH_PAIRS.some(([x, y]) => (x === a && y === b) || (x === b && y === a))
// traits that only fit some ages
const AGE_OK = { rookie: (age) => age <= 22, learner: (age) => age <= 25, veteran: (age) => age >= 29 }

// one or two traits, from a random number source (Math.random, or a seeded one for older saves).
// age (optional) keeps rookies young and veterans old.
export function rollTraits(rnd = Math.random, age = null) {
  const out = []
  const want = rnd() < 0.4 ? 2 : 1
  const pool = WEIGHTS.filter(([k]) => age === null || !AGE_OK[k] || AGE_OK[k](age))
  for (let tries = 0; tries < 20 && out.length < want; tries++) {
    const total = pool.reduce((a, [, w]) => a + w, 0)
    let r = rnd() * total
    let pick = pool[0][0]
    for (const [k, w] of pool) if ((r -= w) <= 0) {
      pick = k
      break
    }
    if (out.includes(pick) || out.some((t) => clashes(t, pick))) continue
    out.push(pick)
  }
  return out
}

// a repeatable random source from a driver id (to give drivers in older saves their traits)
export function seededFrom(id) {
  let h = 2166136261
  for (const ch of String(id)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619)
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507) ^ Math.imul(h ^ (h >>> 13), 3266489909)
    return ((h >>>= 0) % 100000) / 100000
  }
}

export const has = (driver, t) => !!driver?.traits?.includes(t)
export const canPair = (a, b) => a !== b && !clashes(a, b)
