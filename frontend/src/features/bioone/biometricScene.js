import {
  ACESFilmicToneMapping, AmbientLight, Box3, DirectionalLight, Float32BufferAttribute,
  Group, MathUtils, Mesh, MeshPhysicalMaterial, PerspectiveCamera, PMREMGenerator,
  Scene, Vector2, Vector3, WebGLRenderer,
} from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

const duration = 4400

export async function loadSculpture(path, tiltX, height, material, signal) {
  const response = await fetch(path, { signal })
  if (!response.ok) throw new Error(`Could not load ${path}`)

  const { scene } = await new GLTFLoader().parseAsync(await response.arrayBuffer(), '')
  scene.updateMatrixWorld(true)
  const sculpture = new Group()
  scene.traverse((object) => {
    if (!object.isMesh) return

    const geometry = object.geometry
    if (object.isSkinnedMesh) {
      // Bake the hand's authored pose so the scene only animates the whole model.
      const positions = geometry.getAttribute('position')
      const vertex = new Vector3()
      const posedPositions = new Float32Array(positions.count * 3)
      for (let index = 0; index < positions.count; index += 1) {
        object.getVertexPosition(index, vertex).applyMatrix4(object.matrixWorld)
        vertex.toArray(posedPositions, index * 3)
      }
      positions.array.set(posedPositions)
      geometry.computeVertexNormals()
      geometry.deleteAttribute('skinIndex')
      geometry.deleteAttribute('skinWeight')
    } else {
      geometry.applyMatrix4(object.matrixWorld)
    }
    geometry.computeBoundingSphere()
    geometry.computeBoundingBox()
    const { min, max } = geometry.boundingBox
    const positions = geometry.getAttribute('position')
    const edgeOpacity = new Float32Array(positions.count)
    for (let index = 0; index < positions.count; index += 1) {
      const relativeHeight = tiltX
        ? (max.z - positions.getZ(index)) / (max.z - min.z)
        : (positions.getY(index) - min.y) / (max.y - min.y)
      edgeOpacity[index] = MathUtils.smoothstep(relativeHeight, 0, tiltX ? 0.13 : 0.27)
    }
    geometry.setAttribute('edgeOpacity', new Float32BufferAttribute(edgeOpacity, 1))
    object.material.dispose()
    sculpture.add(new Mesh(geometry, material))
  })

  sculpture.rotation.x = tiltX
  const bounds = new Box3().setFromObject(sculpture)
  const scale = height / bounds.getSize(new Vector3()).y
  sculpture.scale.setScalar(scale)
  sculpture.position.copy(bounds.getCenter(new Vector3())).multiplyScalar(-scale)
  return new Group().add(sculpture)
}

export function mountBiometricScene(canvas, onReady) {
  let renderer
  try {
    renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true })
  } catch {
    onReady(false)
    return () => {}
  }

  const viewport = canvas.parentElement
  renderer.toneMapping = ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.04
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
  const hoverPointer = window.matchMedia('(hover: hover) and (pointer: fine)')
  const controller = new AbortController()
  const scene = new Scene()
  const camera = new PerspectiveCamera(33, 1, 0.1, 50)
  const pointer = new Vector2()
  const easedPointer = new Vector2()
  const scanHeight = { value: -3 }
  const scanStrength = { value: 0 }
  const material = new MeshPhysicalMaterial({
    color: '#568ada', metalness: 0.43, roughness: 0.36, clearcoat: 0.55,
    clearcoatRoughness: 0.32, envMapIntensity: 0.85, transparent: true,
  })

  material.onBeforeCompile = (shader) => {
    shader.uniforms.uScanHeight = scanHeight
    shader.uniforms.uScanStrength = scanStrength
    shader.vertexShader = `attribute float edgeOpacity;\nvarying float vEdgeOpacity;\nvarying float vSceneHeight;\n${shader.vertexShader}`.replace(
      '#include <project_vertex>',
      '#include <project_vertex>\nvSceneHeight = (modelMatrix * vec4(transformed, 1.0)).y;\nvEdgeOpacity = edgeOpacity;',
    )
    shader.fragmentShader = `varying float vEdgeOpacity;\nvarying float vSceneHeight;\nuniform float uScanHeight;\nuniform float uScanStrength;\n${shader.fragmentShader}`.replace(
      '#include <opaque_fragment>',
      `float edge = abs(vSceneHeight - uScanHeight);
      float scan = 1.0 - smoothstep(0.0, 0.075, edge);
      outgoingLight += vec3(0.14, 0.62, 1.0) * scan * uScanStrength;
      diffuseColor.a *= vEdgeOpacity;
      #include <opaque_fragment>`,
    )
  }

  const pmrem = new PMREMGenerator(renderer)
  const room = new RoomEnvironment()
  const environment = pmrem.fromScene(room, 0.06)
  room.dispose()
  pmrem.dispose()
  scene.environment = environment.texture

  const key = new DirectionalLight('#d9f0ff', 2.3)
  key.position.set(-3, 5, 5)
  const rim = new DirectionalLight('#4b8dff', 2.8)
  rim.position.set(4, 1, -3)
  scene.add(key, rim, new AmbientLight('#82a6f1', 0.5))

  let palm
  let face
  let frame = 0
  let start
  let drawn = false
  let visible = true
  let disposed = false

  function paint(time) {
    frame = 0
    if (!palm || !face || !visible || document.hidden) return
    start ??= time
    const progress = reducedMotion.matches ? 1 : Math.min((time - start) / duration, 1)
    const lift = Math.sin(progress * Math.PI)
    const settle = (1 - progress) ** 3
    easedPointer.lerp(pointer, 0.12)
    const { x, y } = easedPointer
    palm.position.set(-1.17, -0.10 + lift * 0.16 - settle * 0.21, 0.18)
    palm.rotation.set(-0.12 + y * 0.12, -0.44 - settle * 0.48 + x * 0.22, 0.08 - settle * 0.13)
    face.position.set(1.04, 0.43 + lift * 0.12 + settle * 0.18, -0.17)
    face.rotation.set(0.02 + y * 0.08, -0.26 + settle * 0.65 + x * 0.27, 0.025)
    scanHeight.value = -2.3 + progress * 4.6
    scanStrength.value = lift * 2
    renderer.render(scene, camera)
    if (!drawn) {
      drawn = true
      onReady(true)
    }
    if (progress < 1 || easedPointer.distanceToSquared(pointer) > 0.00001) wake()
  }

  function wake() {
    if (!frame && !disposed && visible && palm && face && !document.hidden) frame = requestAnimationFrame(paint)
  }

  function resize() {
    const { clientWidth, clientHeight } = viewport
    if (!clientWidth || !clientHeight) return
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, hoverPointer.matches ? 1.65 : 1.35))
    renderer.setSize(clientWidth, clientHeight, false)
    camera.aspect = clientWidth / clientHeight
    camera.position.z = Math.max(8.15, 8.1 / camera.aspect)
    camera.zoom = Number(getComputedStyle(viewport).getPropertyValue('--intro-camera-zoom')) || 1
    camera.updateProjectionMatrix()
    wake()
  }

  function move(event) {
    if (reducedMotion.matches || !hoverPointer.matches) return
    const rect = viewport.getBoundingClientRect()
    pointer.set((event.clientX - rect.left) / rect.width - 0.5, (event.clientY - rect.top) / rect.height - 0.5)
    wake()
  }

  function resetPointer() {
    pointer.set(0, 0)
    wake()
  }

  function restorePoster(event) {
    event.preventDefault()
    drawn = false
    onReady(false)
  }

  function restoreCanvas() {
    wake()
  }

  const resizeObserver = new ResizeObserver(resize)
  const intersection = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting
    wake()
  })
  resizeObserver.observe(viewport)
  intersection.observe(viewport)
  viewport.addEventListener('pointermove', move)
  viewport.addEventListener('pointerleave', resetPointer)
  document.addEventListener('visibilitychange', wake)
  reducedMotion.addEventListener('change', resetPointer)
  canvas.addEventListener('webglcontextlost', restorePoster)
  canvas.addEventListener('webglcontextrestored', restoreCanvas)

  for (const [path, tiltX, height] of [['/art/hand.glb', Math.PI / 2, 2.3], ['/art/head.glb', 0, 2.65]]) {
    void loadSculpture(path, tiltX, height, material, controller.signal).then((sculpture) => {
      if (disposed) {
        sculpture.traverse((object) => object.geometry?.dispose())
        return
      }
      scene.add(sculpture)
      if (tiltX) palm = sculpture
      else face = sculpture
      if (palm && face) resize()
    }).catch(() => {
      if (!disposed) onReady(false)
    })
  }

  return () => {
    disposed = true
    controller.abort()
    cancelAnimationFrame(frame)
    resizeObserver.disconnect()
    intersection.disconnect()
    viewport.removeEventListener('pointermove', move)
    viewport.removeEventListener('pointerleave', resetPointer)
    document.removeEventListener('visibilitychange', wake)
    reducedMotion.removeEventListener('change', resetPointer)
    canvas.removeEventListener('webglcontextlost', restorePoster)
    canvas.removeEventListener('webglcontextrestored', restoreCanvas)
    scene.traverse((object) => object.geometry?.dispose())
    material.dispose()
    environment.dispose()
    renderer.dispose()
  }
}
