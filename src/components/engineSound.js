// A turbo V6 made with the Web Audio API (no sound files): the engine note follows the revs,
// gets louder on the throttle, and there's a whine from the turbo and some wind noise at speed.
export function createEngineSound() {
  const Ctx = window.AudioContext || window.webkitAudioContext
  if (!Ctx) return null
  const ctx = new Ctx()
  const master = ctx.createGain()
  master.gain.value = 0
  master.connect(ctx.destination)

  // the engine: a buzzy fundamental plus harmonics, roughened by a waveshaper, then filtered
  const shaper = ctx.createWaveShaper()
  const curve = new Float32Array(1024)
  for (let i = 0; i < 1024; i++) {
    const x = (i / 1023) * 2 - 1
    curve[i] = Math.tanh(x * 2.4)
  }
  shaper.curve = curve
  const filter = ctx.createBiquadFilter()
  filter.type = 'lowpass'
  filter.frequency.value = 2400
  filter.Q.value = 0.8
  const engineGain = ctx.createGain()
  engineGain.gain.value = 0.25
  shaper.connect(filter)
  filter.connect(engineGain)
  engineGain.connect(master)

  const oscs = [
    ['sawtooth', 1, 0.55],
    ['square', 0.5, 0.25],
    ['sawtooth', 2, 0.22],
    ['triangle', 3, 0.12],
  ].map(([type, mult, gain]) => {
    const o = ctx.createOscillator()
    o.type = type
    const g = ctx.createGain()
    g.gain.value = gain
    o.connect(g)
    g.connect(shaper)
    o.start()
    return { o, mult }
  })
  // a little wobble, so it doesn't sound like a pure tone
  const lfo = ctx.createOscillator()
  lfo.frequency.value = 31
  const lfoGain = ctx.createGain()
  lfoGain.gain.value = 6
  lfo.connect(lfoGain)
  for (const { o } of oscs) lfoGain.connect(o.frequency)
  lfo.start()

  // turbo whine
  const turbo = ctx.createOscillator()
  turbo.type = 'sine'
  const turboGain = ctx.createGain()
  turboGain.gain.value = 0
  turbo.connect(turboGain)
  turboGain.connect(master)
  turbo.start()

  // wind and tyre roar: filtered noise
  const noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
  const data = noiseBuf.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  const noise = ctx.createBufferSource()
  noise.buffer = noiseBuf
  noise.loop = true
  const noiseFilter = ctx.createBiquadFilter()
  noiseFilter.type = 'bandpass'
  noiseFilter.frequency.value = 700
  noiseFilter.Q.value = 0.6
  const noiseGain = ctx.createGain()
  noiseGain.gain.value = 0
  noise.connect(noiseFilter)
  noiseFilter.connect(noiseGain)
  noiseGain.connect(master)
  noise.start()

  let muted = false
  let volume = 0.5
  const t = () => ctx.currentTime
  return {
    resume: () => ctx.state !== 'running' && ctx.resume(),
    // rpm 0..13000, throttle 0..1, speed in km/h, near: 1 in the cockpit .. 0.2 far away on a TV camera
    update({ rpm, throttle, kmh, near = 1, running = true }) {
      const f = Math.max(30, (rpm / 60) * 3) // a V6: three firing pulses per turn
      for (const { o, mult } of oscs) o.frequency.setTargetAtTime(f * mult, t(), 0.03)
      filter.frequency.setTargetAtTime(900 + throttle * 2600 + rpm * 0.08, t(), 0.05)
      engineGain.gain.setTargetAtTime(running ? 0.1 + throttle * 0.22 : 0, t(), 0.04)
      turbo.frequency.setTargetAtTime(2600 + rpm * 0.35, t(), 0.08)
      turboGain.gain.setTargetAtTime(running ? 0.004 + throttle * 0.01 : 0, t(), 0.1)
      noiseGain.gain.setTargetAtTime(running ? Math.min(0.12, (kmh / 340) * 0.12) : 0, t(), 0.1)
      master.gain.setTargetAtTime(muted ? 0 : volume * (0.25 + 0.75 * near), t(), 0.15)
    },
    setMuted(m) {
      muted = m
      master.gain.setTargetAtTime(m ? 0 : volume, t(), 0.05)
    },
    setVolume(v) {
      volume = v
    },
    dispose() {
      ctx.close()
    },
  }
}

// gears and revs from the speed (8 gears, shifting at about 12,000 rpm)
const GEAR_TOP = [0, 95, 130, 165, 200, 240, 280, 315, 360] // km/h at the top of each gear
export function gearbox(kmh) {
  if (kmh < 3) return { gear: 'N', rpm: 4500 }
  let g = 1
  while (g < 8 && kmh > GEAR_TOP[g]) g++
  const lo = g === 1 ? 0 : GEAR_TOP[g - 1] * 0.72
  const hi = GEAR_TOP[g]
  const rpm = 6500 + Math.max(0, Math.min(1, (kmh - lo) / (hi - lo))) * 5800
  return { gear: g, rpm }
}
