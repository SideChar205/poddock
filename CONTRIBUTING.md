# Working on Paddock

Read this before changing anything. It's short.

## Every update follows these steps

1. **Bump the version** in `package.json` (`MAJOR.MINOR.PATCH`; below 1.0.0 the game is in beta).
   - A bug fix, a tweak or a docs change is a **PATCH** (0.11.1 → 0.11.2).
   - A new feature is a **MINOR** (0.11.2 → 0.12.0).
   - The version shows on the title screen.
2. **Add an entry at the top of [`CHANGELOG.md`](CHANGELOG.md)**: a short, plain list of what changed for the player.
3. **Write the version's page**: copy [`docs/versions/TEMPLATE.md`](docs/versions/TEMPLATE.md) to `docs/versions/<version>.md` and fill in every section:
   - **Why**: the problem or request it answers.
   - **What changed**: what a player will notice.
   - **Under the hood**: the files and modules touched.
   - **How to check it**: what to try in the game, and which tests to run.
   - **Known issues**: anything not finished, or "None known."
   - Then fix the navigation links at the bottom of the previous version's page, and add a row to the table in [`docs/README.md`](docs/README.md).
4. **Run the tests** and make sure they all pass:
   ```
   npm run build
   node tests/race-test.mjs
   node tests/spacing-test.mjs
   node tests/practice-test.mjs
   node tests/radio-test.mjs
   node tests/save-test.mjs
   node tests/mongo-test.mjs
   node tests/rnd-test.mjs
   node tests/weather-test.mjs
   node tests/drs-test.mjs
   node tests/career-test.mjs   (the slow one: several minutes)
   ```
   If you add a feature that can be tested without the 3D view, add a test for it in `tests/`.
5. **Commit and push** with the version in the message, for example `push "0.12.0: weather"` (or `git add . && git commit -m "..." && git push`).

## Good to know

- `src/game/` is the game itself with no React or 3D in it (race simulation, career, saving). Keep it that way, so it can be tested with plain `node`.
- The race simulation is seeded: the same seed gives the same race. Anything cosmetic (radio, camera, sound) must not use the race's random numbers.
- Never commit the `data/` folder (player saves) or secrets such as `MONGODB_URI`.
- Teams, drivers and sponsors are made up. Real circuit names are trademarks: check the licensing before selling the game.
