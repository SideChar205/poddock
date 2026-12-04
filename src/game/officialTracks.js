// OFFICIAL circuits: tracks set up from the data on the official Formula 1 website (formula1.com) instead of only
// the open map data in realTracks.js. An official circuit has what the real one has:
//   - the numbered turns,
//   - the three sectors,
//   - DRS: detection zones and activation zones,
//   - the speed trap,
//   - the facts (first Grand Prix, laps, race distance, lap record).
// One circuit at a time. Each official circuit replaces the open-data one of the same place in the calendar (its
// `replaces` id still works, so older saves load).
//
// The F1 website gives a map (a drawing, with no coordinates), not a survey. So the lap itself is still the
// open-map-data shape of the same circuit, scaled to the official length, and every feature below was placed on it by
// matching the order of the turns, the straights and the DRS zones on the official map. Distances are in metres
// around the lap on that layout (from the start/finish line, in the racing direction); they're turned into shares
// of the lap, so they stay right when the lap is scaled to the official length.
import { REAL_TRACKS } from './realTracks.js'
import { buildTrack } from './geometry.js'

const base = (id) => REAL_TRACKS.find((t) => t.id === id)

// ---------------------------------------------------------------------------------------------------------------
// AUSTRALIA: Melbourne Grand Prix Circuit (Albert Park). Source: formula1.com, the circuit page.
// ---------------------------------------------------------------------------------------------------------------
const MELBOURNE_LAYOUT_M = 5278
const m = (metres) => metres / MELBOURNE_LAYOUT_M
const melbourne = {
  ...base('au-1953'),
  id: 'au-1996',
  replaces: 'au-1953',
  official: true,
  name: 'Melbourne Grand Prix Circuit',
  length: 5303, // official: 5.303 km
  // the facts, as on the official page
  facts: { firstGP: 1996, laps: 58, raceKm: 307.574, record: { time: '1:24.125', driver: 'M Schumacher', year: 2004 } },
  // the 14 numbered turns, in order from the start/finish line (R = right, L = left; `at` = the apex)
  turns: [
    { n: 1, side: 'R', at: m(334) },
    { n: 2, side: 'L', at: m(468) },
    { n: 3, side: 'R', at: m(1069) },
    { n: 4, side: 'L', at: m(1206) },
    { n: 5, side: 'R', at: m(1423) },
    { n: 6, side: 'R', at: m(1854) },
    { n: 7, side: 'L', at: m(1937) },
    { n: 8, side: 'R', at: m(2158) },
    { n: 9, side: 'L', at: m(3289) },
    { n: 10, side: 'R', at: m(3423) },
    { n: 11, side: 'R', at: m(4097) },
    { n: 12, side: 'R', at: m(4355) },
    { n: 13, side: 'L', at: m(4615) },
    { n: 14, side: 'R', at: m(4758) },
  ],
  // where sector 2 and sector 3 start (sector 1 starts at the line): red, blue and yellow on the official map
  sectorsAt: [m(1800), m(3230)],
  // the speed trap on the main straight, just after the line
  speedTrap: m(160),
  // DRS. Two detection zones (a car within one second of the car ahead there may open its rear wing in the next
  // activation zones) and four activation zones. Each activation zone belongs to the detection zone before it on the lap:
  //   detection 1 (turns 6/7)   -> activation 2 (turn 8 to 9) and 3 (turn 10 to 11)
  //   detection 2 (turns 13/14) -> activation 4 (the main straight) and 1 (turn 2 to 3, next lap)
  drs: {
    detections: [m(1900), m(4560)],
    zones: [
      { n: 1, from: m(560), to: m(1000), det: 1 }, // turn 2 to turn 3
      { n: 2, from: m(2480), to: m(3200), det: 0 }, // the long curve, turn 8 to turn 9
      { n: 3, from: m(3500), to: m(4030), det: 0 }, // turn 10 to turn 11
      { n: 4, from: m(4850), to: m(280), det: 1 }, // the main straight: it runs across the line, so `to` is before `from`
    ],
  },
}

// ---------------------------------------------------------------------------------------------------------------
// CHINA: Shanghai International Circuit. Source: formula1.com, the circuit page.
// (the distances below are metres on the layout, which is already the official 5451 m long)
// ---------------------------------------------------------------------------------------------------------------
const SHANGHAI_LAYOUT_M = 5451
const sh = (metres) => metres / SHANGHAI_LAYOUT_M
const shanghai = {
  ...base('cn-2004'),
  id: 'cn-2004-f1',
  replaces: 'cn-2004',
  official: true,
  name: 'Shanghai International Circuit',
  length: 5451, // official: 5.451 km
  facts: { firstGP: 2004, laps: 56, raceKm: 305.066, record: { time: '1:32.238', driver: 'M Schumacher', year: 2004 } },
  // the 16 numbered turns: the long opening spiral (1 and 2), the left (3 and 4), the hairpin, the esses, the back
  // straight's hairpin and the last two turns onto the main straight
  turns: [
    { n: 1, side: 'R', at: sh(250) },
    { n: 2, side: 'R', at: sh(402) },
    { n: 3, side: 'L', at: sh(487) },
    { n: 4, side: 'L', at: sh(640) },
    { n: 5, side: 'R', at: sh(946) },
    { n: 6, side: 'R', at: sh(1190) },
    { n: 7, side: 'R', at: sh(1312) },
    { n: 8, side: 'L', at: sh(1573) },
    { n: 9, side: 'R', at: sh(1987) },
    { n: 10, side: 'L', at: sh(2157) },
    { n: 11, side: 'L', at: sh(2262) },
    { n: 12, side: 'L', at: sh(2745) },
    { n: 13, side: 'R', at: sh(2821) },
    { n: 14, side: 'R', at: sh(3100) },
    { n: 15, side: 'R', at: sh(4402) },
    { n: 16, side: 'L', at: sh(4769) },
  ],
  sectorsAt: [sh(1800), sh(3250)],
  speedTrap: sh(3900), // on the long back straight
  // DRS: detection 1 before turn 14 (zone 1: the back straight), detection 2 before turn 16 (zone 2: the main straight)
  drs: {
    detections: [sh(3150), sh(4700)],
    zones: [
      { n: 1, from: sh(3300), to: sh(4300), det: 0 }, // the back straight
      { n: 2, from: sh(4830), to: sh(60), det: 1 }, // the main straight: it runs across the line
    ],
  },
}

// ---------------------------------------------------------------------------------------------------------------
// JAPAN: Suzuka International Racing Course. Source: formula1.com, the circuit page.
// The open map data has no Suzuka, so the lap is traced from the official map (a figure of eight): the control points
// below are the map's pixels (x right, y down), turned into a smooth closed curve and scaled to 5807 m.
// THE CROSSOVER: the road through Degner (turns 9 and 10, sector 2) goes OVER the back straight (sector 3).
// The race doesn't care (a car only knows how far along the lap it is), the picture does: see elevation.js.
// ---------------------------------------------------------------------------------------------------------------
const SUZUKA_CTRL = [[600,200],[640,240],[690,290],[730,338],[752,372],[758,395],[752,422],[736,438],[716,436],[698,418],[684,394],[662,378],[640,368],[628,350],[620,330],[600,318],[576,308],[558,290],[556,268],[566,245],[560,222],[536,211],[506,210],[472,220],[448,238],[438,258],[424,275],[404,283],[384,276],[369,262],[364,235],[355,195],[351,168],[356,138],[346,131],[336,160],[318,181],[290,192],[255,194],[218,181],[192,152],[175,120],[154,93],[124,84],[100,92],[93,108],[104,128],[126,148],[165,175],[230,206],[272,224],[330,243],[372,254],[400,247],[418,236],[440,222],[462,198],[480,183],[492,179],[502,187],[512,187],[524,177],[545,172],[566,180],[586,192]]
const SUZUKA_SAMPLES = 1800
const SZ = buildTrack(SUZUKA_CTRL, 5807, SUZUKA_SAMPLES) // the dense curve, in metres
const SZ_PER = Math.ceil(SUZUKA_SAMPLES / SUZUKA_CTRL.length)
// control point i (and a few metres further) as a share of the lap
const sz = (i, extra = 0) => (SZ.cum[i * SZ_PER] + extra) / SZ.length
// which way the road turns at control point i (R = right, L = left; seen from above, y down)
const szSide = (i) => {
  const n = SZ.pts.length
  const h = (k) => { const a = SZ.pts[((k % n) + n) % n], b = SZ.pts[(((k + 1) % n) + n) % n]; return Math.atan2(b[1] - a[1], b[0] - a[0]) }
  let d = h(i * SZ_PER + 25) - h(i * SZ_PER - 25)
  while (d > Math.PI) d -= 2 * Math.PI
  while (d < -Math.PI) d += 2 * Math.PI
  return d > 0 ? 'R' : 'L'
}
// the 18 numbered turns: the control point at each one's apex
const SUZUKA_TURN_AT = [5, 7, 10, 13, 15, 17, 19, 26, 29, 32, 34, 38, 43, 46, 55, 60, 62, 64]
const suzuka = {
  id: 'jp-1987', name: 'Suzuka International Racing Course', country: 'Japan', flag: '🇯🇵',
  official: true, real: true, theme: 'park',
  length: 5807, // official: 5.807 km
  overtaking: 0.35, wear: 1.2, power: 0.5,
  points: SZ.pts,
  facts: { firstGP: 1987, laps: 53, raceKm: 307.471, record: { time: '1:30.983', driver: 'L Hamilton', year: 2019 } },
  turns: SUZUKA_TURN_AT.map((i, k) => ({ n: k + 1, side: szSide(i), at: sz(i) })),
  // sector 2 starts at Dunlop (turn 8), sector 3 as the road comes out of the second loop towards the crossover
  sectorsAt: [sz(25, 10), sz(49, 10)],
  speedTrap: sz(54, 14), // just after the crossover, where the DRS detection point is
  // one DRS detection point (at the crossover, before 130R) and one activation zone: the main straight
  drs: {
    detections: [sz(54)],
    zones: [{ n: 1, from: sz(0, 30), to: sz(4, 10), det: 0 }],
  },
  // the crossover: the Degner road (turns 9 and 10, at 2587 m) goes OVER the back straight (at 4984 m), as the official
  // map shows (found where the traced lap crosses itself)
  bridge: { at: 2587 / 5807, half: 70 / 5807, ramp: 150 / 5807, height: 6.2 },
}

export const OFFICIAL_TRACKS = [melbourne, shanghai, suzuka]
// old circuit id -> the official circuit that took its place
export const REPLACED_BY_OFFICIAL = Object.fromEntries(OFFICIAL_TRACKS.filter((t) => t.replaces).map((t) => [t.replaces, t.id]))
