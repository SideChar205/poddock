// Team radio: what your drivers and the pit wall say to each other during a session.
// Only your own cars talk. Messages are written into `race.radio` as the race goes on, and the race screen
// shows them. It never uses the race's random numbers (so a race is exactly the same with or without it):
// the wording is picked from a hash of the car, the kind of message and how many messages there have been.
//
// A driver's voice comes from their traits: ice cool drivers stay calm, aggressive and error-prone ones get fiery,
// everyone else is plain and to the point.
import { has } from './traits.js'

const MAX_LOG = 150

// {r} = the other driver, {tyre} = a tyre name, {gap} = a gap in seconds, {pos} = a position, {lap} = a lap number
// Each kind: who speaks first ('team' or 'driver'), what the team says, what the driver says in each voice.
// mood: 'good' | 'bad' | 'urgent' | 'info' (the colour of the message)
export const KINDS = {
  // ---- from the pit wall, with the driver answering ----
  grid: {
    first: 'team', mood: 'info', cooldown: 0,
    team: ['Radio check. You start P{pos}. Good luck out there.', 'Radio check. P{pos} on the grid. Get a clean start.'],
    driver: {
      plain: ['Loud and clear.', 'Copy. Ready.'],
      calm: ['Loud and clear. All good here.', 'Copy. Let’s have a good one.'],
      fiery: ['Loud and clear. Let’s go racing!', 'Copy. I’m ready. Let’s go!'],
    },
  },
  box: {
    first: 'team', mood: 'urgent', cooldown: 8,
    team: ['Box, box. {tyre} tyres. Box this lap.', 'Box, box, box. We’re putting on {tyre}s.', 'Box this lap, box. {tyre} tyres.'],
    driver: {
      plain: ['Copy, boxing.', 'Understood. Box this lap.'],
      calm: ['Copy. Coming in.', 'Okay, understood. Boxing.'],
      fiery: ['Okay, okay, I’m coming in!', 'Copy! Boxing now.'],
    },
  },
  rain: {
    first: 'team', mood: 'urgent', cooldown: 30,
    team: ['Rain is starting to fall. Keep it on the track.', 'We have rain. Watch the braking points, it will get slippery.'],
    driver: {
      plain: ['Copy. I can see it on the visor.', 'Understood. It’s getting slippery.'],
      calm: ['Okay. Feeling the grip go. I’ll be careful.', 'Copy. A few drops here. Managing it.'],
      fiery: ['It’s raining! The car is sliding everywhere!', 'Rain! Tell me when we box!'],
    },
  },
  wetTyres: {
    first: 'team', mood: 'urgent', cooldown: 20,
    team: ['The track is wet now. {tyre}s are the tyre. Box when you’re ready, just call it.', 'Crossover point: {tyre}s are quicker now. We are ready for you.'],
    driver: {
      plain: ['Copy. No grip on these.', 'Understood. I’m losing time out here.'],
      calm: ['Okay. These tyres are done in this weather.', 'Copy. Let me know, I can come in.'],
      fiery: ['I can’t drive on these! Get me in!', 'Box me! This is like ice!'],
    },
  },
  drying: {
    first: 'team', mood: 'info', cooldown: 20,
    team: ['The track is drying. Slicks are quicker now. Box when you’re ready, just call it.', 'Dry line is coming. Time for slicks.'],
    driver: {
      plain: ['Copy. These are overheating.', 'Understood. Ready for slicks.'],
      calm: ['Okay. The wets are going off. Let’s go to slicks.', 'Copy. Dry line is there.'],
      fiery: ['Yes! These are melting! Slicks now!', 'About time. Get me on slicks!'],
    },
  },
  boxAck: {
    first: 'driver', mood: 'info', cooldown: 4,
    driver: {
      plain: ['Copy, we box this lap for {tyre}s.', 'Understood. {tyre} tyres at the stop.'],
      calm: ['Okay. Box this lap, {tyre} tyres.', 'Copy. I’ll come in for the {tyre}s.'],
      fiery: ['Finally! Coming in for the {tyre}s.', 'Yes, I need new tyres. Boxing!'],
    },
  },
  boxCancel: {
    first: 'driver', mood: 'info', cooldown: 4,
    driver: {
      plain: ['Copy, staying out.', 'Understood. We stay out.'],
      calm: ['Okay, staying out. No problem.', 'Copy. We stay out then.'],
      fiery: ['Make up your mind! Staying out.', 'Staying out. Fine!'],
    },
  },
  sc: {
    first: 'team', mood: 'urgent', cooldown: 20,
    team: ['Safety car, safety car. Keep the delta, no overtaking.', 'Safety car deployed. Stay behind the car in front.'],
    driver: {
      plain: ['Copy, safety car.', 'Understood. Slowing down.'],
      calm: ['Okay. Safety car. Backing off.', 'Copy. Keeping the gap.'],
      fiery: ['Oh come on! Okay, safety car.', 'Safety car, fine. Let’s see what happens at the restart.'],
    },
  },
  scEnd: {
    first: 'team', mood: 'info', cooldown: 20,
    team: ['Safety car in this lap. Green flag, green flag.', 'Safety car is coming in. Get ready to go racing.'],
    driver: {
      plain: ['Copy. Ready for the restart.', 'Understood.'],
      calm: ['Copy. I’ll be ready.', 'Okay. Let’s go again.'],
      fiery: ['Yes! Let’s go!', 'Finally! Let’s go racing.'],
    },
  },
  pushOn: {
    first: 'team', mood: 'info', cooldown: 12,
    team: ['We need pace now. Push, push.', 'You’re free to push. Let’s see what you’ve got.'],
    driver: {
      plain: ['Copy, pushing.', 'Understood, going for it.'],
      calm: ['Okay, I’ll build the pace.', 'Copy. Turning it up.'],
      fiery: ['Yes! Pushing now!', 'Let’s go! Full attack.'],
    },
  },
  saveOn: {
    first: 'team', mood: 'info', cooldown: 12,
    team: ['Look after the tyres. Save the car for now.', 'Lift and coast where you can. Save the tyres.'],
    driver: {
      plain: ['Copy, saving the tyres.', 'Understood. Taking it easy.'],
      calm: ['Okay, no problem. Managing the tyres.', 'Copy. I’ll look after them.'],
      fiery: ['Really? Fine. Saving.', 'Okay, but I’m losing time here.'],
    },
  },
  normalOn: {
    first: 'team', mood: 'info', cooldown: 12,
    team: ['Back to normal pace. Keep it tidy.', 'Okay, standard mode from here.'],
    driver: {
      plain: ['Copy, normal pace.', 'Understood.'],
      calm: ['Okay. Normal mode.', 'Copy. Steady pace.'],
      fiery: ['Okay, okay.', 'Copy. Normal.'],
    },
  },
  attack: {
    first: 'team', mood: 'info', cooldown: 10,
    team: ['Go for the overtake. Overtake mode is yours.', 'You’re free to attack. Use the battery.'],
    driver: {
      plain: ['Copy, attacking.', 'Understood. I’ll go for it.'],
      calm: ['Okay. I’ll pick my moment.', 'Copy. Looking for the gap.'],
      fiery: ['Yes! He’s mine!', 'Now we’re talking. Here I come!'],
    },
  },
  defend: {
    first: 'team', mood: 'info', cooldown: 10,
    team: ['Defend your position. Cover the inside.', 'Hold him off. Cover the line.'],
    driver: {
      plain: ['Copy, defending.', 'Understood. Covering the inside.'],
      calm: ['Okay. I’ll keep him behind.', 'Copy. Not giving him an inch.'],
      fiery: ['He’s not getting past me!', 'No chance. I’ll cover him all the way.'],
    },
  },
  hold: {
    first: 'team', mood: 'info', cooldown: 10,
    team: ['Hold position. No more attacking for now.', 'Hold your position. Bring the car home.'],
    driver: {
      plain: ['Copy, holding position.', 'Understood. No attacking.'],
      calm: ['Okay. I’ll hold position.', 'Copy. Let’s bring it home.'],
      fiery: ['Are you serious? I’m quicker than him!', 'Fine. But I want to attack.'],
    },
  },
  raceOn: {
    first: 'team', mood: 'info', cooldown: 10,
    team: ['Okay, it’s your race. You decide.', 'You’re free to race. Use your judgement.'],
    driver: {
      plain: ['Copy, my call.', 'Understood.'],
      calm: ['Okay. I’ll manage it.', 'Copy. I’ll race it as I see it.'],
      fiery: ['About time. Let me race!', 'Good. Let me drive.'],
    },
  },
  lastLap: {
    first: 'team', mood: 'urgent', cooldown: 30,
    team: ['Last lap. Bring it home.', 'Final lap. Everything you’ve got.'],
    driver: {
      plain: ['Copy. Last lap.', 'Understood. Bringing it home.'],
      calm: ['Okay. Clean last lap.', 'Copy. Let’s finish this off.'],
      fiery: ['Everything! Last lap, let’s go!', 'Yes! Full send!'],
    },
  },
  gapAhead: {
    first: 'team', mood: 'info', cooldown: 45, minLap: 1,
    team: ['{r} is {gap} seconds ahead. You’re closing.', 'Gap to {r} ahead is {gap}. Keep the pressure on.'],
    driver: {
      plain: ['Copy. I can see him.', 'Understood.'],
      calm: ['Okay. I’m right behind him.', 'Copy. I’ll wait for the right moment.'],
      fiery: ['I’m all over him! Give me the battery!', 'I can catch him, no problem.'],
    },
  },

  drs: {
    first: 'team', mood: 'good', cooldown: 150, minLap: 1,
    team: ['DRS enabled. You’re within a second, use it in the zone.', 'You have DRS. Get it done on the straight.'],
    driver: {
      plain: ['Copy, DRS.', 'Understood. Going for it.'],
      calm: ['Okay, DRS. I’ll make it count.', 'Copy. Setting him up.'],
      fiery: ['DRS! He’s mine!', 'Yes! Let me at him!'],
    },
  },

  // ---- from the driver, with the pit wall answering ----
  tyres: {
    first: 'driver', mood: 'bad', cooldown: 60,
    driver: {
      plain: ['The tyres are going off.', 'I’m losing grip. The tyres are tired.'],
      calm: ['The tyres are starting to go. Let me know when you want me in.', 'Some degradation now. Tyres are getting old.'],
      fiery: ['The tyres are gone! I can’t hold this!', 'No grip at all! These tyres are finished!'],
    },
    team: ['Copy. We’re looking at the stop.', 'Understood. Keep it clean, we’ll call you in.'],
  },
  ers: {
    first: 'driver', mood: 'bad', cooldown: 60,
    driver: {
      plain: ['Battery’s flat. No more deployment.', 'I’m out of battery.'],
      calm: ['I’ve used up the battery. I’ll need some time to recharge.', 'Battery is empty for now.'],
      fiery: ['Battery’s dead! I’m a sitting duck down the straight!', 'I’ve got nothing left on the battery!'],
    },
    team: ['Copy. Ease off and it’ll recharge.', 'Understood. Lift and coast to get it back.'],
  },
  damage: {
    first: 'driver', mood: 'urgent', cooldown: 10,
    driver: {
      plain: ['I’ve got damage! The {part} is damaged.', 'Contact! I think the {part} is damaged.'],
      calm: ['I felt contact. I think there’s damage to the {part}.', 'I’ve got some damage. The {part} feels wrong.'],
      fiery: ['He hit me! My {part} is damaged!', 'What was that?! The {part} is damaged!'],
    },
    team: ['Copy. We’ll look at it. Box when you can.', 'Understood. Come in and we’ll fix it.'],
  },
  pass: {
    first: 'driver', mood: 'good', cooldown: 25, minLap: 1,
    driver: {
      plain: ['I’m past {r}.', 'Got {r}. That’s one place.'],
      calm: ['Done, I’m by {r}.', 'Okay, {r} is behind me now.'],
      fiery: ['Yes! Got {r}! Come on!', 'Gone! {r} had no chance!'],
    },
    team: ['Good move. Keep it going.', 'Great job. Now the next one.'],
  },
  passed: {
    first: 'driver', mood: 'bad', cooldown: 40, minLap: 1,
    driver: {
      plain: ['{r} is past me.', 'I lost the place to {r}.'],
      calm: ['{r} got by. I’ll see if I can get him back.', 'Okay, {r} was quicker there.'],
      fiery: ['He barged through! {r}! I want it back!', 'No way! {r} is past!'],
    },
    team: ['Copy. Stay close, you’ll get another chance.', 'Understood. Keep the head up.'],
  },
  fastest: {
    first: 'team', mood: 'good', cooldown: 30,
    team: ['That’s the fastest lap of the race. Great job.', 'Purple sectors! Fastest lap so far.'],
    driver: {
      plain: ['Nice. The car feels good.', 'Copy. Thanks.'],
      calm: ['Good. The car’s working well.', 'Thanks. Let’s keep that going.'],
      fiery: ['Yes! Fastest lap! Let’s go!', 'That’s what I’m talking about!'],
    },
  },
  crash: {
    first: 'driver', mood: 'urgent', cooldown: 0,
    driver: {
      plain: ['I’m in the wall. I’m okay.', 'I’ve crashed. I’m fine.'],
      calm: ['I made a mistake. I’m okay.', 'That’s my fault. I’m okay.'],
      fiery: ['Argh! I’m in the wall! I’m okay!', 'No, no, no! Sorry, guys. I’m okay.'],
    },
    team: ['Copy. Stay in the car. Marshals are coming.', 'Understood. Don’t worry. We’re glad you’re okay.'],
  },
  breakdown: {
    first: 'driver', mood: 'urgent', cooldown: 0,
    driver: {
      plain: ['I’ve lost power! Something’s wrong with the {part}.', 'It’s the {part}! I’m stopping.'],
      calm: ['I’ve got a problem. I think it’s the {part}. I’ll pull over.', 'Something’s failed. The {part}. I’ll park it safely.'],
      fiery: ['The {part}! Not again! I’m stopping!', 'No! The {part} is gone! Come on!'],
    },
    team: ['Copy. Pull over safely. We’re sorry.', 'Understood. Park it up. Good effort.'],
  },
  win: {
    first: 'driver', mood: 'good', cooldown: 0,
    driver: {
      plain: ['Yes! We did it!', 'Yes! Thank you, team!'],
      calm: ['Thank you, everybody. Great car, great work.', 'We did it. Thank you, team.'],
      fiery: ['YES! YES! YES! We won!', 'Woohoo! What a race! Thank you, team!'],
    },
    team: ['Fantastic! P1! Great job today!', 'Yes! That’s a win! Brilliant drive!'],
  },
  podium: {
    first: 'driver', mood: 'good', cooldown: 0,
    driver: {
      plain: ['P{pos}. Good result.', 'Podium! Good job, team.'],
      calm: ['P{pos}. Solid points for us.', 'A podium. Thank you, guys.'],
      fiery: ['Podium! Next time I’ll win!', 'P{pos}! I wanted more but it’s a podium!'],
    },
    team: ['Great drive. P{pos}!', 'Well done. That’s a podium.'],
  },
  points: {
    first: 'driver', mood: 'good', cooldown: 0,
    driver: {
      plain: ['P{pos}. We got points.', 'Points. Not bad.'],
      calm: ['P{pos}. A good solid result.', 'Points for the team. Good.'],
      fiery: ['P{pos}. We’ve got more in the car!', 'Points, but I wanted more!'],
    },
    team: ['Good job. Points in the bag.', 'Well done. P{pos} is a good result.'],
  },
  finishLow: {
    first: 'driver', mood: 'info', cooldown: 0,
    driver: {
      plain: ['P{pos}. We need to improve.', 'It was a tough race.'],
      calm: ['P{pos}. We’ll learn from this.', 'Not our day. We’ll come back.'],
      fiery: ['P{pos}! That’s not good enough!', 'We need a faster car!'],
    },
    team: ['Copy. We’ll work on it for next time.', 'Understood. We’ll fix it together.'],
  },

  // ---- practice ----
  progSetup: {
    first: 'team', mood: 'info', cooldown: 6,
    team: ['Set-up work. Try the changes and give us your feedback.', 'Next run: set-up changes. Tell us what you feel.'],
    driver: {
      plain: ['Copy. Out for set-up work.', 'Understood.'],
      calm: ['Okay. I’ll give you detailed feedback.', 'Copy. Let’s see what the changes do.'],
      fiery: ['Okay, let’s find some pace!', 'Copy. Let’s make this car quicker.'],
    },
  },
  progLong: {
    first: 'team', mood: 'info', cooldown: 6,
    team: ['Long run on used tyres. Learn how they wear.', 'Next: long run. We need the tyre data.'],
    driver: {
      plain: ['Copy. Long run.', 'Understood. Used tyres.'],
      calm: ['Okay. I’ll keep a steady rhythm.', 'Copy. I’ll show you how the tyres go.'],
      fiery: ['Long run, okay. Not my favourite!', 'Copy. Hope it’s worth it.'],
    },
  },
  progQuali: {
    first: 'team', mood: 'info', cooldown: 6,
    team: ['Quali sim. Fresh softs, full push.', 'Box for softs. Qualifying simulation next.'],
    driver: {
      plain: ['Copy. Quali sim.', 'Understood. Softs.'],
      calm: ['Okay. Pushing on the softs.', 'Copy. A clean lap on the softs.'],
      fiery: ['Yes! Fresh softs! Let’s go!', 'Finally, a proper lap!'],
    },
  },
}

// how a driver sounds
export const voiceOf = (driver) => (has(driver, 'cool') ? 'calm' : has(driver, 'aggressive') || has(driver, 'wild') ? 'fiery' : 'plain')

const hash = (s) => {
  let h = 2166136261
  for (const ch of String(s)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619)
  return (h ^ (h >>> 15)) >>> 0
}
const fill = (text, ctx) => text.replace(/\{(\w+)\}/g, (_, k) => (ctx[k] !== undefined ? ctx[k] : `{${k}}`))

function push(race, car, who, kind, mood, text) {
  race.radio ??= []
  race.radioId = (race.radioId ?? 0) + 1
  race.radio.push({ id: race.radioId, t: race.t, lap: Math.min(race.laps, Math.max(0, ...race.cars.map((c) => c.lap)) + 1), car: car.id, who, name: who === 'team' ? 'PIT WALL' : car.driver.short, kind, mood, text })
  if (race.radio.length > MAX_LOG) race.radio.shift()
}

/**
 * One of your cars has something to say. Returns true if a message was sent (it can be dropped if the same kind of
 * message was sent a moment ago). ctx fills in {r}, {tyre}, {gap}, {pos}, {part}.
 */
export function say(race, car, kind, ctx = {}) {
  if (!car?.isPlayer) return false
  const k = KINDS[kind]
  if (!k) return false
  if (k.minLap && car.lap < k.minLap) return false // nobody radios in about the chaos of the opening lap
  car.radioAt ??= {}
  if (k.cooldown && race.t - (car.radioAt[kind] ?? -1e9) < k.cooldown) return false
  car.radioAt[kind] = race.t
  const voice = voiceOf(car.driver)
  const pick = (list, salt) => list[hash(`${salt}:${car.id}:${kind}:${race.radioId ?? 0}`) % list.length]
  const teamLine = k.team ? fill(pick(k.team, 'team'), ctx) : null
  const driverLine = k.driver ? fill(pick(k.driver[voice] ?? k.driver.plain, 'driver'), ctx) : null
  const lines = k.first === 'team' ? [['team', teamLine], ['driver', driverLine]] : [['driver', driverLine], ['team', teamLine]]
  for (const [who, text] of lines) if (text) push(race, car, who, kind, k.mood, text)
  return true
}

// everyone on your team hears it
export function sayAll(race, kind, ctx = {}) {
  for (const c of race.cars) if (c.isPlayer && !c.dnf && !c.finished) say(race, c, kind, ctx)
}

// the radio log as plain text (for the results screen)
export const radioText = (log) => (log ?? []).map((m) => `L${m.lap} ${m.name}: ${m.text}`).join('\n')
