// Autosave: each career lives in one of three slots in the browser's storage.
const KEY = (slot) => `paddock.slot.${slot}`
export const SLOTS = [1, 2, 3]

export function loadSlot(slot) {
  try {
    const raw = localStorage.getItem(KEY(slot))
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}
export function saveSlot(career) {
  try {
    localStorage.setItem(KEY(career.slot), JSON.stringify({ ...career, saved: Date.now() }))
    return true
  } catch {
    return false
  }
}
export function deleteSlot(slot) {
  try {
    localStorage.removeItem(KEY(slot))
  } catch {
    /* storage unavailable */
  }
}
