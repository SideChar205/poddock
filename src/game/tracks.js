// The circuits (all fictional). Points are the shape (any scale); the track is smoothed and scaled to `length` metres.
//   overtaking: 0 (no chance, street circuit) .. 1 (long straights, easy)
//   wear: how hard the track is on tyres (1 = normal)
//   power: 0 (all about downforce/handling) .. 1 (all about engine power)
import { REAL_TRACKS } from './realTracks.js'
import { OFFICIAL_TRACKS, REPLACED_BY_OFFICIAL } from './officialTracks.js'
import { buildTrack } from './geometry.js'
import { speedProfile, shareAt } from './profile.js'
import { SUZUKA_V2 } from './suzukaV2Data.js'
import { MELBOURNE_V2 } from './melbourneV2Data.js'

// the original made-up circuits (still here so older saves load)
export const CLASSIC_TRACKS = [
  {
    id: 'rivermouth', name: 'Rivermouth Park', country: 'Northland', length: 4300, overtaking: 0.75, wear: 1.0, power: 0.65,
    points: [[0, 0], [520, 0], [610, 30], [640, 110], [600, 190], [470, 220], [430, 290], [500, 360], [560, 440], [520, 520], [380, 540], [240, 500], [180, 420], [80, 380], [-20, 300], [-60, 180], [-50, 70]],
  },
  {
    id: 'monteluce', name: 'Monteluce Streets', country: 'Lucerra', length: 3300, overtaking: 0.2, wear: 0.8, power: 0.25,
    points: [[0, 0], [300, 0], [330, 30], [330, 160], [380, 200], [520, 200], [550, 240], [530, 380], [470, 420], [380, 400], [300, 450], [180, 450], [130, 400], [140, 300], [60, 260], [0, 200], [-30, 100]],
  },
  {
    id: 'silverlakes', name: 'Silver Lakes', country: 'Valemark', length: 5200, overtaking: 0.6, wear: 1.15, power: 0.55,
    points: [[0, 0], [600, -40], [760, 0], [840, 120], [800, 260], [660, 300], [560, 400], [600, 540], [500, 640], [320, 620], [260, 500], [140, 460], [20, 520], [-120, 460], [-160, 300], [-100, 140]],
  },
  {
    id: 'kesselring', name: 'Kesselring', country: 'Ostria', length: 4100, overtaking: 0.45, wear: 1.1, power: 0.4,
    points: [[0, 0], [400, 0], [470, 60], [440, 140], [340, 160], [300, 240], [380, 300], [500, 300], [560, 380], [480, 470], [300, 480], [200, 420], [100, 470], [-40, 430], [-60, 300], [40, 220], [-20, 120]],
  },
  {
    id: 'sablebay', name: 'Sable Bay', country: 'Coralia', length: 4700, overtaking: 0.7, wear: 1.25, power: 0.7,
    points: [[0, 0], [700, 0], [780, 60], [760, 160], [620, 200], [600, 300], [700, 380], [660, 480], [480, 500], [380, 420], [240, 460], [100, 420], [40, 300], [120, 200], [40, 120], [-40, 60]],
  },
  {
    id: 'northgate', name: 'Northgate', country: 'Albrecht', length: 3900, overtaking: 0.55, wear: 0.95, power: 0.5,
    points: [[0, 0], [380, 0], [460, 50], [470, 150], [400, 210], [420, 300], [500, 340], [480, 430], [360, 460], [260, 400], [160, 440], [60, 400], [40, 300], [100, 220], [20, 150], [-30, 70]],
  },
  {
    id: 'cascadia', name: 'Cascadia Hills', country: 'Westmoor', length: 4600, overtaking: 0.5, wear: 1.05, power: 0.45,
    points: [[0, 0], [300, -20], [420, 40], [430, 160], [540, 220], [620, 320], [560, 440], [420, 460], [360, 380], [260, 420], [220, 540], [80, 560], [-20, 460], [40, 340], [-40, 240], [-80, 120]],
  },
  {
    id: 'desertcrown', name: 'Desert Crown', country: 'Qadira', length: 5000, overtaking: 0.85, wear: 1.2, power: 0.8,
    points: [[0, 0], [750, 0], [820, 50], [800, 130], [700, 160], [620, 240], [640, 340], [560, 420], [420, 400], [380, 300], [260, 280], [200, 380], [80, 400], [0, 320], [40, 200], [-40, 120]],
  },
]
// themes for the classic circuits
const CLASSIC_THEMES = { rivermouth: 'park', monteluce: 'city', silverlakes: 'lakes', kesselring: 'forest', sablebay: 'coast', northgate: 'autumn', cascadia: 'mountain', desertcrown: 'desert' }
for (const t of CLASSIC_TRACKS) t.theme = CLASSIC_THEMES[t.id] ?? 'park'

// every circuit the game knows; seasons are built from the real ones, in calendar order
// (the OFFICIAL circuits, see officialTracks.js, come first in the calendar's place; the open-data circuit they replace stays
// in the list so older saves load)
export const TRACKS = [...OFFICIAL_TRACKS, ...REAL_TRACKS, ...CLASSIC_TRACKS]
// street circuits: walls close by, bumpy, and a soft car works best (the Street fighter trait shines here)
const STREET = new Set(['mc-1929', 'az-2016', 'sg-2008', 'sa-2021', 'us-2023', 'monteluce'])
for (const t of TRACKS) t.street = STREET.has(t.id)
// the calendar: the real circuits in order, an official circuit taking the place of the open-data one it replaces
// (an official circuit with nothing to replace is simply added to the end)
export const SEASON_TRACKS = [...REAL_TRACKS.map((t) => OFFICIAL_TRACKS.find((o) => o.replaces === t.id) ?? t), ...OFFICIAL_TRACKS.filter((o) => !o.replaces)]
export { REPLACED_BY_OFFICIAL }
// TEST (local): Suzuka version 2 is the 3D model's own circuit (public/models/suzuka.glb): the racing line, the road's height and all the scenery
// come from the model, nothing of the original Suzuka's road is used (the turn numbers, sectors and DRS zones are kept as shares of the lap).
// It is not on any calendar; it opens from the Explorer and the Garage. The original Suzuka is untouched.
// `v2` is where the model file sits (see suzukaV2Data.js, which was traced from the model's road).
export const SUZUKA_V2_ID = 'jp-1987-v2'
let suzukaV2Cache = null
// the road's height at equal steps of distance along the lap (the traced points are not exactly evenly spaced)
function heightsByDistance(d) {
  const n = d.pts.length
  const cum = [0]
  for (let i = 1; i <= n; i++) cum.push(cum[i - 1] + Math.hypot(d.pts[i % n][0] - d.pts[i - 1][0], d.pts[i % n][1] - d.pts[i - 1][1]))
  const out = []
  let j = 0
  for (let k = 0; k < n; k++) {
    const x = (k / n) * cum[n]
    while (cum[j + 1] < x) j++
    const t = (x - cum[j]) / (cum[j + 1] - cum[j] || 1)
    out.push(d.heights[j % n] + (d.heights[(j + 1) % n] - d.heights[j % n]) * t)
  }
  return out
}
// a circuit made from a 3D model's own road (the traced points d, the model file and where it sits): see suzukaV2 and melbourneV2
function modelCircuit(baseId, d, cfg) {
  const base = TRACKS.find((t) => t.id === baseId) ?? SEASON_TRACKS.find((t) => t.id === baseId)
  if (!base) return undefined
  // the game smooths the traced points (real: true) and then stretches the lap to `length` about its centre: take the stretch out (length =
  // what the smoothed curve measures) so the lap keeps its true size, and find the centre to move the model by
  const sm = smoothLayout(d.pts)
  const per = Math.ceil(3000 / sm.length)
  const probe = buildTrack(sm, 1000, 3000)
  const k = Math.hypot(probe.pts[per][0] - probe.pts[0][0], probe.pts[per][1] - probe.pts[0][1]) / Math.hypot(sm[1][0] - sm[0][0], sm[1][1] - sm[0][1])
  const rawLength = 1000 / k
  const centre = [sm[0][0] - probe.pts[0][0] / k, sm[0][1] - probe.pts[0][1] / k]
  return {
    ...base, id: cfg.id, name: cfg.name, real: true, points: d.pts, length: rawLength,
    bridge: { table: heightsByDistance(d).map((h) => h + (cfg.heightAdd ?? 0)) }, // (the model is moved by cfg.y: the road's heights move with it) roadHalf: d.half, pitSide: cfg.pitSide ?? 1, // half the model's asphalt width (m); the road's height all round the lap
    v2: { road: cfg.road, url: cfg.url, rotY: cfg.rotY, scale: cfg.scale, x: cfg.x - centre[0], y: cfg.y, z: cfg.z - centre[1] },
  }
}
export function suzukaV2() {
  return (suzukaV2Cache ??= modelCircuit('jp-1987', SUZUKA_V2, {
    id: SUZUKA_V2_ID, name: 'Suzuka (version 2: 3D model)', pitSide: 1, road: ['Object_74', 'Object_69', 'Object_67', 'Object_15', 'Object_119', 'Object_121'],
    url: '/models/suzuka.glb', rotY: 0.68366, scale: 1.0111, x: -23.6, y: -10.65, z: 69.5,
  }))
}
// TEST (local): Albert Park version 2, the same for public/models/melbourne.glb ("Melbourne" by Dave Love on Sketchfab, CC-BY 4.0: CREDIT NEEDED
// before this ships). The model is used as it is in the file (no rotation or scale); the road is flat, about 124 m below the model's own zero.
export const MELBOURNE_V2_ID = 'au-1996-v2'
let melbourneV2Cache = null
export function melbourneV2() {
  return (melbourneV2Cache ??= modelCircuit('au-1996', MELBOURNE_V2, {
    id: MELBOURNE_V2_ID, name: 'Albert Park (version 2: 3D model)', pitSide: 1, road: ['Object_87', 'Object_38', 'Object_36'],
    url: '/models/melbourne.glb', rotY: 0, scale: 1, x: 0, y: 124.6, z: 0, heightAdd: 124.6,
  }))
}
export const trackById = (id) => TRACKS.find((t) => t.id === id) ?? (id === SUZUKA_V2_ID ? suzukaV2() : id === MELBOURNE_V2_ID ? melbourneV2() : undefined)
// the laps of a race here: an official circuit runs its official race distance, any other the laps of the series
export const raceLaps = (series, track) => (track?.official && track.facts?.laps) || series.laps

// the shape of a circuit, ready for the race (geometry plus where cars brake and accelerate); built once per circuit
const built = new Map()

// GPS-style map data is a bit wobbly and its points are unevenly spaced (which makes kinks and wiggles).
// Re-space the points evenly every few metres, then smooth them, so the road flows like the real one.
function smoothLayout(points) {
  const pts = points.map((p) => [p[0], p[1]])
  const n = pts.length
  const seg = []
  let per = 0
  for (let i = 0; i < n; i++) {
    const a = pts[i]
    const b = pts[(i + 1) % n]
    const d = Math.hypot(b[0] - a[0], b[1] - a[1])
    seg.push(d)
    per += d
  }
  const step = 6 // metres
  const m = Math.max(24, Math.round(per / step))
  const even = []
  let i = 0
  let into = 0
  for (let k = 0; k < m; k++) {
    const want = (k / m) * per
    while (into + seg[i] < want && i < n - 1) {
      into += seg[i]
      i++
    }
    const t = seg[i] ? (want - into) / seg[i] : 0
    const a = pts[i]
    const b = pts[(i + 1) % n]
    even.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t])
  }
  // a gentle blur along the lap (about 15 m either way): removes the wobble, keeps the corners
  let cur = even
  for (let pass = 0; pass < 3; pass++) {
    const next = []
    for (let k = 0; k < m; k++) {
      let sx = 0
      let sy = 0
      let w = 0
      for (let j = -2; j <= 2; j++) {
        const q = cur[(k + j + m) % m]
        const wt = 3 - Math.abs(j)
        sx += q[0] * wt
        sy += q[1] * wt
        w += wt
      }
      next.push([sx / w, sy / w])
    }
    cur = next
  }
  return cur
}

function officialInfo(track, geo) {
  const clock = (f) => shareAt(geo, f)
  const d = track.drs
  return {
    official: true,
    facts: track.facts,
    turns: track.turns,
    sectors: track.sectorsAt.map(clock),
    speedTrap: { at: track.speedTrap, clock: clock(track.speedTrap) },
    sectorsAt: track.sectorsAt,
    drs: d && {
      detections: d.detections.map((at) => ({ at, clock: clock(at) })),
      zones: d.zones.map((z) => ({ ...z, fromClock: clock(z.from), toClock: clock(z.to) })),
    },
  }
}

export function trackGeometry(track) {
  if (!built.has(track.id)) {
    const geo = buildTrack(track.real ? smoothLayout(track.points) : track.points, track.length, 3000)
    geo.profile = speedProfile(geo)
    // what the official circuits have on top of the lap (all as shares of the distance, and the share of the lap time
    // a car is at when it gets there)
    if (track.official) geo.info = officialInfo(track, geo)
    if (track.bridge) geo.bridge = track.bridge // a road that goes over another one (see elevation.js)
    built.set(track.id, geo)
  }
  return built.get(track.id)
}
// how fast a circuit is compared with an average one (Monza > 1, Monaco < 1)
export const PACE_REF = 58.5
export const trackPace = (track) => trackGeometry(track).profile.avg / PACE_REF

