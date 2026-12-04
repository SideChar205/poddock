// Rain in the 3D view: falling streaks around the camera, spray thrown up behind the cars, and the sky,
// light and track surface changing with the weather.
import * as THREE from 'three'

const lerp = (a, b, t) => a + (b - a) * t

// falling rain: short streaks in a box that travels with the camera
export function createRain(scene) {
  const N = 3200
  const BOX = { x: 70, y: 36, z: 70 }
  const base = new Float32Array(N * 3)
  for (let i = 0; i < N; i++) {
    base[i * 3] = (Math.random() - 0.5) * BOX.x
    base[i * 3 + 1] = Math.random() * BOX.y
    base[i * 3 + 2] = (Math.random() - 0.5) * BOX.z
  }
  const pos = new Float32Array(N * 6)
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  const mat = new THREE.LineBasicMaterial({ color: '#c9d4e0', transparent: true, opacity: 0.45, depthWrite: false })
  const lines = new THREE.LineSegments(geo, mat)
  lines.frustumCulled = false
  lines.visible = false
  scene.add(lines)
  let fall = 0
  return {
    update(camera, rain, dt, hide) {
      lines.visible = rain > 0.03 && !hide
      if (!lines.visible) return
      fall = (fall + dt * 24) % BOX.y
      const n = Math.floor(N * Math.min(1, rain * 1.1))
      const len = 0.7 + rain * 0.6
      const c = camera.position
      for (let i = 0; i < n; i++) {
        let y = base[i * 3 + 1] - fall
        if (y < 0) y += BOX.y
        const x = c.x + base[i * 3]
        const z = c.z + base[i * 3 + 2]
        const yy = c.y - BOX.y * 0.45 + y
        pos[i * 6] = x
        pos[i * 6 + 1] = yy
        pos[i * 6 + 2] = z
        pos[i * 6 + 3] = x + 0.12 // a little wind
        pos[i * 6 + 4] = yy + len
        pos[i * 6 + 5] = z
      }
      geo.setDrawRange(0, n * 2)
      geo.attributes.position.needsUpdate = true
      mat.opacity = 0.25 + rain * 0.35
    },
    dispose() {
      scene.remove(lines)
      geo.dispose()
      mat.dispose()
    },
  }
}

// spray: soft grey puffs thrown up behind every car on a wet track
export function createSpray(scene) {
  const N = 1800
  const pos = new Float32Array(N * 3)
  const alpha = new Float32Array(N)
  const size = new Float32Array(N)
  const vel = new Float32Array(N * 3)
  const life = new Float32Array(N)
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  geo.setAttribute('alpha', new THREE.BufferAttribute(alpha, 1))
  geo.setAttribute('size', new THREE.BufferAttribute(size, 1))
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { color: { value: new THREE.Color('#dfe5ec') } },
    vertexShader:
      'attribute float alpha; attribute float size; varying float vA; void main(){ vA = alpha; vec4 mv = modelViewMatrix * vec4(position,1.0); gl_PointSize = size * (320.0 / max(1.0, -mv.z)); gl_Position = projectionMatrix * mv; }',
    fragmentShader:
      'uniform vec3 color; varying float vA; void main(){ vec2 d = gl_PointCoord - 0.5; float r = dot(d,d); if (r > 0.25) discard; gl_FragColor = vec4(color, vA * (1.0 - r * 4.0)); }',
  })
  const pts = new THREE.Points(geo, mat)
  pts.frustumCulled = false
  scene.add(pts)
  let next = 0
  const prev = new Map()
  return {
    // cars: [{ id, obj, speed (m/s), visible }]
    update(cars, wet, dt) {
      if (wet > 0.12) {
        for (const car of cars) {
          const p = car.obj.position
          const before = prev.get(car.id)
          prev.set(car.id, p.clone())
          if (!before || !car.visible || car.speed < 12) continue
          const dx = p.x - before.x
          const dz = p.z - before.z
          const d = Math.hypot(dx, dz)
          if (d < 1e-4) continue
          const fx = dx / d
          const fz = dz / d
          const count = Math.min(14, Math.floor(car.speed * wet * dt * 3.2 + Math.random()))
          for (let k = 0; k < count; k++) {
            const i = next
            next = (next + 1) % N
            const side = (Math.random() - 0.5) * 1.6
            pos[i * 3] = p.x - fx * 2.7 - fz * side
            pos[i * 3 + 1] = 0.35
            pos[i * 3 + 2] = p.z - fz * 2.7 + fx * side
            const back = car.speed * (0.15 + Math.random() * 0.15)
            vel[i * 3] = fx * (car.speed - back) * 0.9 + (Math.random() - 0.5) * 2
            vel[i * 3 + 1] = 1.5 + Math.random() * 2.5
            vel[i * 3 + 2] = fz * (car.speed - back) * 0.9 + (Math.random() - 0.5) * 2
            life[i] = 0.6 + Math.random() * 0.5
            size[i] = 0.9 + Math.random() * 0.8
            alpha[i] = 0.32 * Math.min(1, wet * 1.3)
          }
        }
      } else prev.clear()
      for (let i = 0; i < N; i++) {
        if (life[i] <= 0) {
          alpha[i] = 0
          continue
        }
        life[i] -= dt
        pos[i * 3] += vel[i * 3] * dt
        pos[i * 3 + 1] += vel[i * 3 + 1] * dt
        pos[i * 3 + 2] += vel[i * 3 + 2] * dt
        vel[i * 3] *= 1 - dt * 3.5 // the air stops it quickly
        vel[i * 3 + 2] *= 1 - dt * 3.5
        vel[i * 3 + 1] -= dt * 2.5
        size[i] += dt * 2.2 // it spreads out
        alpha[i] *= 1 - dt * 1.6
      }
      geo.attributes.position.needsUpdate = true
      geo.attributes.alpha.needsUpdate = true
      geo.attributes.size.needsUpdate = true
    },
    dispose() {
      scene.remove(pts)
      geo.dispose()
      mat.dispose()
    },
  }
}

// the sky, fog, light and track surface for the weather. Call every frame with the rain and wetness (0..1).
export function createSkyWeather({ scene, theme, sky, fog, sun, hemi, asphalt }) {
  const top0 = new THREE.Color(theme.sky[0])
  const bottom0 = new THREE.Color(theme.sky[1])
  const top1 = new THREE.Color(theme.night ? '#0a0e15' : '#525c68')
  const bottom1 = new THREE.Color(theme.night ? '#1c232e' : '#9ba4ae')
  const sunI = sun.intensity
  const hemiI = hemi.intensity
  const envI = scene.environmentIntensity
  const near0 = fog.near
  const far0 = fog.far
  const rough0 = asphalt?.material.roughness ?? 0.86
  const white = new THREE.Color('#ffffff')
  const dark = new THREE.Color('#505862')
  let r = 0
  let w = 0
  return (rain, wet, dt, first = false) => {
    // ease towards the new weather (the sky doesn't jump)
    const k = first ? 1 : Math.min(1, dt * 0.8)
    r = lerp(r, rain, k)
    w = lerp(w, wet, k)
    const cloud = Math.min(1, Math.max(r * 1.3, w * 0.55))
    if (sky?.material.uniforms) {
      sky.material.uniforms.top.value.copy(top0).lerp(top1, cloud * 0.9)
      sky.material.uniforms.bottom.value.copy(bottom0).lerp(bottom1, cloud * 0.9)
    }
    const fogColor = bottom0.clone().lerp(bottom1, cloud * 0.9)
    fog.color.copy(fogColor)
    if (scene.background?.isColor) scene.background.copy(fogColor)
    fog.near = near0 * (1 - 0.5 * r)
    fog.far = far0 * (1 - 0.6 * r)
    sun.intensity = sunI * (1 - 0.7 * cloud)
    hemi.intensity = hemiI * (1 - 0.3 * cloud)
    scene.environmentIntensity = envI * (1 - 0.3 * cloud)
    if (asphalt) {
      // a wet track: darker, and shiny (it reflects the sky)
      asphalt.material.roughness = rough0 - 0.3 * w
      asphalt.material.envMapIntensity = 1 - 0.5 * w
      asphalt.material.color.copy(white).lerp(dark, w * 0.9)
    }
    return { rain: r, wet: w }
  }
}
