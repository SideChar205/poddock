// The cockpit seen through the driver's eyes: the steering wheel (with its display, shift lights, buttons and the driver's
// gloves), the halo, the mirrors, the sides of the tub and the front tyres. It is fixed to the camera (the head doesn't move
// in the car), so it's added to the camera and only shown in the "Cockpit" view.
// Coordinates are the camera's: x right, y up, -z straight ahead, in metres.
import * as THREE from 'three'

const carbon = () => new THREE.MeshStandardMaterial({ color: '#15171c', roughness: 0.42, metalness: 0.35, fog: false })
const rubber = () => new THREE.MeshStandardMaterial({ color: '#0d0e10', roughness: 0.95, fog: false })
const flat = (color) => new THREE.MeshBasicMaterial({ color, fog: false })

export function buildCockpit(teamColor = '#e11d48') {
  const root = new THREE.Group()
  root.visible = false
  const dark = carbon()
  const add = (parent, geo, mat, x = 0, y = 0, z = 0) => {
    const m = new THREE.Mesh(geo, mat)
    m.position.set(x, y, z)
    m.renderOrder = 10
    parent.add(m)
    return m
  }

  // ---- the tub: the dash in front of the driver, and the padded edges of the cockpit either side ----
  const dash = add(root, new THREE.BoxGeometry(0.78, 0.1, 0.5), dark, 0, -0.37, -0.78)
  dash.rotation.x = 0.22
  const colourMat = new THREE.MeshStandardMaterial({ color: teamColor, roughness: 0.4, metalness: 0.2, fog: false })
  add(root, new THREE.BoxGeometry(0.78, 0.012, 0.05), colourMat, 0, -0.318, -0.62).rotation.x = 0.22
  for (const s of [-1, 1]) {
    add(root, new THREE.BoxGeometry(0.1, 0.1, 1.3), dark, s * 0.4, -0.3, -0.62).rotation.z = s * -0.18
    add(root, new THREE.BoxGeometry(0.02, 0.02, 1.3), colourMat, s * 0.355, -0.258, -0.62)
    // the engine cover rising behind the shoulders
    add(root, new THREE.BoxGeometry(0.16, 0.3, 0.4), dark, s * 0.36, -0.2, 0.34)
  }

  // ---- the halo: the strut in front of the driver and the arms sweeping back either side ----
  const titanium = new THREE.MeshStandardMaterial({ color: '#8a8f98', roughness: 0.35, metalness: 0.85, fog: false })
  const rod = (a, b, r = 0.02) => {
    const A = new THREE.Vector3(...a)
    const B = new THREE.Vector3(...b)
    const m = add(root, new THREE.CylinderGeometry(r, r, A.distanceTo(B), 10), titanium)
    m.position.copy(A).add(B).multiplyScalar(0.5)
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize())
  }
  rod([0, -0.32, -1.06], [0, 0.03, -0.84], 0.026)
  for (const s of [-1, 1]) {
    rod([0, 0.03, -0.84], [s * 0.3, 0.06, -0.52], 0.022)
    rod([s * 0.3, 0.06, -0.52], [s * 0.44, 0.03, -0.12], 0.022)
  }

  // ---- the mirrors ----
  const glass = new THREE.MeshStandardMaterial({ color: '#202c3a', roughness: 0.1, metalness: 1, fog: false })
  for (const s of [-1, 1]) {
    const housing = add(root, new THREE.BoxGeometry(0.17, 0.085, 0.03), dark, s * 0.56, -0.07, -0.58)
    housing.rotation.y = s * 0.45
    const face = add(root, new THREE.BoxGeometry(0.15, 0.068, 0.006), glass, s * 0.545, -0.07, -0.565)
    face.rotation.y = s * 0.45
    rod([s * 0.42, -0.2, -0.62], [s * 0.53, -0.09, -0.6], 0.01)
  }

  // ---- the front tyres and the top of the nose ----
  const wheels = []
  for (const s of [-1, 1]) {
    const pivot = new THREE.Group()
    pivot.position.set(s * 0.8, -0.3, -2.3)
    root.add(pivot)
    const tyre = add(pivot, new THREE.CylinderGeometry(0.33, 0.33, 0.4, 28), rubber())
    tyre.rotation.z = Math.PI / 2
    const rim = add(pivot, new THREE.CylinderGeometry(0.2, 0.2, 0.41, 20), new THREE.MeshStandardMaterial({ color: '#3a3d44', roughness: 0.4, metalness: 0.8, fog: false }))
    rim.rotation.z = Math.PI / 2
    add(pivot, new THREE.BoxGeometry(0.405, 0.05, 0.4), flat('#f4f4f5'), 0, 0, 0).visible = false
    wheels.push(pivot)
  }
  add(root, new THREE.BoxGeometry(0.34, 0.14, 1.5), colourMat, 0, -0.5, -2.1)

  // ---- the steering wheel ----
  const wheelTilt = new THREE.Group()
  wheelTilt.position.set(0, -0.2, -0.48)
  wheelTilt.rotation.x = -0.32 // the top leans towards the driver
  root.add(wheelTilt)
  const wheel = new THREE.Group() // turns about its own centre
  wheelTilt.add(wheel)
  const body = add(wheel, new THREE.BoxGeometry(0.2, 0.115, 0.045), dark)
  add(wheel, new THREE.BoxGeometry(0.205, 0.012, 0.05), colourMat, 0, -0.058, 0)
  // the two grips, angled down and out
  for (const s of [-1, 1]) {
    const grip = add(wheel, new THREE.BoxGeometry(0.075, 0.2, 0.05), dark, s * 0.135, -0.03, 0)
    grip.rotation.z = s * 0.16
    add(wheel, new THREE.BoxGeometry(0.02, 0.17, 0.055), rubber(), s * 0.158, -0.035, 0.002).rotation.z = s * 0.16
    // the gloves, on the grips
    const glove = add(wheel, new THREE.BoxGeometry(0.095, 0.115, 0.075), flat('#1a1a1f'), s * 0.158, -0.045, 0.045)
    glove.rotation.z = s * 0.16
    add(wheel, new THREE.BoxGeometry(0.1, 0.03, 0.08), flat(teamColor), s * 0.16, 0.02, 0.05).rotation.z = s * 0.16
    // the thumbs and fingers wrapped over the front
    add(wheel, new THREE.BoxGeometry(0.025, 0.05, 0.03), flat('#1a1a1f'), s * 0.12, 0.03, 0.055)
  }
  // the display
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 140
  const ctx = canvas.getContext('2d')
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  const screen = add(wheel, new THREE.PlaneGeometry(0.115, 0.063), new THREE.MeshBasicMaterial({ map: tex, fog: false }), 0, 0.012, 0.0235)
  add(wheel, new THREE.BoxGeometry(0.125, 0.073, 0.004), flat('#050506'), 0, 0.012, 0.0215)
  // the shift lights along the top
  const leds = []
  for (let i = 0; i < 15; i++) {
    const led = add(wheel, new THREE.BoxGeometry(0.009, 0.007, 0.006), flat('#1b1d22'), (i - 7) * 0.0125, 0.068, 0.0225)
    leds.push(led)
  }
  // the buttons and rotary dials either side of the display
  const buttonColours = ['#ef4444', '#facc15', '#22c55e', '#38bdf8', '#f472b6', '#f8fafc']
  for (const s of [-1, 1]) {
    for (let k = 0; k < 6; k++) {
      const b = add(wheel, new THREE.CylinderGeometry(0.0085, 0.0085, 0.008, 12), flat(buttonColours[(k + (s > 0 ? 3 : 0)) % 6]), s * (0.078 + (k % 2) * 0.02), 0.045 - Math.floor(k / 2) * 0.026, 0.0235)
      b.rotation.x = Math.PI / 2
    }
    const dial = add(wheel, new THREE.CylinderGeometry(0.014, 0.014, 0.012, 16), flat('#9ca3af'), s * 0.062, -0.034, 0.025)
    dial.rotation.x = Math.PI / 2
  }
  // the paddles behind (just visible at the edges)
  for (const s of [-1, 1]) add(wheel, new THREE.BoxGeometry(0.012, 0.09, 0.012), titanium, s * 0.1, 0.0, -0.028)

  // ---- live data ----
  let lastDraw = ''
  const draw = (d) => {
    const key = `${d.gear}|${Math.round(d.kmh)}|${d.drs ? 1 : 0}|${d.lap}|${d.pos}`
    if (key === lastDraw) return
    lastDraw = key
    ctx.fillStyle = '#05070b'
    ctx.fillRect(0, 0, 256, 140)
    ctx.fillStyle = '#9ca3af'
    ctx.font = '600 15px sans-serif'
    ctx.fillText('LAP', 10, 20)
    ctx.fillText('POS', 10, 82)
    ctx.fillStyle = '#f8fafc'
    ctx.font = '800 24px sans-serif'
    ctx.fillText(`${d.lap}/${d.laps}`, 10, 46)
    ctx.fillText(`P${d.pos}`, 10, 108)
    ctx.textAlign = 'center'
    ctx.fillStyle = '#facc15'
    ctx.font = '900 92px sans-serif'
    ctx.fillText(String(d.gear), 128, 92)
    ctx.fillStyle = '#e5e7eb'
    ctx.font = '700 24px sans-serif'
    ctx.fillText(`${Math.round(d.kmh)} km/h`, 128, 128)
    ctx.textAlign = 'right'
    ctx.fillStyle = d.drs ? '#4ade80' : '#374151'
    ctx.font = '900 26px sans-serif'
    ctx.fillText('DRS', 246, 36)
    ctx.fillStyle = '#9ca3af'
    ctx.font = '600 15px sans-serif'
    ctx.fillText('ERS', 246, 82)
    ctx.fillStyle = '#38bdf8'
    ctx.fillRect(196, 90, Math.max(2, 50 * (d.ers ?? 0.5)), 10)
    ctx.textAlign = 'left'
    tex.needsUpdate = true
  }
  let turned = 0
  let wheelRot = 0
  const update = (d, dt) => {
    // the wheel follows the steering (turn: how much the road is bending to the right, in radians over the next few metres)
    turned += (Math.max(-1.5, Math.min(1.5, d.steer)) - turned) * Math.min(1, dt * 9)
    wheel.rotation.z = -turned
    wheelRot = turned
    for (const w of wheels) w.rotation.y = -wheelRot * 0.12
    draw(d)
    const lit = Math.round(Math.max(0, Math.min(1, d.rev)) * 15)
    leds.forEach((l, i) => {
      l.material.color.set(i < lit ? (i < 5 ? '#22c55e' : i < 10 ? '#ef4444' : '#38bdf8') : '#1b1d22')
    })
  }
  void body
  void screen
  return { group: root, update, setColor: (c) => colourMat.color.set(c) }
}
