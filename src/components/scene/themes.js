// How each kind of place looks: sky, ground, trees, what's in the distance, water, and whether walls line the track.
const GREEN = ['#3f7d34', '#4f8f3a', '#356f2c', '#5a9a40']
const PINE = ['#2b5a2e', '#25502a', '#326636']
const OLIVE = ['#6b7a3a', '#7d8a45', '#5d6b33']
const PALM = ['#3f8f3a', '#4ea043', '#2f7a33']
const AUTUMN = ['#d97706', '#b91c1c', '#ca8a04', '#ea580c', '#a16207']

const base = {
  sky: ['#4b8fdc', '#cfe3f4'],
  fog: [700, 3200],
  ground: [74, 128, 56],
  stripes: true,
  gravel: [200, 182, 144],
  sun: ['#fff4e0', 2.5],
  hemi: ['#dbeafe', '#3f6b2a', 0.95],
  trees: [],
  treeCount: 500,
  backdrop: 'hills',
  backdropColor: '#6e8f68',
  water: null,
  street: false,
  buildings: 0,
  night: false,
}

export const THEMES = {
  park: { ...base, trees: [['round', GREEN, 0.7], ['pine', PINE, 0.3]], water: 'lake' },
  forest: { ...base, sky: ['#6f9fcf', '#d5e2ea'], trees: [['pine', PINE, 0.85], ['round', GREEN, 0.15]], treeCount: 1100, backdrop: 'hills', backdropColor: '#3d5f3a', fog: [500, 2600] },
  hills: { ...base, ground: [112, 132, 64], gravel: [205, 180, 140], trees: [['round', OLIVE, 0.7], ['pine', PINE, 0.3]], treeCount: 420, backdropColor: '#9a9a6a' },
  mountain: { ...base, sky: ['#3f86d8', '#d6e8f7'], trees: [['pine', PINE, 1]], treeCount: 800, backdrop: 'mountains', backdropColor: '#5d6e60' },
  lakes: { ...base, trees: [['round', GREEN, 0.5], ['pine', PINE, 0.5]], water: 'lake', treeCount: 600 },
  autumn: { ...base, sky: ['#8aa7c4', '#dde4ea'], trees: [['round', AUTUMN, 0.8], ['pine', PINE, 0.2]], treeCount: 600 },
  prairie: { ...base, ground: [134, 140, 72], stripes: true, trees: [['round', OLIVE, 1]], treeCount: 140, backdrop: 'hills', backdropColor: '#a39a72', sky: ['#3d8be0', '#e0ecf6'] },
  tropical: { ...base, ground: [62, 132, 50], trees: [['palm', PALM, 0.5], ['round', GREEN, 0.5]], treeCount: 700, backdropColor: '#3f6e3a', sky: ['#4a92d8', '#e7f0e8'] },
  dunes: { ...base, ground: [150, 150, 96], gravel: [214, 196, 150], trees: [['round', OLIVE, 1]], treeCount: 120, backdrop: 'dunes', backdropColor: '#d6c08e', water: 'sea' },
  desert: {
    ...base,
    sky: ['#4e8fd6', '#f2dcb3'],
    ground: [205, 172, 122],
    stripes: false,
    gravel: [222, 196, 150],
    hemi: ['#fde7c4', '#a17c4c', 1.0],
    sun: ['#fff1d6', 2.7],
    trees: [['palm', PALM, 0.35], ['rock', ['#a4805a', '#8f6b48', '#b8946a'], 0.65]],
    treeCount: 260,
    backdrop: 'dunes',
    backdropColor: '#d9b98a',
  },
  'desert-marina': {
    ...base,
    sky: ['#4e8fd6', '#f2dcb3'],
    ground: [205, 172, 122],
    stripes: false,
    gravel: [222, 196, 150],
    hemi: ['#fde7c4', '#a17c4c', 1.0],
    trees: [['palm', PALM, 1]],
    treeCount: 260,
    backdrop: 'skyline',
    water: 'sea',
    buildings: 40,
  },
  coast: { ...base, ground: [96, 140, 60], trees: [['palm', PALM, 1]], treeCount: 300, water: 'sea', backdrop: 'hills' },
  'coast-city': { ...base, ground: [120, 140, 80], stripes: false, trees: [['palm', PALM, 1]], treeCount: 220, water: 'sea', street: true, buildings: 120, backdrop: 'skyline' },
  harbour: { ...base, ground: [110, 118, 96], stripes: false, trees: [['palm', PALM, 0.6], ['round', GREEN, 0.4]], treeCount: 150, water: 'sea', street: true, buildings: 260, backdrop: 'mountains', backdropColor: '#6d7f6a' },
  city: { ...base, ground: [104, 112, 98], stripes: false, trees: [['round', GREEN, 1]], treeCount: 160, street: true, buildings: 220, backdrop: 'skyline' },
  'night-city': {
    ...base,
    sky: ['#050816', '#1a2446'],
    fog: [400, 2600],
    ground: [40, 46, 52],
    stripes: false,
    sun: ['#dfe8ff', 1.4],
    hemi: ['#8ea2d6', '#1b2030', 1.1],
    trees: [['palm', PALM, 0.5], ['round', GREEN, 0.5]],
    treeCount: 120,
    street: true,
    buildings: 260,
    backdrop: 'skyline',
    night: true,
  },
}

export const themeOf = (track) => THEMES[track.theme] ?? THEMES.park
