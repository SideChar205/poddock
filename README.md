# Paddock

A racing team management game. You run a team: start at the bottom in the Kart Cup and climb all the way to the World Grand Prix.

- React 19 + Vite, plain JavaScript
- Three.js for the live 3D races
- Saves in the browser (3 slots)

Teams, drivers and sponsors are made up. The circuits are real layouts, from open map data: [bacinger/f1-circuits](https://github.com/bacinger/f1-circuits) (MIT licence). Real circuit names are trademarks of their owners; check the licensing before selling the game.

## Run it

```
npm install
npm run dev
```

Then open http://localhost:5179

## How it's built

| Folder | What's in it |
|---|---|
| `src/game/` | The game itself, no React: the race simulation (`race.js`), the career (`career.js`), series, tracks, names, saving |
| `src/components/` | The live race: the 3D scene (`race3d.js`) and the race screen (`RaceView.jsx`) |
| `src/screens/` | Title, new career, team HQ and the race weekend |
| `tests/` | Simulation tests: `node tests/race-test.mjs`, `node tests/career-test.mjs` `node tests/practice-test.mjs` and `node tests/spacing-test.mjs` |

## Version

The version is in `package.json` and shows on the title screen. Every change bumps it (see `CHANGELOG.md`).
