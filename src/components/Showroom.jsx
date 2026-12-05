import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { makeCar } from './scene/car.js'
import { dressCar } from './scene/carModel.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'

// A car on a slowly turning stand, in a little studio: used on the menus to show off your livery.
export default function Showroom({ color, color2, number = 7, height = 260, spin = true, angle = -0.6, zoom = 1 }) {
  const wrapRef = useRef(null)
  const canvasRef = useRef(null)
  const stateRef = useRef(null)

  useEffect(() => {
    const renderer = new THREE.WebGLRenderer({ canvas: canvasRef.current, antialias: true, alpha: true })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.outputColorSpace = THREE.SRGBColorSpace
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.PCFSoftShadowMap
    const scene = new THREE.Scene()
    // studio reflections on the paint
    const pmrem = new THREE.PMREMGenerator(renderer)
    const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
    scene.environment = env
    scene.environmentIntensity = 0.55
    pmrem.dispose()
    const camera = new THREE.PerspectiveCamera(30, 2, 0.1, 100)
    scene.add(new THREE.HemisphereLight('#e0e7ff', '#1e293b', 1.1))
    const key = new THREE.DirectionalLight('#ffffff', 2.6)
    key.position.set(4, 8, 5)
    key.castShadow = true
    key.shadow.mapSize.set(1024, 1024)
    const s = key.shadow.camera
    s.left = s.bottom = -5
    s.right = s.top = 5
    scene.add(key)
    const rim = new THREE.DirectionalLight('#93c5fd', 1.4)
    rim.position.set(-6, 3, -5)
    scene.add(rim)
    // the turntable
    const floor = new THREE.Mesh(new THREE.CircleGeometry(4.2, 64), new THREE.MeshStandardMaterial({ color: '#111827', metalness: 0.6, roughness: 0.35 }))
    floor.rotation.x = -Math.PI / 2
    floor.receiveShadow = true
    scene.add(floor)
    const ring = new THREE.Mesh(new THREE.RingGeometry(4.15, 4.3, 64), new THREE.MeshBasicMaterial({ color: '#334155' }))
    ring.rotation.x = -Math.PI / 2
    ring.position.y = 0.005
    scene.add(ring)
    const holder = new THREE.Group()
    scene.add(holder)
    stateRef.current = { renderer, scene, camera, holder, car: null }

    const fit = () => {
      const r = wrapRef.current.getBoundingClientRect()
      renderer.setSize(r.width, r.height, false)
      camera.aspect = r.width / r.height
      camera.updateProjectionMatrix()
    }
    fit()
    const ro = new ResizeObserver(fit)
    ro.observe(wrapRef.current)
    let raf = 0
    let last = performance.now()
    let a = angle
    const loop = (now) => {
      const dt = Math.min(0.1, (now - last) / 1000)
      last = now
      if (spin) a += dt * 0.35
      holder.rotation.y = a
      const st = stateRef.current
      const dist = 7.6 / st.zoom
      camera.position.set(0, 2.1 / st.zoom + 0.5, dist)
      camera.lookAt(0, 0.45, 0)
      renderer.render(scene, camera)
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
      env.dispose()
      renderer.dispose()
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // rebuild the car when the livery changes
  useEffect(() => {
    const st = stateRef.current
    if (!st) return
    st.zoom = zoom
    if (st.car) st.holder.remove(st.car)
    const car = makeCar({ color, color2, number, highlight: false })
    car.position.x = -0.2
    car.traverse((o) => {
      if (o.isMesh && !o.material.transparent) o.castShadow = true
    })
    car.userData.setTyre('soft')
    st.holder.add(car)
    st.car = car
    // the 3D model file replaces the code-built car (which stays only if the file is missing)
    dressCar(car, { color, color2 })
  }, [color, color2, number, zoom])

  return (
    <div className="showroom" ref={wrapRef} style={{ height }}>
      <canvas ref={canvasRef} />
    </div>
  )
}
