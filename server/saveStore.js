// The game's save database: one plain JSON file per career slot, per player.
//
//   data/players/<player>/slot-1.json
//   data/players/<player>/slot-1.json.bak   (the save before the last one, in case a write goes wrong)
//
// A career is already one plain JSON object, so there's nothing to convert: it is written exactly as the game has it,
// and you can open, copy, back up or edit a save with any text editor. Writes are atomic (a temporary file, then a
// rename), so a crash half way through can never leave a broken save.
import fs from 'node:fs/promises'
import path from 'node:path'
import crypto from 'node:crypto'

export const SLOTS = [1, 2, 3]
export const MAX_BYTES = 8 * 1024 * 1024 // one career is well under 1 MB; this just stops silly uploads
const NAME = /^[A-Za-z0-9_-]{1,32}$/

export class StoreError extends Error {
  constructor(message, status = 400) {
    super(message)
    this.status = status
  }
}

export const validName = (n) => typeof n === 'string' && NAME.test(n)
export const validSlot = (s) => SLOTS.includes(Number(s))
export function checkName(player) {
  if (!validName(player)) throw new StoreError('Bad player name: use letters, numbers, - and _ (up to 32)')
  return player
}
export function checkSlot(slot) {
  if (!validSlot(slot)) throw new StoreError('Bad slot: use 1, 2 or 3')
  return Number(slot)
}
// is this a career for this slot, and a sane size? (shared by every kind of store)
export function checkCareer(slot, career) {
  if (!career || typeof career !== 'object' || Array.isArray(career) || !career.team || Number(career.slot) !== Number(slot)) {
    throw new StoreError('That is not a career for this slot')
  }
  if (Buffer.byteLength(JSON.stringify(career)) > MAX_BYTES) throw new StoreError('That save is too big', 413)
}

export function createStore(root) {
  const playersDir = path.join(root, 'players')
  // player names are checked against a strict pattern, so a name can never point outside the data folder
  const dirOf = (player) => {
    if (!validName(player)) throw new StoreError('Bad player name: use letters, numbers, - and _ (up to 32)')
    return path.join(playersDir, player)
  }
  const fileOf = (player, slot) => {
    if (!validSlot(slot)) throw new StoreError('Bad slot: use 1, 2 or 3')
    return path.join(dirOf(player), `slot-${Number(slot)}.json`)
  }
  // one write at a time per file
  const queues = new Map()
  const serial = (key, job) => {
    const run = (queues.get(key) ?? Promise.resolve()).catch(() => {}).then(job)
    queues.set(key, run)
    run.finally(() => queues.get(key) === run && queues.delete(key)).catch(() => {})
    return run
  }

  const readJson = async (file) => {
    try {
      return JSON.parse(await fs.readFile(file, 'utf8'))
    } catch (e) {
      if (e.code === 'ENOENT') return undefined // no such file
      return null // there, but not readable
    }
  }

  return {
    root,

    async players() {
      try {
        const list = await fs.readdir(playersDir, { withFileTypes: true })
        return list.filter((d) => d.isDirectory() && validName(d.name)).map((d) => d.name).sort((a, b) => a.localeCompare(b))
      } catch (e) {
        if (e.code === 'ENOENT') return []
        throw e
      }
    },

    // one slot: the career, or null if the slot is empty. A damaged file falls back to the previous save.
    async load(player, slot) {
      const file = fileOf(player, slot)
      const main = await readJson(file)
      if (main) return main
      const bak = await readJson(`${file}.bak`)
      return bak ?? null
    },

    async loadAll(player) {
      const out = {}
      for (const s of SLOTS) out[s] = await this.load(player, s)
      return out
    },

    async save(player, slot, career) {
      const file = fileOf(player, slot)
      checkCareer(slot, career)
      const text = JSON.stringify(career)
      return serial(file, async () => {
        await fs.mkdir(path.dirname(file), { recursive: true })
        const tmp = `${file}.${crypto.randomBytes(4).toString('hex')}.tmp`
        await fs.writeFile(tmp, text, 'utf8')
        // keep the save we're replacing (only if it was good)
        if (await readJson(file)) await fs.copyFile(file, `${file}.bak`).catch(() => {})
        await fs.rename(tmp, file)
      })
    },

    async remove(player, slot) {
      const file = fileOf(player, slot)
      return serial(file, async () => {
        for (const f of [file, `${file}.bak`]) await fs.rm(f, { force: true })
      })
    },
  }
}

// ---- the HTTP side: connect-style middleware (used by the Vite dev and preview servers) ----
//   GET    /api/health
//   GET    /api/players                    -> { players: [...] }
//   GET    /api/saves/<player>             -> { saves: { 1: career|null, 2: ..., 3: ... } }
//   PUT    /api/saves/<player>/<slot>      (body: the career as JSON)
//   DELETE /api/saves/<player>/<slot>
export function apiMiddleware(store) {
  const send = (res, status, body) => {
    res.statusCode = status
    if (body === undefined) return res.end()
    res.setHeader('Content-Type', 'application/json')
    res.setHeader('Cache-Control', 'no-store')
    res.end(JSON.stringify(body))
  }
  const readBody = (req) =>
    new Promise((resolve, reject) => {
      // Vercel reads the body before the function runs and hands it over as req.body
      if (req.body !== undefined) return resolve(typeof req.body === 'string' ? req.body : Buffer.isBuffer(req.body) ? req.body.toString('utf8') : JSON.stringify(req.body))
      const chunks = []
      let size = 0
      req.on('data', (c) => {
        size += c.length
        if (size > MAX_BYTES) {
          reject(new StoreError('That save is too big', 413))
          req.destroy()
        } else chunks.push(c)
      })
      req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')))
      req.on('error', reject)
    })

  return async (req, res, next) => {
    const url = new URL(req.url, 'http://localhost')
    if (!url.pathname.startsWith('/api/')) return next()
    const parts = url.pathname.split('/').slice(2).map((p) => decodeURIComponent(p)) // after /api/
    try {
      if (parts[0] === 'health' && req.method === 'GET') return send(res, 200, { ok: true })
      if (parts[0] === 'players' && req.method === 'GET') return send(res, 200, { players: await store.players() })
      if (parts[0] === 'saves') {
        const [, player, slot] = parts
        if (!slot && req.method === 'GET') return send(res, 200, { saves: await store.loadAll(player) })
        if (slot && req.method === 'GET') return send(res, 200, { career: await store.load(player, slot) })
        if (slot && req.method === 'PUT') {
          let career
          try {
            career = JSON.parse(await readBody(req))
          } catch (e) {
            if (e.status) throw e
            throw new StoreError('The save is not valid JSON')
          }
          await store.save(player, slot, career)
          return send(res, 204)
        }
        if (slot && req.method === 'DELETE') {
          await store.remove(player, slot)
          return send(res, 204)
        }
      }
      return send(res, 404, { error: 'Not found' })
    } catch (e) {
      return send(res, e.status ?? 500, { error: e.status ? e.message : 'The server could not read or write the save' })
    }
  }
}
