// Where a car is on a circuit, in words: "Turn 3", "Turn 3 → Turn 4" (on the straight between them), "Start / finish", and the sector.
// Only circuits with numbered turns (the official ones). `d` is the car's place on the lap as a share of the distance (0..1).
const NEAR = 0.012 // about 70 m either side of a turn's apex counts as "in the turn"
const gap = (a, b) => {
  const x = Math.abs(a - b) % 1
  return Math.min(x, 1 - x)
}
export function whereIs(track, d) {
  const turns = track?.turns
  if (!turns?.length) return null
  const f = ((d % 1) + 1) % 1
  const [s1, s2] = track.sectorsAt ?? [1 / 3, 2 / 3]
  const sector = f < s1 ? 1 : f < s2 ? 2 : 3
  let near = turns[0]
  for (const t of turns) if (gap(t.at, f) < gap(near.at, f)) near = t
  if (gap(near.at, f) < NEAR) return { sector, label: `Turn ${near.n}`, turn: near.n }
  if (f < 0.012 || f > 0.988) return { sector, label: 'Start / finish', turn: null }
  // between two turns: the last one behind and the next one ahead
  const sorted = [...turns].sort((a, b) => a.at - b.at)
  const ahead = sorted.find((t) => t.at > f) ?? sorted[0]
  const behind = [...sorted].reverse().find((t) => t.at <= f) ?? sorted[sorted.length - 1]
  return { sector, label: `Turn ${behind.n} → Turn ${ahead.n}`, turn: null }
}
