// The ladder of racing series, bottom to top (all names our own).
//   speed: average lap speed in m/s (the cars get faster as you climb)
//   laps: race length in laps (shortened so a race plays in a few minutes)
//   money: how big the money is in this series (all amounts are multiplied by it)
export const SERIES = {
  kart: { id: 'kart', name: 'Kart Cup', short: 'KC', speed: 30, laps: 8, teams: 10, money: 1, pitLoss: 11, color: '#f97316' },
  rookie: { id: 'rookie', name: 'Formula Rookie', short: 'FR', speed: 41, laps: 10, teams: 10, money: 3, pitLoss: 13, color: '#22c55e' },
  pro: { id: 'pro', name: 'Formula Pro', short: 'FP', speed: 47, laps: 12, teams: 10, money: 8, pitLoss: 14, color: '#3b82f6' },
  elite: { id: 'elite', name: 'Formula Elite', short: 'FE', speed: 52, laps: 14, teams: 10, money: 20, pitLoss: 15, color: '#a855f7' },
  wgp: { id: 'wgp', name: 'World Grand Prix', short: 'WGP', speed: 58, laps: 16, teams: 10, money: 120, pitLoss: 16, color: '#ef4444' },
}

// how long the climb is (picked when a career starts): the tiers in order, and races per season in each
//   dev: how fast your upgrades work (short careers move quicker); startCar/startBudget: where your team begins
export const CAREERS = {
  short: { name: 'Short', blurb: 'Start in Formula Pro with a well-funded team. About 3–4 seasons to the top.', tiers: ['pro', 'elite', 'wgp'], races: { pro: 7, elite: 8, wgp: 10 }, dev: 1.6, startCar: 50, startBudget: 45 },
  medium: { name: 'Medium', blurb: 'Start in Formula Rookie. About 5–6 seasons to the top.', tiers: ['rookie', 'pro', 'elite', 'wgp'], races: { rookie: 7, pro: 8, elite: 8, wgp: 12 }, dev: 1.3, startCar: 47, startBudget: 35 },
  long: { name: 'Long', blurb: 'Start in the Kart Cup with almost nothing. 8 or more seasons: a real career.', tiers: ['kart', 'rookie', 'pro', 'elite', 'wgp'], races: { kart: 8, rookie: 8, pro: 10, elite: 10, wgp: 14 }, dev: 1.0, startCar: 46, startBudget: 30 },
}

export const POINTS = [25, 18, 15, 12, 10, 8, 6, 4, 2, 1]

// Tyres. pace: how much faster than the hard tyre when fresh (share of the lap time);
// wear: how much slower each lap gets; life: share of the race distance before the "cliff"
export const TYRES = {
  soft: { name: 'Soft', short: 'S', color: '#ef4444', pace: 0.012, wear: 0.0022, life: 0.38 },
  medium: { name: 'Medium', short: 'M', color: '#facc15', pace: 0.006, wear: 0.0013, life: 0.6 },
  hard: { name: 'Hard', short: 'H', color: '#f1f5f9', pace: 0, wear: 0.0008, life: 0.85 },
  // for a wet track (how fast they are depends on how wet it is: see weather.js)
  inter: { name: 'Intermediate', short: 'I', color: '#22c55e', pace: 0, wear: 0.001, life: 0.75, wet: true },
  wet: { name: 'Wet', short: 'W', color: '#3b82f6', pace: 0, wear: 0.0008, life: 0.9, wet: true },
}
export const SLICKS = ['soft', 'medium', 'hard']

export const PUSH = {
  save: { name: 'Save', pace: 0.006, wear: 0.65, risk: 0.5 },
  normal: { name: 'Normal', pace: 0, wear: 1, risk: 1 },
  push: { name: 'Push', pace: -0.005, wear: 1.45, risk: 2 },
}
