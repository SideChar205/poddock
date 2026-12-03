// Saving. Each player has three career slots. They go to the game's save database (JSON files on the server, see
// server/saveStore.js), so they survive clearing the browser and follow the player to any device that opens the game.
// If there's no server (the game is on plain static hosting, or the server is down), saves go to this browser's
// localStorage instead, and the title screen says so.
export const SLOTS = [1, 2, 3]
const DEFAULT_PLAYER = 'player'

// ---- who is playing ----
const cleanName = (n) => String(n ?? '').trim().replace(/\s+/g, '-').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 32) || DEFAULT_PLAYER
let player = (() => {
  try {
    return cleanName(localStorage.getItem('paddock.player') || DEFAULT_PLAYER)
  } catch {
    return DEFAULT_PLAYER
  }
})()
export const getPlayer = () => player
export function setPlayer(name) {
  player = cleanName(name)
  try {
    localStorage.setItem('paddock.player', player)
  } catch {
    /* storage unavailable */
  }
  return player
}

// ---- where saves live ----
// 'server' | 'browser' | null (not checked yet)
let mode = null
const listeners = new Set()
let status = 'idle' // idle | saving | saved | error
const setStatus = (s) => {
  status = s
  listeners.forEach((fn) => fn({ mode, status }))
}
export const onSaveStatus = (fn) => {
  listeners.add(fn)
  return () => listeners.delete(fn)
}
export const saveInfo = () => ({ mode, status })

const api = async (path, opts = {}) => {
  const ctl = new AbortController()
  const timer = setTimeout(() => ctl.abort(), opts.timeout ?? 5000)
  try {
    const res = await fetch(`/api/${path}`, { ...opts, signal: ctl.signal })
    if (!res.ok) throw new Error(`${res.status}`)
    return res.status === 204 ? null : await res.json()
  } finally {
    clearTimeout(timer)
  }
}
const q = (s) => encodeURIComponent(s)

// is there a save server? (asked once, then remembered)
export async function detect() {
  if (mode) return mode
  try {
    const r = await api('health', { timeout: 2000 })
    mode = r?.ok ? 'server' : 'browser'
  } catch {
    mode = 'browser'
  }
  setStatus(status)
  return mode
}

// ---- the browser's own storage (the fallback) ----
const LS = (slot) => `paddock.${player}.slot.${slot}`
const lsLoad = (slot) => {
  try {
    const raw = localStorage.getItem(LS(slot))
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}
const lsSave = (slot, body) => {
  try {
    localStorage.setItem(LS(slot), body)
    return true
  } catch {
    return false
  }
}

// ---- load / save / delete ----
// every slot of the current player: { 1: career | null, 2: ..., 3: ... }
export async function loadAll() {
  await detect()
  while (flushing) await flushing // the save the player just made (e.g. on "Save & quit") has to land first
  if (mode === 'server') {
    try {
      return (await api(`saves/${q(player)}`)).saves
    } catch {
      /* the server went away: use this browser's copy */
      mode = 'browser'
      setStatus('error')
    }
  }
  return Object.fromEntries(SLOTS.map((s) => [s, lsLoad(s)]))
}

// the players who have saves on the server (for the title screen's name box)
export async function listPlayers() {
  await detect()
  if (mode !== 'server') return []
  try {
    return (await api('players')).players
  } catch {
    return []
  }
}

// Autosave calls saveSlot on every change. Writes go out one at a time, and only the newest version of a slot is
// sent if several pile up.
const pending = new Map() // slot -> { player, body }
let flushing = null
async function write(slot, { player: who, body }) {
  if (mode === 'server') {
    try {
      await api(`saves/${q(who)}/${slot}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body })
      return true
    } catch {
      /* the server isn't taking saves: keep a copy in this browser so nothing is lost */
      const kept = player === who && lsSave(slot, body)
      mode = 'browser'
      return kept
    }
  }
  return player === who ? lsSave(slot, body) : false
}
async function flush() {
  await detect()
  setStatus('saving')
  let ok = true
  while (pending.size) {
    const [slot, job] = pending.entries().next().value
    pending.delete(slot)
    ok = (await write(slot, job)) && ok
  }
  setStatus(ok ? 'saved' : 'error')
}
const kick = () => {
  if (flushing) return
  flushing = flush().finally(() => {
    flushing = null
    if (pending.size) kick()
  })
}
export function saveSlot(career) {
  pending.set(career.slot, { player, body: JSON.stringify({ ...career, saved: Date.now() }) })
  kick()
}

export async function deleteSlot(slot) {
  pending.delete(slot)
  await flushing // don't let a save in flight bring it back
  await detect()
  if (mode === 'server') {
    try {
      await api(`saves/${q(player)}/${slot}`, { method: 'DELETE' })
    } catch {
      mode = 'browser'
      setStatus('error')
    }
  }
  try {
    localStorage.removeItem(LS(slot))
  } catch {
    /* storage unavailable */
  }
}
