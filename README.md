# Paddock

**Paddock is a racing team management game.** You are the team principal. You start with a small team at the bottom of motorsport, in the Kart Cup, and try to climb all the way to the World Grand Prix, the top series, and win it.

You don't drive the car. You run the team:

- **Between races:** sign drivers (two race, one is the reserve, who steps in when someone is injured) and sponsors, run R&D projects on the car, replace worn engines and gearboxes, book private test days, hire staff, and decide when you're ready to move up a series.
- **On race weekends:** check the forecast, pick your two drivers, run free practice, choose tyre strategies, watch qualifying, and race live in 3D from the pit wall. Call pit stops, set push levels and give team orders (attack, defend, hold), with live telemetry and team radio.

Every driver has their own traits, the AI teams develop their cars through the season, and the races are simulated lap by lap on 26 real circuit layouts.

## The end goal

A full single-player career game, polished enough to **publish on PC (Steam and itch.io)** as a desktop app. In practice that means:

1. **A deep, believable career:** from karting to the top series, with seasons, contracts, money and a team that grows.
2. **Races that feel like the real thing:** speed, overtakes, strategy, pit stops, incidents, cameras and sound.
3. **A finished product:** a desktop build (Electron), saves that sync, settings, a tutorial, and enough polish to sell.

Multiplayer (friends running rival teams in one league) is planned for after the single-player game is done.

## Where it stands

**Beta (version below 1.0.0).** The whole career loop is playable, from a new team to world champion, with live 3D races. Each version's changes are documented in [`docs/`](docs/README.md).

**Next on the road map:** the desktop app, a tutorial, contract negotiations, elevation on the circuits, and more depth at team HQ.

## Built with

- React 19 + Vite, plain JavaScript
- Three.js for the live 3D races
- Saves in a small JSON database on the server (3 slots per player), with the browser as a fallback, or MongoDB when hosted on Vercel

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
| `src/game/` | The game itself, no React: the race simulation (`race.js`) and car hitboxes (`hitbox.js`), the career (`career.js`), weather (`weather.js`), car set-ups (`setup.js`), official circuits with DRS (`officialTracks.js`), the bridge height (`elevation.js`), driver traits (`traits.js`), series, tracks, names, saving |
| `src/components/` | The live race: the 3D scene (`race3d.js`) and the race screen (`RaceView.jsx`) |
| `src/screens/` | Title, new career, team HQ and the race weekend |
| `server/` | The save database: `saveStore.js` (JSON files in `data/players/<player>/`), `mongoStore.js` (the same in MongoDB) and `vitePlugin.js` (puts the `/api` on the dev and preview servers) |
| `api/` | The Vercel function that serves the save API from MongoDB |
| `tests/` | Simulation tests: `node tests/race-test.mjs`, `node tests/career-test.mjs` `node tests/practice-test.mjs` `node tests/spacing-test.mjs` `node tests/radio-test.mjs` `node tests/save-test.mjs` `node tests/mongo-test.mjs` `node tests/rnd-test.mjs` `node tests/weather-test.mjs` and `node tests/drs-test.mjs` |

## Versions and documentation

The version is in `package.json` and shows on the title screen. **Every update:**

1. bumps the version (a fix is a PATCH, a new feature is a MINOR),
2. adds an entry at the top of [`CHANGELOG.md`](CHANGELOG.md),
3. adds a page to [`docs/versions/`](docs/versions/) (copy [`TEMPLATE.md`](docs/versions/TEMPLATE.md)): why the change was made, what changed, the files it touched, how to check it, and known issues, and links it from [`docs/README.md`](docs/README.md),
4. passes the tests before it's pushed.

The full steps (with the test commands) are in [`CONTRIBUTING.md`](CONTRIBUTING.md). AI assistants: see [`AGENTS.md`](AGENTS.md).
