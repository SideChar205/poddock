// Textures drawn in code (no image files), so the game stays small and works offline.
import * as THREE from 'three'
import { SPONSOR_NAMES } from '../../game/names.js'

const canvas = (w, h) => {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return [c, c.getContext('2d')]
}
const toTexture = (c, { repeat = [1, 1], nearest = false } = {}) => {
  const t = new THREE.CanvasTexture(c)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.repeat.set(...repeat)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  if (nearest) t.magFilter = THREE.NearestFilter
  return t
}
const rgb = (c) => `rgb(${c[0]},${c[1]},${c[2]})`
const shade = (c, v) => [c[0] + v, c[1] + v, c[2] + v].map((x) => Math.max(0, Math.min(255, Math.round(x))))

// speckled noise in one colour
export function noiseTexture(base, spread, size = 256, repeat = 1) {
  const [c, g] = canvas(size, size)
  const img = g.createImageData(size, size)
  for (let i = 0; i < size * size; i++) {
    const v = (Math.random() - 0.5) * spread
    img.data[i * 4] = base[0] + v
    img.data[i * 4 + 1] = base[1] + v
    img.data[i * 4 + 2] = base[2] + v
    img.data[i * 4 + 3] = 255
  }
  g.putImageData(img, 0, 0)
  return toTexture(c, { repeat: [repeat, repeat] })
}

// grass with mown stripes
export function grassTexture(base, repeat) {
  const size = 256
  const [c, g] = canvas(size, size)
  const img = g.createImageData(size, size)
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const i = y * size + x
      const band = Math.floor(x / (size / 2)) % 2 ? 9 : -7
      const v = (Math.random() - 0.5) * 22 + band
      img.data[i * 4] = base[0] + v * 0.7
      img.data[i * 4 + 1] = base[1] + v
      img.data[i * 4 + 2] = base[2] + v * 0.5
      img.data[i * 4 + 3] = 255
    }
  g.putImageData(img, 0, 0)
  return toTexture(c, { repeat: [repeat, repeat] })
}

// asphalt: fine grain over larger patches (so it doesn't look like a flat grey), lighter towards the edges
export function asphaltTexture() {
  const W = 512
  const H = 1024
  const [c, g] = canvas(W, H)
  const img = g.createImageData(W, H)
  // smooth random patches (value noise), a few sizes
  const grid = (n) => Array.from({ length: (n + 1) * (n + 1) }, () => Math.random())
  const layers = [[6, 7], [18, 4], [48, 2.5]].map(([n, amp]) => ({ n, amp, g: grid(n) }))
  const sample = (L, u, v) => {
    const x = u * L.n
    const y = v * L.n
    const x0 = Math.floor(x)
    const y0 = Math.floor(y)
    const fx = x - x0
    const fy = y - y0
    const at = (i, j) => L.g[(j % L.n) * (L.n + 1) + (i % L.n)]
    const sx = fx * fx * (3 - 2 * fx)
    const sy = fy * fy * (3 - 2 * fy)
    return (at(x0, y0) * (1 - sx) + at(x0 + 1, y0) * sx) * (1 - sy) + (at(x0, y0 + 1) * (1 - sx) + at(x0 + 1, y0 + 1) * sx) * sy
  }
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = y * W + x
      const u = x / W
      const v = y / H
      let n = 0
      for (const L of layers) n += (sample(L, u, v) - 0.5) * L.amp
      const edge = Math.abs(u - 0.5) * 2
      const grain = (Math.random() - 0.5) * 26 + (Math.random() < 0.02 ? 30 : 0)
      const val = 60 + n + grain + edge * edge * 9
      img.data[i * 4] = val
      img.data[i * 4 + 1] = val + 1
      img.data[i * 4 + 2] = val + 4
      img.data[i * 4 + 3] = 255
    }
  g.putImageData(img, 0, 0)
  const t = toTexture(c)
  t.wrapS = THREE.ClampToEdgeWrapping
  return t
}

export function gravelTexture(base = [196, 178, 140]) {
  const [c, g] = canvas(128, 128)
  g.fillStyle = rgb(base)
  g.fillRect(0, 0, 128, 128)
  for (let i = 0; i < 1600; i++) {
    g.fillStyle = rgb(shade(base, (Math.random() - 0.5) * 70))
    g.fillRect(Math.random() * 128, Math.random() * 128, 1 + Math.random() * 2, 1 + Math.random() * 2)
  }
  return toTexture(c)
}

export function checkerTexture() {
  const [c, g] = canvas(64, 16)
  for (let x = 0; x < 16; x++)
    for (let y = 0; y < 4; y++) {
      g.fillStyle = (x + y) % 2 ? '#111' : '#fff'
      g.fillRect(x * 4, y * 4, 4, 4)
    }
  const t = toTexture(c, { nearest: true })
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping
  return t
}

// trackside advertising boards: a strip of made-up sponsors
const BOARD_COLORS = [
  ['#1d4ed8', '#fff'], ['#dc2626', '#fff'], ['#111827', '#fbbf24'], ['#f8fafc', '#111827'], ['#16a34a', '#fff'], ['#f59e0b', '#111827'], ['#7c3aed', '#fff'], ['#0891b2', '#fff'],
]
export function boardsTexture() {
  const W = 2048
  const [c, g] = canvas(W, 64)
  const names = [...SPONSOR_NAMES].sort(() => Math.random() - 0.5).slice(0, 8)
  const bw = W / names.length
  names.forEach((n, i) => {
    const [bg, fg] = BOARD_COLORS[i % BOARD_COLORS.length]
    g.fillStyle = bg
    g.fillRect(i * bw, 0, bw, 64)
    g.fillStyle = fg
    g.font = 'italic 800 30px "Titillium Web", "Segoe UI", sans-serif'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillText(n.toUpperCase(), i * bw + bw / 2, 34, bw - 20)
    g.fillStyle = 'rgba(0,0,0,.35)'
    g.fillRect(i * bw, 0, 3, 64)
  })
  return toTexture(c)
}

// a stack of tyres seen from the side (red and white bands)
export function tyreWallTexture() {
  const [c, g] = canvas(128, 64)
  g.fillStyle = '#15161a'
  g.fillRect(0, 0, 128, 64)
  for (let row = 0; row < 3; row++)
    for (let k = 0; k < 4; k++) {
      const x = k * 32 + 16
      const y = row * 21 + 11
      g.fillStyle = row === 1 ? '#e11d48' : '#f1f5f9'
      g.beginPath()
      g.ellipse(x, y, 15, 9, 0, 0, Math.PI * 2)
      g.fill()
      g.fillStyle = '#111'
      g.beginPath()
      g.ellipse(x, y, 7, 4, 0, 0, Math.PI * 2)
      g.fill()
    }
  return toTexture(c)
}

// a packed crowd: lots of little coloured dots (shirts, hats, flags)
export function crowdTexture() {
  const [c, g] = canvas(512, 64)
  g.fillStyle = '#1f2430'
  g.fillRect(0, 0, 512, 64)
  const cols = ['#ef4444', '#f8fafc', '#facc15', '#3b82f6', '#22c55e', '#f97316', '#a855f7', '#111827', '#fbcfe8', '#e5e7eb']
  for (let y = 4; y < 64; y += 8)
    for (let x = 2; x < 512; x += 5) {
      g.fillStyle = cols[Math.floor(Math.random() * cols.length)]
      g.fillRect(x + Math.random() * 2, y + Math.random() * 2, 3, 4)
      g.fillStyle = '#e8b896'
      g.fillRect(x + 0.5 + Math.random(), y - 2.5, 2, 2)
    }
  return toTexture(c)
}

// building fronts: rows of windows
export function windowsTexture(wall = '#cbd5e1', glass = '#1e293b') {
  const [c, g] = canvas(128, 128)
  g.fillStyle = wall
  g.fillRect(0, 0, 128, 128)
  for (let y = 6; y < 128; y += 16)
    for (let x = 6; x < 128; x += 14) {
      g.fillStyle = Math.random() < 0.15 ? '#fde68a' : glass
      g.fillRect(x, y, 8, 9)
    }
  return toTexture(c)
}

// a lake or the sea
export function waterTexture(base = [38, 99, 140]) {
  const [c, g] = canvas(256, 256)
  g.fillStyle = rgb(base)
  g.fillRect(0, 0, 256, 256)
  for (let i = 0; i < 500; i++) {
    g.strokeStyle = `rgba(255,255,255,${0.05 + Math.random() * 0.12})`
    g.lineWidth = 1
    const x = Math.random() * 256
    const y = Math.random() * 256
    g.beginPath()
    g.moveTo(x, y)
    g.lineTo(x + 6 + Math.random() * 10, y)
    g.stroke()
  }
  return toTexture(c)
}
