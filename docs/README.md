# Paddock documentation

Every version of Paddock has its own page here: why it was made, what changed, which files it touched, how to check it, and any known issues. The short list of changes is in [CHANGELOG.md](../CHANGELOG.md).

## The rule for every update

1. Bump the version in `package.json` (MAJOR.MINOR.PATCH; below 1.0.0 the game is in beta). A fix is a PATCH, a new feature is a MINOR.
2. Add the version to the top of `CHANGELOG.md`.
3. Copy [versions/TEMPLATE.md](versions/TEMPLATE.md) to `versions/<version>.md`, fill it in, and add it to the list below.
4. Run the tests before pushing.

The full steps, with the test commands, are in [CONTRIBUTING.md](../CONTRIBUTING.md).

## Versions

| Version | Date | What it was about |
|---|---|---|
| [0.18.0](versions/0.18.0.md) | 2026-12-05 | Circuits from 3D models, on-track indicator, steering |
| [0.17.0](versions/0.17.0.md) | 2026-12-04 | Pit limit, cockpit camera, safety car |
| [0.16.0](versions/0.16.0.md) | 2026-12-04 | Suzuka and its bridge, race screen on small windows |
| [0.15.0](versions/0.15.0.md) | 2026-12-04 | Shanghai, official laps, Test lab split |
| [0.14.0](versions/0.14.0.md) | 2026-12-04 | Official tracks (Melbourne) and DRS |
| [0.13.0](versions/0.13.0.md) | 2026-12-04 | Weather, injuries and reserve drivers |
| [0.12.0](versions/0.12.0.md) | 2026-12-04 | R&D projects, worn parts, set-ups, test days, new traits |
| [0.11.2](versions/0.11.2.md) | 2026-12-04 | Contributing guide |
| [0.11.1](versions/0.11.1.md) | 2026-12-04 | Project introduction and version docs |
| [0.11.0](versions/0.11.0.md) | 2026-12-04 | Car hitboxes |
| [0.10.0](versions/0.10.0.md) | 2026-12-04 | Hosting on Vercel with MongoDB |
| [0.9.0](versions/0.9.0.md) | 2026-12-04 | Saves on the game server |
| [0.8.0](versions/0.8.0.md) | 2026-12-03 | Team radio |
| [0.7.0](versions/0.7.0.md) | 2026-12-03 | Driver traits, Test lab |
| [0.6.0](versions/0.6.0.md) | 2026-12-03 | Racing for position, pit lanes |
| [0.5.1](versions/0.5.1.md) | 2026-12-03 | Finished cars can't be hit |
| [0.5.0](versions/0.5.0.md) | 2026-12-03 | Team orders |
| [0.4.3](versions/0.4.3.md) | 2026-12-02 | No cars inside each other |
| [0.4.2](versions/0.4.2.md) | 2026-12-02 | Smooth tracks |
| [0.4.1](versions/0.4.1.md) | 2026-12-02 | Real grid, better circuits |
| [0.4.0](versions/0.4.0.md) | 2026-12-02 | Free practice |
| [0.3.1](versions/0.3.1.md) | 2026-12-02 | No more snapping |
| [0.3.0](versions/0.3.0.md) | 2026-12-02 | Pit stops, racing lines, engine sound |
| [0.2.1](versions/0.2.1.md) | 2026-12-02 | Smoother car model |
| [0.2.0](versions/0.2.0.md) | 2026-12-02 | Real circuits, real speed, a proper look |
| [0.1.0](versions/0.1.0.md) | 2026-12-02 | First playable |
