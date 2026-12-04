// The circuits (all fictional). Points are the shape (any scale); the track is smoothed and scaled to `length` metres.
//   overtaking: 0 (no chance, street circuit) .. 1 (long straights, easy)
//   wear: how hard the track is on tyres (1 = normal)
//   power: 0 (all about downforce/handling) .. 1 (all about engine power)
import { REAL_TRACKS } from './realTracks.js'
import { OFFICIAL_TRACKS, REPLACED_BY_OFFICIAL } from './officialTracks.js'
import { buildTrack } from './geometry.js'
import { speedProfile, shareAt } from './profile.js'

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
export const trackById = (id) => TRACKS.find((t) => t.id === id)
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

