// Height of the road. Only one thing rises off the ground: the bridge of a circuit that crosses itself (Suzuka's back
// straight goes over the road to the hairpin). The race itself is flat (a car only cares how far along the lap it is,
// so a crossing needs no special case); this is for the picture: the road, the barriers and the cars.
//   bridge: { at, half, ramp, height }   lap shares for at/half/ramp, metres for height
//   the road is at `height` over `half` either side of `at`, and rises/falls smoothly over `ramp` more
export function bridgeHeight(bridge, f) {
  if (!bridge) return 0
  let d = Math.abs(f - bridge.at)
  d = Math.min(d, 1 - d)
  if (d <= bridge.half) return bridge.height
  if (d >= bridge.half + bridge.ramp) return 0
  const t = 1 - (d - bridge.half) / bridge.ramp
  return bridge.height * t * t * (3 - 2 * t)
}
