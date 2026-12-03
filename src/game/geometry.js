// Track geometry: a smooth closed curve through a circuit's control points (Catmull-Rom),
// sampled into many small steps so we can find any point "x metres around the lap".
export function buildTrack(points, targetLength, samples = 1200) {
  const n = points.length
  const cr = (p0, p1, p2, p3, t) => {
    const t2 = t * t
    const t3 = t2 * t
    return 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3)
  }
  const raw = []
  const per = Math.ceil(samples / n)
  for (let i = 0; i < n; i++) {
    const p0 = points[(i - 1 + n) % n]
    const p1 = points[i]
    const p2 = points[(i + 1) % n]
    const p3 = points[(i + 2) % n]
    for (let k = 0; k < per; k++) {
      const t = k / per
      raw.push([cr(p0[0], p1[0], p2[0], p3[0], t), cr(p0[1], p1[1], p2[1], p3[1], t)])
    }
  }
  // scale so the lap is the length we want (in metres), centred on 0,0
  let len = 0
  for (let i = 0; i < raw.length; i++) {
    const a = raw[i]
    const b = raw[(i + 1) % raw.length]
    len += Math.hypot(b[0] - a[0], b[1] - a[1])
  }
  const s = targetLength / len
  const cx = raw.reduce((a, p) => a + p[0], 0) / raw.length
  const cy = raw.reduce((a, p) => a + p[1], 0) / raw.length
  const pts = raw.map(([x, y]) => [(x - cx) * s, (y - cy) * s])
  const cum = [0]
  for (let i = 1; i <= pts.length; i++) {
    const a = pts[i - 1]
    const b = pts[i % pts.length]
    cum.push(cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]))
  }
  const length = cum[cum.length - 1]
  return { pts, cum, length }
}

// position, direction and sideways vector at a fraction (0..1) of the lap
export function pointAt(track, f) {
  const { pts, cum, length } = track
  const d = (((f % 1) + 1) % 1) * length
  let lo = 0
  let hi = cum.length - 1
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if (cum[mid] <= d) lo = mid
    else hi = mid
  }
  const a = pts[lo % pts.length]
  const b = pts[(lo + 1) % pts.length]
  const seg = cum[lo + 1] - cum[lo] || 1
  const t = (d - cum[lo]) / seg
  const dx = b[0] - a[0]
  const dy = b[1] - a[1]
  const l = Math.hypot(dx, dy) || 1
  return { x: a[0] + dx * t, y: a[1] + dy * t, dx: dx / l, dy: dy / l, nx: -dy / l, ny: dx / l }
}

// how sharp the track bends around a point (radians per metre), used for corner speeds and camera framing
export function curvatureAt(track, f, span = 25) {
  const a = pointAt(track, f - span / track.length)
  const b = pointAt(track, f + span / track.length)
  let da = Math.atan2(b.dy, b.dx) - Math.atan2(a.dy, a.dx)
  while (da > Math.PI) da -= 2 * Math.PI
  while (da < -Math.PI) da += 2 * Math.PI
  return da / (2 * span)
}
