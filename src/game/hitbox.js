// Car hitboxes. Each car is a rectangle laid along the track: 5.6 m long, 2.0 m wide, placed by how far along the track
// it is (metres) and how far across (metres from the middle). Cars are always pointing along the track, so the boxes
// are plain rectangles in those two numbers. The race holds a car back (or stops it steering over) before its box
// would overlap another car's, and the tests use the same boxes to check that no two cars ever sit inside each other.
import { distanceAt } from './profile.js'

export const CAR_LEN_M = 5.6
export const CAR_BODY_M = 2.0 // the car's width
export const HIT_MARGIN_M = 0.3 // a little room around the box
export const CAR_WIDTH_M = CAR_BODY_M + HIT_MARGIN_M // two lines closer than this are the same line

// where a car is, in metres along the track
export const alongOf = (geo, car) => distanceAt(geo, car.progress) * geo.length

// the box of a car: { d: metres along, off: metres across }
export const boxOf = (geo, car) => ({ d: alongOf(geo, car), off: car.off ?? 0 })

// signed distance from a to b along the track (positive: b is ahead), the short way round the lap
export function alongGap(geo, a, b) {
  let d = (b.d - a.d) % geo.length
  if (d > geo.length / 2) d -= geo.length
  if (d < -geo.length / 2) d += geo.length
  return d
}

// do two boxes overlap? (margin grows the boxes: 0 is the bare cars)
export function boxesOverlap(geo, a, b, margin = 0) {
  return Math.abs(alongGap(geo, a, b)) < CAR_LEN_M + margin && Math.abs(a.off - b.off) < CAR_BODY_M + margin
}

export const carsOverlap = (geo, carA, carB, margin = 0) => boxesOverlap(geo, boxOf(geo, carA), boxOf(geo, carB), margin)
