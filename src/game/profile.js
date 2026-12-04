// Where the cars are fast and slow around a lap: a speed for every metre of track,
// worked out from how tight each corner is, how hard the cars brake and how quickly they accelerate.
// The numbers are for a top-series car; slower series scale it down.

const V_MAX = 93 // m/s, about 335 km/h
const LAT_G = 33 // m/s² sideways grip (about 3.4 g, averaged through a corner)
const BRAKE = 42 // m/s² braking
const accelAt = (v) => 15 * (1 - (v / V_MAX) ** 1.6) + 1 // strong out of slow corners, fading near top speed

export function speedProfile(track) {
  const { pts, cum, length } = track
  const n = pts.length
  // curvature at every sample: the change of direction over about 30 m, smoothed
  const heading = []
  for (let i = 0; i < n; i++) {
    const a = pts[i]
    const b = pts[(i + 1) % n]
    heading.push(Math.atan2(b[1] - a[1], b[0] - a[0]))
  }
  const step = length / n
  const span = Math.max(1, Math.round(15 / step))
  const curv = new Float64Array(n)
  for (let i = 0; i < n; i++) {
    let d = heading[(i + span) % n] - heading[(i - span + n) % n]
    while (d > Math.PI) d -= 2 * Math.PI
    while (d < -Math.PI) d += 2 * Math.PI
    curv[i] = Math.abs(d) / (2 * span * step)
  }
  const smooth = new Float64Array(n)
  const w = Math.max(1, Math.round(10 / step))
  for (let i = 0; i < n; i++) {
    let s = 0
    for (let k = -w; k <= w; k++) s += curv[(i + k + n) % n]
    smooth[i] = s / (2 * w + 1)
  }
  // the fastest you can take each point, then limit by braking (backwards) and acceleration (forwards); twice round for the loop
  const v = new Float64Array(n)
  for (let i = 0; i < n; i++) v[i] = Math.min(V_MAX, Math.sqrt(LAT_G / Math.max(1e-5, smooth[i])))
  for (let pass = 0; pass < 2; pass++) {
    for (let i = n - 1; i >= 0; i--) {
      const next = v[(i + 1) % n]
      const ds = cum[i + 1] - cum[i]
      v[i] = Math.min(v[i], Math.sqrt(next * next + 2 * BRAKE * ds))
    }
    for (let i = 0; i < n; i++) {
      const prev = v[(i - 1 + n) % n]
      const ds = cum[i] - cum[i - 1 >= 0 ? i - 1 : 0] || step
      v[i] = Math.min(v[i], Math.sqrt(prev * prev + 2 * accelAt(prev) * ds))
    }
  }
  // time to every point (in seconds) and the share of the lap time (0..1)
  const time = new Float64Array(n + 1)
  for (let i = 0; i < n; i++) time[i + 1] = time[i] + (cum[i + 1] - cum[i]) / ((v[i] + v[(i + 1) % n]) / 2)
  const total = time[n]
  const share = Array.from(time, (t) => t / total)
  return { v: Array.from(v), share, total, avg: length / total, vmax: Math.max(...v), vmin: Math.min(...v) }
}

// from "share of the lap time" (how the race simulation counts a lap) to "share of the distance" (where to draw the car)
export function distanceAt(track, timeFrac) {
  const { share } = track.profile
  const { cum, length } = track
  const f = ((timeFrac % 1) + 1) % 1
  let lo = 0
  let hi = share.length - 1
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if (share[mid] <= f) lo = mid
    else hi = mid
  }
  const t = (f - share[lo]) / (share[hi] - share[lo] || 1)
  return (cum[lo] + (cum[hi] - cum[lo]) * t) / length
}

// the speed (m/s, top-series car) at a share of the distance
export function speedAt(track, distFrac) {
  const { v } = track.profile
  const i = Math.floor((((distFrac % 1) + 1) % 1) * v.length) % v.length
  const j = (i + 1) % v.length
  const t = (((distFrac % 1) + 1) % 1) * v.length - Math.floor((((distFrac % 1) + 1) % 1) * v.length)
  return v[i] * (1 - t) + v[j] * t
}

// the opposite of distanceAt: from a share of the distance to a share of the lap time (where the race clock is when
// a car is at that spot)
export function shareAt(track, distFrac) {
  const { share } = track.profile
  const { cum, length } = track
  const d = (((distFrac % 1) + 1) % 1) * length
  let lo = 0
  let hi = cum.length - 1
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if (cum[mid] <= d) lo = mid
    else hi = mid
  }
  const t = (d - cum[lo]) / (cum[hi] - cum[lo] || 1)
  return share[lo] + (share[hi] - share[lo]) * t
}
