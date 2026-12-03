# Paddock

A racing team management game. You run a team: start at the bottom in the Kart Cup and climb all the way to the World Grand Prix.

- React 19 + Vite, plain JavaScript
- Three.js for the live 3D races
- Saves in a small JSON database on the server (3 slots per player), with the browser as a fallback

Teams, drivers and sponsors are made up. The circuits are real layouts, from open map data: [bacinger/f1-circuits](https://github.com/bacinger/f1-circuits) (MIT licence). Real circuit names are trademarks of their owners; check the licensing before selling the game.

## Run it

```
npm install
npm run dev
```

Then open http://localhost:5179

Saves are written to the `data` folder next to the game (set `PADDOCK_DATA` to put it somewhere else). To back everything up, copy that folder.
The save server only runs with `npm run dev` and `npm run preview`; a plain static copy of the built game still works, but saves to the browser instead.

## Deploy on Vercel

Vercel has no writable disk, so saves go to MongoDB there.

1. Make a free cluster on [MongoDB Atlas](https://www.mongodb.com/atlas) (or add it from the Vercel Marketplace). Create a database user, and under Network Access allow `0.0.0.0/0` (Vercel's addresses change).
2. Import the repo in Vercel. In Project Settings, Environment Variables, add `MONGODB_URI` (the connection string). `MONGODB_DB` is optional (default `paddock`).
3. Deploy. The `api/` folder becomes the save API. You can see the saves in Atlas under Browse Collections (MongoDB Compass is optional).

Saves are keyed by player name only, with no password, so on a public URL anyone who types a name can open that player's saves.

## How it's built

| Folder | What's in it |
|---|---|
| `src/game/` | The game itself, no React: the race simulation (`race.js`) and car hitboxes (`hitbox.js`), the career (`career.js`), series, tracks, names, saving |
| `src/components/` | The live race: the 3D scene (`race3d.js`) and the race screen (`RaceView.jsx`) |
| `src/screens/` | Title, new career, team HQ and the race weekend |
| `server/` | The save database: `saveStore.js` (JSON files in `data/players/<player>/`), `mongoStore.js` (the same in MongoDB) and `vitePlugin.js` (puts the `/api` on the dev and preview servers) |
| `api/` | The Vercel function that serves the save API from MongoDB |
| `tests/` | Simulation tests: `node tests/race-test.mjs`, `node tests/career-test.mjs` `node tests/practice-test.mjs` `node tests/spacing-test.mjs` `node tests/radio-test.mjs` and `node tests/save-test.mjs` and `node tests/mongo-test.mjs` |

## Version

The version is in `package.json` and shows on the title screen. Every change bumps it (see `CHANGELOG.md`).
