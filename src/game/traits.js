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
}
const WEIGHTS = [['aggressive', 12], ['overtaker', 10], ['defender', 10], ['tyres', 11], ['qualifier', 10], ['racer', 10], ['starter', 9], ['cool', 9], ['wild', 7]]
const CLASH = { cool: 'wild', wild: 'cool', qualifier: 'racer', racer: 'qualifier' }

// one or two traits, from a random number source (Math.random, or a seeded one for older saves)
export function rollTraits(rnd = Math.random) {
  const out = []
  const want = rnd() < 0.4 ? 2 : 1
  for (let tries = 0; tries < 20 && out.length < want; tries++) {
    const total = WEIGHTS.reduce((a, [, w]) => a + w, 0)
    let r = rnd() * total
    let pick = WEIGHTS[0][0]
    for (const [k, w] of WEIGHTS) if ((r -= w) <= 0) {
      pick = k
      break
    }
    if (out.includes(pick) || out.some((t) => CLASH[t] === pick)) continue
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
