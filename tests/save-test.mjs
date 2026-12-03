// The save database: JSON files per player and slot, atomic writes, a backup, safe names, and the HTTP API on top.
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import http from 'node:http'
import * as C from '../src/game/career.js'
import { createStore, apiMiddleware, validName, MAX_BYTES } from '../server/saveStore.js'
let pass = 0, fail = 0
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL', m) } }
const throws = async (fn, status, m) => {
  try { await fn(); ok(false, m + ' (did not throw)') } catch (e) { ok(!status || e.status === status, m + ' (status ' + e.status + ')') }
}

const root = await fs.mkdtemp(path.join(os.tmpdir(), 'paddock-saves-'))
const store = createStore(root)
const career = (slot) => C.newCareer({ teamName: 'Test Racing', color: '#e11d48', color2: '#fde047', length: 'medium', slot })

// names
ok(['alice', 'Bob_2', 'a-b', 'x'.repeat(32)].every(validName), 'good names')
ok(['', '..', '../x', 'a/b', 'a\\b', 'a b', 'x'.repeat(33), 'é', '.hidden', null, 42].every((n) => !validName(n)), 'bad names')

// empty to start with
ok((await store.players()).length === 0, 'no players yet')
const empty = await store.loadAll('alice')
ok(empty[1] === null && empty[2] === null && empty[3] === null, 'empty slots load as null')

// a career goes in and comes out exactly as it was
const c1 = career(1)
await store.save('alice', 1, c1)
ok(JSON.stringify(await store.load('alice', 1)) === JSON.stringify(c1), 'a career round-trips unchanged')
ok(JSON.parse(await fs.readFile(path.join(root, 'players', 'alice', 'slot-1.json'), 'utf8')).team.name === 'Test Racing', 'it is a plain JSON file')
ok((await store.players()).join() === 'alice', 'the player is listed')

// players are kept apart, and slots too
await store.save('bob', 1, { ...career(1), team: { ...career(1).team, name: 'Bobs' } })
ok((await store.load('bob', 1)).team.name === 'Bobs' && (await store.load('alice', 1)).team.name === 'Test Racing', 'players do not mix')
ok((await store.load('alice', 2)) === null, 'other slots stay empty')

// overwriting keeps the one before as a backup, and a damaged save falls back to it
const c1b = { ...c1, round: 3 }
await store.save('alice', 1, c1b)
ok((await store.load('alice', 1)).round === 3, 'overwrite works')
const bakFile = path.join(root, 'players', 'alice', 'slot-1.json.bak')
ok(JSON.parse(await fs.readFile(bakFile, 'utf8')).round === c1.round, 'the previous save is kept as .bak')
await fs.writeFile(path.join(root, 'players', 'alice', 'slot-1.json'), '{ this is not json')
ok((await store.load('alice', 1)).round === c1.round, 'a damaged save falls back to the backup')

// no temporary files are left behind, even with a pile of writes at once
await Promise.all(Array.from({ length: 25 }, (_, i) => store.save('alice', 2, { ...career(2), round: i })))
const files = await fs.readdir(path.join(root, 'players', 'alice'))
ok(!files.some((f) => f.endsWith('.tmp')), 'no temp files left: ' + files.join(','))
ok((await store.load('alice', 2)).round === 24, 'the last of many quick writes wins')

// deleting removes the save and its backup
await store.remove('alice', 2)
ok((await store.load('alice', 2)) === null && !(await fs.readdir(path.join(root, 'players', 'alice'))).some((f) => f.startsWith('slot-2')), 'delete removes the slot')
await store.remove('alice', 2) // deleting nothing is fine
ok(true, 'deleting an empty slot is fine')

// rejected input
await throws(() => store.save('../evil', 1, career(1)), 400, 'path in a name')
await throws(() => store.save('a/b', 1, career(1)), 400, 'slash in a name')
await throws(() => store.load('alice', 7), 400, 'bad slot')
await throws(() => store.save('alice', 1, null), 400, 'no career')
await throws(() => store.save('alice', 1, { nope: true }), 400, 'not a career')
await throws(() => store.save('alice', 3, career(1)), 400, 'career for a different slot')
await throws(() => store.save('alice', 1, { ...career(1), junk: 'x'.repeat(MAX_BYTES) }), 413, 'too big')
ok(!(await fs.readdir(root)).includes('evil'), 'nothing was written outside the data folder')

// ---- the HTTP API ----
const mw = apiMiddleware(store)
const server = http.createServer((req, res) => mw(req, res, () => { res.statusCode = 404; res.end('next') }))
await new Promise((r) => server.listen(0, '127.0.0.1', r))
const base = `http://127.0.0.1:${server.address().port}`
const j = async (url, opts) => { const r = await fetch(base + url, opts); return { status: r.status, body: r.status === 204 ? null : await r.json().catch(() => null) } }
const put = (url, body) => j(url, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: typeof body === 'string' ? body : JSON.stringify(body) })

ok((await j('/api/health')).body.ok === true, 'health')
ok((await j('/api/players')).body.players.includes('alice'), 'players over HTTP')
const c3 = career(3)
ok((await put('/api/saves/carol/3', c3)).status === 204, 'PUT saves')
ok(JSON.stringify((await j('/api/saves/carol/3')).body.career) === JSON.stringify(c3), 'GET one slot')
const all = (await j('/api/saves/carol')).body.saves
ok(all['3'].team.name === 'Test Racing' && all['1'] === null, 'GET all slots')
ok((await put('/api/saves/carol/3', '{ nope')).status === 400, 'invalid JSON is a 400')
ok((await put('/api/saves/..%2Fevil/1', career(1))).status === 400, 'a sneaky name is a 400')
ok((await put('/api/saves/carol/9', career(1))).status === 400, 'a bad slot is a 400')
ok((await j('/api/saves/carol/3', { method: 'DELETE' })).status === 204 && (await j('/api/saves/carol/3')).body.career === null, 'DELETE')
ok((await j('/api/nothing')).status === 404, 'unknown route is a 404')
ok((await j('/not-the-api')).body === null && (await fetch(base + '/not-the-api').then((r) => r.text())) === 'next', 'other URLs pass through to the game')
await new Promise((r) => server.close(r))

await fs.rm(root, { recursive: true, force: true })
console.log(pass, 'passed', fail, 'failed')
if (fail) process.exit(1)
