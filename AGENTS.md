# Instructions for AI assistants working on this repo

Follow [CONTRIBUTING.md](CONTRIBUTING.md) for every change. In short, every update must:

1. bump the version in `package.json` (PATCH for a fix or docs, MINOR for a feature),
2. add an entry at the top of `CHANGELOG.md`,
3. add `docs/versions/<version>.md` from `docs/versions/TEMPLATE.md`, link it from `docs/README.md`, and update the previous page's "next" link,
4. pass `npm run build` and the tests in `tests/` before it's committed.

Before editing, pull the latest code and check `git log` and `git status`, so you build on the newest version and never overwrite someone else's changes.

The project's purpose and end goal are in [README.md](README.md).
