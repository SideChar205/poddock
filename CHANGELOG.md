# Changelog

Paddock uses semantic versioning (MAJOR.MINOR.PATCH). Below 1.0.0 the game is in beta.

## 0.18.0

- **Test circuits from 3D models (local only).** *Suzuka (version 2)* and *Albert Park (version 2)* use a 3D model's own road, heights, kerbs and scenery (the model files are in `public/models/`, which is not in git, so they only work on a machine that has them). They are in the Explorer and the Garage circuit lists, not on any calendar, and pit stops are off on them. The original Suzuka and Melbourne are untouched. Credits for the model authors are needed before this ships (Suzuka: Dave Bored; Melbourne: Dave Love; both CC-BY 4.0).
- **Hills on model circuits.** The car's nose follows the road's slope, and the height table is snapped onto the model's real road surface at load (it was up to 0.4 m above it, so the car floated). Race speed is still flat: it does not depend on the slope.
- **Test page: you start the race.** `?testrace=` shows a "Start race" button that stays disabled ("Loading the 3D model…") until the circuit's model has loaded; the lights and the cars wait for it.
- **Test page: choose how many cars.** A "Cars" box on the start screen (or `&cars=N` in the address, 1 to 22) sets how many cars run; changing it reloads the page.
& (model circuits): the race screen shows "On track", "n tyres off" or "OFF TRACK", from the four tyres' positions against the model's own tarmac.
- **Steering, like a real F1 car.** The steering wheel turns about its centre (the column stub built into the model is removed), is mounted at −10° by default (−31° stood it exactly upright but looked crooked) and follows a damped spring with a lock of ±135°, a 10:1 ratio to the front wheels and 5 rad/s hands. Angles read − for left and + for right. The front tyres steer with Ackermann geometry (the inner wheel turns more). The race screen shows the wheel angle and the front-wheel angle.
- **Mirrors** show the road behind in the cockpit and onboard views. **Track map**: follows the car, drag to pan, scroll to zoom. **16× speed removed.** The browser's right-click menu is disabled.
- Tooling in `tools/` to trace a circuit from a model: `refineSuzukaV2.mjs`, `fitMelbourne.mjs`, `seedMelbourne.mjs`, `refineMelbourneV2.mjs`, `rasterMesh.mjs`, `listMeshes.mjs`.

## 0.17.0

- **Pit lane speed limit: 80 km/h, everywhere.** Cars drove the lane at up to about 90 km/h on long circuits, and the garage exit in practice was much faster. Now driving down the lane always takes at least the time 80 km/h allows (the stop itself is on top), the 3D view never drives it quicker, and the speedometer shows 80.
- **ON HOLD: the new car cockpit, the driver model and the Garage page.** Not part of the real game yet; we will continue this later. What exists, kept apart: a cockpit built into the car model (padded rim, thick halo arch with pillar, higher nose, modern steering wheel with display), a separate driver model (helmet, overalls, arms, gloves on the wheel, sitting reclined), and a **Garage** page (`/?garage=1`, hidden: no link in the game) showing the car parked with the engine off, a driver's-eyes camera with sliders, and a Driver ON/OFF switch. Only the Garage page builds this new cockpit (`makeCar({ newCockpit: true })`); in races, the menus and the showroom the cars keep their original cockpit and there is **no Driver or Cockpit camera** in a race. Known problems: the halo shape and the arm proportions are not right yet. Real fixes made on the way, kept for everyone: the car body is no longer drawn inside out (you could see through it), the side-mirror stalks now reach the car, and the rear wing's endplates no longer touch the rear tyres.
- **The safety car.** When the safety car is out, the Mercedes-AMG GT 63 PRO 4MATIC+ (silver, light bar flashing, "SAFETY CAR" on the doors and the boot lid) leads the field, and pulls away when the safety car is in.
- **Suzuka bridge fixes:** the piers were standing in the road underneath; now the deck is carried by a blue girder along each side, over the road, and piers only stand on the ramps, clear of the road. The underside of the deck is now visible from below.
- Test hooks: `?testrace=<id>&sc=1` starts with the safety car out, `&at=0.4` starts 40% round the lap.

## 0.16.0

- **Suzuka International Racing Course** is the third official circuit (5.807 km, 18 turns, 53 laps, lap record 1:30.983 by Hamilton, 2019), and the first one that is not a replacement: it joins the calendar as a new round. It has 1 DRS detection point (the crossover) and 1 DRS zone (the main straight), a speed trap and the three sectors.
- **The crossover.** Suzuka is a figure of eight, drawn from the official map. The road through Degner (turns 9 and 10, sector 2) goes OVER the back straight. On the 3D view it is a real bridge (ramps, concrete edge and piers) and the cars drive over it. The race itself doesn't change: a car only knows how far along the lap it is.
- **Race screen on small windows.** New **Panels** button hides or shows the timing tower, team radio and pit wall cards. On a small window the top bar, tower, radio and toasts start below the bar (no more overlap), the radio starts folded, the pit wall sits on the left clear of the speedometer and scrolls instead of covering the track; under 800 px wide the tower and radio are hidden.
- **Fix: a car that has just been passed no longer stops for a moment.** It used to freeze while the car that passed it moved back into its line just ahead; now it keeps the same distance behind and lets it pull away.
- Tests: Suzuka (data, a lap that crosses itself exactly once, the bridge, a whole race), 127 checks in the DRS test.

## 0.15.0

- **Shanghai International Circuit** is the second official circuit (5.451 km, 16 turns, 2 DRS detection points and 2 DRS zones: the back straight and the main straight, speed trap, lap record 1:32.238). It takes the calendar place of the old Shanghai; saves with it still to come move to it.
- **Official laps.** A race on an official circuit now runs the official number of laps whatever the series: Melbourne 58, Shanghai 56. Other circuits keep the laps of the series. The track card, race screen, weather forecast and AI strategies all use the right count.
- **Test lab:** the circuit list is split into **Official circuits** (with their lap counts) and **Other circuits**, so official ones are easy to pick out and test. The "Race laps" label shows the official count.
- Fix for long races: the starting fuel is capped, so a 58-lap race doesn't start with an impossible load.

## 0.14.0

- **Official tracks.** Circuits set up from the data on the official Formula 1 website, marked with a red **OFFICIAL** tag. The first is the **Melbourne Grand Prix Circuit** (5.303 km, 14 turns); it takes the place of the old Albert Park in the calendar, and saves with Albert Park still to come move to it.
  - The track card shows the turns, the DRS zones, the lap record and the real race.
  - On the Track map camera an official circuit is drawn like the official map: red, blue and yellow sectors, numbered turns, DRS zones, detection points and the speed trap.
  - **Speed trap:** every car is timed; the fastest shows at the top of the race screen.
- **DRS**, as in the real thing (on circuits with DRS data; Melbourne has 2 detection points and 4 activation zones).
  - A car within one second of the car ahead at a detection point may open its rear wing in the zones that follow. Quicker down the straight, and overtakes stick more often.
  - Not in the first two laps, not behind the safety car (or for two laps after it), not on a wet track.
  - Cars with DRS open turn green in the timing tower; your pit wall shows DRS ready and DRS open, and the team tells your driver on the radio.
- Fixed: a retired car or a car in the pits could keep a stale flag (for DRS).
- New automatic test: `tests/drs-test.mjs`. Details: [docs/versions/0.14.0.md](docs/versions/0.14.0.md).

## 0.13.0

- **Weather.** Every race weekend has a forecast (practice, qualifying, race), based on each circuit's real climate: Spa, Silverstone, Interlagos and Sepang are often wet, Bahrain and Abu Dhabi almost never.
  - Rain can start, get heavier and stop during a race. The track soaks quickly and dries slowly.
  - New **Intermediate** and **Wet** tyres. Slicks on a wet track are slow and slide off; wets on a drying track overheat. Running either wet tyre lifts the two-dry-tyres rule.
  - AI teams change tyres for the weather. For your cars the pit wall tells you on the radio, and you call the stop. Planned stops get the tyre the track needs.
  - Wet qualifying is slower and has more mistakes. On the grid you can still change your start tyres.
  - In 3D: falling rain, spray behind the cars, grey skies, fog, and a dark, shiny wet track. The race screen shows the weather and how wet the track is.
  - New trait: 🌧 **Wet-weather ace**.
- **Injuries.** A heavy crash or a big collision can injure a driver (about one in five crashes). They usually miss 1 or 2 races, sometimes 3 or 5. Injuries heal race by race and over the winter. AI drivers get injured too.
- **Reserve drivers.** Every team now has three drivers: two race, one is the reserve.
  - Choose your two racers on the Drivers tab, or on each race weekend. The reserve steps in when a race driver is injured.
  - A driver who sits a race out is paid 40% of their salary for it.
  - Any two drivers can drive at a test day. Old saves get a reserve for every team.
- Test lab: choose the weather (real climate, dry, a shower, wet).
- Fixed: a lap with the safety car out could count as a driver's best lap (and look quicker than a racing lap).
- New automatic test: `tests/weather-test.mjs`. Details: [docs/versions/0.13.0.md](docs/versions/0.13.0.md).

## 0.12.0

- **R&D projects** replace the one-click upgrade. Per part, pick a quick fix (1 race, safe), a development (2 races, better value) or a major redesign (3 races, the most performance, real risk). A project can disappoint or beat expectations; a better car designer improves the odds, and you can stop a project for half the money back.
- **Parts that wear out:** the engine (about 5 races) and gearbox (about 4) lose life every race and test day. Past their life the car loses power and breaks down more often. Fit new ones when you choose (they cost money); every season starts with fresh ones.
- **Car set-up per circuit:** wing level and suspension for each car on the strategy screen. Every circuit has a best set-up; the textbook one gets close, and your race engineer's advice gets sharper the more you know (set-up work in practice, test days). Change the set-up from the pit wall in practice (the car comes in for it). More wing is kinder to the tyres, less wing helps overtaking.
- **Compare chart:** every car part by part, sorted by how well it suits the next circuit, plus a line chart of your car against the field average and the best car through the season.
- **Test day at HQ:** book any circuit between two races (one per gap, costs money and a little engine life). Only your two cars, in 3D: compare set-ups, read lap and sector times, and run the R&D parts still being built (prototype parts), which halves their risk. What you learn carries into that circuit's race weekend this season.
- **Eight new driver traits:** Street fighter, Fuel saver, Team player, Sponsor magnet, Fast learner, Veteran, Rookie nerves (often fades after a season) and Mechanical sympathy. Traits now fit a driver's age, and clashing traits never go together.
- Street circuits (Monaco, Baku, Singapore, Jeddah, Las Vegas) are marked as such.
- Older saves keep working: pending upgrade orders become R&D projects that arrive exactly as promised.
- New automatic test: `tests/rnd-test.mjs`. Details: [docs/versions/0.12.0.md](docs/versions/0.12.0.md).

## 0.11.2

- New `CONTRIBUTING.md`: the steps for every update (version, changelog, docs page, tests), with the test commands. New `AGENTS.md`/`CLAUDE.md`: the same rule for AI assistants. Linked from the README. Details: [docs/versions/0.11.2.md](docs/versions/0.11.2.md).

## 0.11.1

- README: an introduction to the project (what Paddock is, the end goal, where it stands, the road map) and the rule for every update.
- New `docs/` folder: one page per version (why, what changed, files touched, how to check it, known issues), back-filled for every version since 0.1.0, plus a template for new ones. Details: [docs/versions/0.11.1.md](docs/versions/0.11.1.md).
- No gameplay changes.

## 0.11.0

- Car hitboxes: every car is now a 5.6 m by 2.0 m box on the track (new `src/game/hitbox.js`), and the race uses it to decide whether two cars can be in the same place.
- Fixed cars driving through each other (three cars piled on top of one another in an overtaking battle). The causes:
  - a car in an overtaking move could close to side-by-side distance before it had actually steered across;
  - a failed move ended while the two cars were still level, and both swung back into the same line;
  - a car could steer across into a car beside it, or finish a pass by jumping forward through it.
- Now a car is held back behind any car in its line, never steers into a car beside it, and only completes a pass once it is really in a different line. The 3D view draws the car where the race says it is.
- The spacing test now checks the real hitboxes for every pair of cars, including during moves and behind the safety car: no overlaps in 10 races (it was 108 overlapping moments in the same races before).

## 0.10.0

- The game can now be hosted on Vercel, with saves in MongoDB (Atlas): one document per player and slot.
  - New `api/[...path].js` serverless function with the same routes as before, so the game itself didn't change.
  - Set `MONGODB_URI` (and optionally `MONGODB_DB`, default `paddock`) to use it. Locally, setting `MONGODB_URI` also makes `npm run dev` use MongoDB; without it, saves stay as JSON files in `data/`.
- New automatic test for the MongoDB store (tests/mongo-test.mjs, uses a fake collection, no database needed).

## 0.9.0

- Saves now go to a database on the game server: plain JSON files, one per player and slot (`data/players/<player>/slot-1.json`).
  - They survive clearing the browser, and follow the player to any device that opens the game.
  - Each write is atomic, and the save before the last one is kept as `slot-N.json.bak`. A damaged save loads from its backup.
  - You can open, copy, back up or edit a save with any text editor. The `data` folder is not part of the git repository.
- Players: a name box on the title screen (every name has its own three slots). Type a new name and press "Switch player".
- The title screen shows where saves go (the game server, or this browser only), and warns if the last save failed.
- No server (for example the game on plain static hosting, or the server is down)? Saves go to the browser's storage instead, so nothing is lost.
- Saves from before this version (in the browser's storage, under the old key) are not moved across: new careers start fresh.
- A new automatic test checks the save database (tests/save-test.mjs).

## 0.8.0

- 📻 Team radio: hear how your drivers and the pit wall talk to each other.
  - A radio panel on the right of the race screen shows the latest messages, with a green light while someone is on air (▾ folds it away; click a message to follow that driver with the camera).
  - The pit wall calls the box, safety cars, the last lap and the gap to the car ahead. Your drivers report tyres going off, a flat battery, damage, overtakes (made and suffered), crashes and breakdowns, and talk when they finish.
  - Everything you tell them on the pit wall gets an answer: push, save, attack, defend, hold, box and practice programmes.
  - Drivers have a voice from their traits: ice cool drivers stay calm, aggressive and error-prone ones get fiery (and grumble at a "hold position" order), everyone else is plain and to the point.
  - After the race, the full radio log is shown with the results.
  - The radio never changes how a race plays out: the same seed gives the same race with or without it.
- A new automatic test checks the radio (tests/radio-test.mjs).

## 0.7.0

- Driver traits: every driver has one or two, shown on the driver cards, in the driver market, on the strategy screen and on the pit wall (hover for details):
  - 🔥 **Aggressive**: attacks more often and more boldly, with more contact.
  - 🎯 **Late braker**: overtakes stick much more often.
  - 🧱 **The wall**: very hard to pass, and always covers the line.
  - 🛞 **Tyre whisperer**: about 15% less tyre wear and cooler tyres.
  - ⏱ **One-lap ace**: extra speed in qualifying.
  - 🏁 **Race pace**: quicker over a race distance.
  - 🚀 **Rocket starts**: great getaways, and fights from the first corners.
  - 🧊 **Ice cool**: rarely makes mistakes.
  - ⚠ **Error-prone**: fast, but more crashes.
- Drivers in older saves get traits too (always the same ones for the same driver).
- AI drivers make their own calls every couple of seconds, in their own style:
  - They attack when they're close and have battery (aggressive drivers and late brakers more often), and defend under pressure (especially "the wall", and in the last laps).
  - They save tyres that are going off and push in the last laps.
- Pit stops cost less time: the time lost in the pit lane is cut by about 5 seconds in every series (to about 19 seconds in the World Grand Prix, close to real F1), and cars slow down less in the pit entry lane.
- 🧪 Test lab (on the title screen): run a weekend at any circuit in any series with a throwaway test team.
  - Set the car level (up to 100), drivers and staff maxed out, the number of race laps, the start position (qualify, front row or back row), whether to start at practice or the strategy screen, and your drivers' traits.
  - A test overlay shows the frame rate, race time and cars in the pits. Nothing is saved.
- Helicopter camera: smooth through corners. It stays locked on the car but swings round behind it gradually, instead of jerking round with every turn.

## 0.6.0

- Drivers race for position on the track instead of nose to tail on one line:
  - Close behind another car, a driver picks a way past: up the inside of the next corner, round the outside, or switching from side to side. They show a nose there, and that's where the move happens.
  - Defending drivers (on the 🛡 Defend order, or naturally good racers) cover that side.
  - Overtakes now happen on the inside and round the outside.
  - Drivers' racing lines differ: some use more of the track, some less.
- Pit entry and exit lanes:
  - A pit entry lane leaves the track about 330 m before the line, behind a solid white line. Cars that are pitting move over and slow down there, out of everyone's way.
  - After the pit lane, an exit lane runs alongside the track for about 330 m. Cars come out at speed and merge when there's a gap, with no more waiting at the end of the pit lane.
- Pit calls are made as the car reaches the pit entry. Call your driver in before that point; a later call means the next lap.
- A car that has just been passed needs a few seconds before it can strike back, so positions don't swap back and forth.
- ⚔ Attack retuned: about twice as many passes and around one place better at the finish on average (over 160 test races), without more contact per attempt.

## 0.5.1

- Fixed: a car that had just taken the chequered flag could still be hit (and retired) by a car behind, so it ended up both finished and out of the race.

## 0.5.0

- Team orders on the pit wall: tell each of your drivers how to race.
  - **⚔ Attack**: go for the overtake. Overtake mode on the battery closes the gap, and the driver tries more often (and more bravely), with a better chance of making it stick. It drains the ERS, heats the tyres, and contact is more likely.
  - **🛡 Defend**: cover the inside. Much harder to pass, but it uses battery and heats the tyres while under attack.
  - **Hold**: hold position, no attacking (team orders, or saving the car).
  - **Race**: the driver decides.
- The pit wall shows what's happening ("Attacking HAM: overtake mode on", "Under attack: covering the inside", "Battery flat"), and race messages report your driver's attempts that don't stick.
- Battles can start on the opening lap (once the field is through the first corners).
- Overtakes are a little more likely overall.

## 0.4.3

- Fixed: cars drove through each other. A car now keeps a real distance (in metres) behind the car ahead, so in slow corners the queue bunches up nose to tail instead of overlapping.
- Cars react to whoever is physically in front of them on the road, including backmarkers. Lapped cars get blue flags, move over and let the leaders through.
- A move that doesn't stick: the attacker stays on its own line and drops back until there's room to tuck in behind.
- Safe pit releases: a car waits at the end of the pit lane if another car is passing, so two cars never rejoin on top of each other.
- Contact: a look up the inside sometimes ends in contact (more often between drivers with less racecraft). That usually means a damaged front wing (slower until the nose is changed, which adds 3 to 5 seconds to the stop) or a puncture, and sometimes a car out of the race and a safety car. AI cars come straight in for repairs; for your cars, it's your call on the pit wall.
- A new automatic test checks that no two cars are ever inside each other during a race (tests/spacing-test.mjs).

## 0.4.2

- Fixed: crooked circuits. The real track data is a little wobbly and its points are unevenly spaced, which made kinks and zig-zags in the road. The layout is now re-spaced every 6 m and gently smoothed, so the track flows like the real one.
- Fixed: walls, run-off and kerbs shooting across the track in long spikes. Any piece that would fold back on the inside of a corner is now left out.
- Corner speeds retuned to the smoother tracks, so lap times are closer to the real ones (Monza about 1:20, Spa about 1:45).
- The helicopter camera stays on its car at any playback speed.

## 0.4.1

- A real starting grid: a staggered box for every car, with a white line across the front, a line down the outside and the grid number painted on the track. Cars line up exactly in their boxes.
- Practice starts in the garages: cars wait in their boxes (team-mates inside the garage), then head out down the pit lane one by one.
- Better-looking circuits:
  - Asphalt with patches and grain instead of a flat grey, and a rubbered-in racing line.
  - A dark tarmac shoulder instead of the light grey strip, green painted run-off on the corners, then the gravel.
  - Raised kerbs.
  - Soft reflections on the cars (in the races and the showroom).
  - Rounder, smoother trees, set back from the track.
- Fixed: on tight corners, run-off and kerb strips on the inside could fold over and make big streaks.
- Fixed: the TV camera could end up inside the pit building, or behind a tree.
- Fixed: after practice, the race could start without the start lights, because the race reused the practice screen.
- The marker ring under your cars is subtler, and hidden on the chase and in-car cameras.
- The pit wall telemetry starts folded away so you see more of the race (▴ opens it).

## 0.4.0

- Free practice: every race weekend starts with practice (about seven laps; skip it if you want). Give each driver a programme on the pit wall:
  - **Set-up work**: a faster car in qualifying and the race.
  - **Long run**: learn how the tyres wear. You get less wear in the race, and exact tyre life on the strategy screen.
  - **Quali sim**: fresh softs, flat out. Quicker in qualifying, with fewer mistakes.
- Changing programme brings the car in for the right tyres. The practice timing screen ranks cars by best lap.
- After the session a practice report shows times, laps and what each driver learned.
- Every team runs a normal programme anyway, so practice only ever helps you.
- The pits go on whichever side of the start straight has room. Where other parts of the circuit run close by, the pits are built more compactly, so the pit lane and garages no longer overlap the track. Trees and buildings are kept clear of the pits.
- Crashes and breakdowns: a car that crashes now slides off into the run-off and spins to a stop, and a car with a mechanical failure coasts to the side of the track. Before, it jumped straight off the track.
- Older saves: rounds still to come that were on the old made-up circuits move to real circuits.
- Lap and sector times are exact (they were rounded to a quarter of a second, so some cars set identical times).

## 0.3.1

- Fixed: the whole field weaved side to side at the start. Now a car only weaves when it is right behind another car on a racing lap, and only on the straights.
- Fixed: cars snapped from one side of the track to the other. A car can now only move across as fast as it could steer (a little sideways for every metre it travels), so line changes, overtakes and defending are smooth curves.
- Cars point where they're going (along their actual path), and they turn in more gently.
- The racing line is smoother: wide on entry, the apex, wide on exit, with no flicks.
- Overtakes no longer jump the passing car forward at the end. The attacker carries enough extra speed to get cleanly past.
- Fixed: cars looked like they were floating. The bodywork now sits low, with about 3 cm under the floor, the cars sit on the asphalt instead of below it, and every car has a soft contact shadow underneath. Sharper sun shadows (no gap between the car and its shadow).

## 0.3.0

- Real pit stops: the car brakes to the 80 km/h limit, drives down the pit lane, turns into its team's box and stops. The crew run out, jack the car up and change the tyres, then send it off down the lane to rejoin. Each team has its own painted box and crew in team kit. The TV camera switches to a pit-wall view during a stop, and the race message shows the stop time.
- Racing lines: cars swing wide before a corner, clip the apex and run out on the exit, each driver with a slightly different line. They move across the track smoothly instead of jumping.
- Overtakes are proper moves: the attacker weaves in the slipstream, pulls out, runs side by side for a few seconds and completes the pass, while the defender gives way to the other side. Sometimes the look up the inside doesn't stick and the attacker backs off.
- Closer racing: cars follow nose to tail, and the pace gap across the field is smaller, so there are more trains and battles.
- Cameras:
  - Onboard is now the classic TV onboard from the top of the car, behind the driver's helmet.
  - Driver is the driver's-eye view through the halo.
  - Rear looks back at the chasing cars.
  - The in-car views lean in the corners and buzz over the bumps.
- Engine sound: a synthesised turbo V6 that follows the revs and the throttle, with turbo whine and wind noise. It's louder in the cockpit views, and a 🔊 button turns it on or off.
- TV-style graphic: rev lights, throttle and brake bars, gear and speed.
- Smaller mirrors and a thinner halo pillar.
- Braking boards face the oncoming cars, so they read the right way round.
- Fixed: a car with a time penalty is now classified in its correct place.

## 0.2.1

- Smoother car model: the bodywork curves smoothly from nose to tail with no visible facets, and the nose and tail tips are rounded.
- Real wing profiles (aerofoils) for the front and rear wings.
- Rounded edges on every part: endplates, fin, mirrors and pylons.
- Rounder tyres, dished wheel rims with five spokes and a centre hub, and a smoother helmet and halo.
- Added mirrors, sidepod and airbox intakes, and a fourth suspension arm on each wheel.
- The nose number now reads from the front, like on a real car.
- Fixed the Onboard camera, which was stuck behind the back of the driver's helmet. It now looks out from the driver's eyes, through the halo and past the mirrors, with a steering wheel in the cockpit.
- The telemetry folds away automatically on the Onboard and T-cam views (the ▴ button brings it back).

## 0.2.0

- Real circuits: 26 real track layouts from open map data, under their real names, raced in calendar order.
- Cars brake into corners and accelerate out of them, from about 330 km/h on the straights down to hairpin speed. Every circuit has its own speed profile, so Monza is fast and Monaco is slow.
- New 3D cars: open-wheelers with wings, halo, a driver's helmet, racing numbers, and the tyre compound shown on the tyre walls.
- Scenery for each place: forests, desert, mountains, the sea, city streets with buildings, and a night race under floodlights. Plus grandstands, trackside advertising, gravel traps, tyre walls, braking boards, the pit building with team garages, and grid boxes.
- Start lights: five red lights, then lights out.
- New cameras: Onboard (from the driver's seat) and T-cam. The chase camera is lower and closer. Cameras on the car shake a little at speed.
- Live telemetry on the pit wall: tyre temperatures and pressures for all four tyres, tyre wear, fuel, the ERS battery, brake temperatures, sector times (purple and green), and the gap to the cars ahead and behind. The telemetry can be hidden.
- Telemetry affects the race: cold or overheated tyres lose grip, and Push stops helping once the battery is flat.
- A speed read-out (km/h and gear) for the car you're following.
- 1x speed is now real time and the default.
- Menus: the Titillium Web font, a 3D showroom of your car (title screen, new career, HQ), helmets in team colours for every driver, and country flags for the circuits.

## 0.1.0 (first playable)

- Career mode: pick a team name, colours and career length (short, medium or long).
- Five series to climb: Kart Cup, Formula Rookie, Formula Pro, Formula Elite and the World Grand Prix. A top-3 finish in the teams' championship lets you move up.
- Team HQ: budget, reputation, news, drivers and the driver market, car upgrades, staff, standings and the calendar.
- Sponsors each season (pay per race plus a bonus target).
- Race weekend: tyre strategy for each driver, qualifying, then the race.
- Live 3D races with four cameras (TV, chase, helicopter, track map), 1x to 16x speed, live timing, and a pit wall to set push levels and call pit stops.
- Eight fictional circuits.
- Autosave in three slots.
