import {
  AmbientLight, BufferGeometry, CircleGeometry, DirectionalLight, Float32BufferAttribute, Group,
  LineBasicMaterial, LineSegments, Mesh, MeshBasicMaterial, MeshStandardMaterial, PerspectiveCamera,
  RingGeometry, Scene, TorusGeometry, WebGLRenderer,
} from 'three'
import { loadSculpture } from './biometricScene.js'

const duration = 3900

function makeScanner() {
  const height = { value: -2 }
  const strength = { value: 0 }

  function apply(material) {
    material.onBeforeCompile = (shader) => {
      shader.uniforms.uResearchHeight = height
      shader.uniforms.uResearchStrength = strength
      shader.vertexShader = `varying float vResearchY;\n${shader.vertexShader}`.replace(
        '#include <project_vertex>',
        '#include <project_vertex>\nvResearchY = (modelMatrix * vec4(transformed, 1.0)).y;',
      )
      shader.fragmentShader = `varying float vResearchY;\nuniform float uResearchHeight;\nuniform float uResearchStrength;\n${shader.fragmentShader}`.replace(
        '#include <opaque_fragment>',
        `float scan = 1.0 - smoothstep(0.0, 0.09, abs(vResearchY - uResearchHeight));
        outgoingLight += diffuseColor.rgb * scan * uResearchStrength;
        #include <opaque_fragment>`,
      )
    }
    return material
  }

  return { apply, height, strength }
}

function makeIris(scanner) {
  const iris = new Group()
  const rimMaterial = scanner.apply(new MeshStandardMaterial({
    color: '#395772', metalness: 0.38, roughness: 0.26,
  }))
  const rim = new Mesh(new TorusGeometry(0.82, 0.11, 16, 80), rimMaterial)
  const ringMaterial = scanner.apply(new MeshStandardMaterial({
    color: '#356ac5', emissive: '#163b83', emissiveIntensity: 0.4, roughness: 0.45,
  }))
  const ring = new Mesh(new RingGeometry(0.26, 0.82, 96, 10), ringMaterial)
  ring.position.z = 0.035
  const pupil = new Mesh(new CircleGeometry(0.267, 64), new MeshBasicMaterial({ color: '#060e1d' }))
  pupil.position.z = 0.055

  const fibers = []
  for (let index = 0; index < 160; index += 1) {
    const angle = (index / 160) * Math.PI * 2
    const inner = 0.27 + (1 + Math.sin(index * 6.17)) * 0.055
    const outer = 0.69 + (1 + Math.cos(index * 2.81)) * 0.055
    const mid = (inner + outer) * 0.5
    const bend = Math.sin(index * 3.28) * 0.064
    const x = Math.cos(angle + bend) * mid
    const y = Math.sin(angle + bend) * mid
    fibers.push(Math.cos(angle) * inner, Math.sin(angle) * inner, 0.066, x, y, 0.075,
      x, y, 0.075, Math.cos(angle - bend) * outer, Math.sin(angle - bend) * outer, 0.066)
  }
  const fiberGeometry = new BufferGeometry().setAttribute('position', new Float32BufferAttribute(fibers, 3))
  const fiberMaterial = scanner.apply(new LineBasicMaterial({ color: '#93c8ff', transparent: true, opacity: 0.68 }))
  const texture = new LineSegments(fiberGeometry, fiberMaterial)
  iris.add(rim, ring, pupil, texture)
  return { object: iris, texture }
}

export function mountResearchScene(canvas) {
  const grid = canvas.parentElement
  let renderer
  try {
    renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true })
  } catch {
    return () => {}
  }

  renderer.autoClear = false
  const controller = new AbortController()
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
  const slots = Array.from(grid.querySelectorAll('[data-research-model]'), (element, index) => {
    const scene = new Scene()
    const key = new DirectionalLight('#e0edff', 2.8)
    key.position.set(-2.2, 3, 4)
    const rim = new DirectionalLight('#5394ff', 2.3)
    rim.position.set(4, 1, -3)
    scene.add(key, rim, new AmbientLight('#adcaff', 0.65))
    const camera = new PerspectiveCamera(34, 1, 0.1, 30)
    return { element, index, scene, camera, scanner: makeScanner(), visible: false }
  })
  let frame = 0
  let disposed = false
  let contextLost = false

  function schedule() {
    if (!frame && !disposed && !contextLost && !document.hidden && slots.some((slot) => slot.visible && slot.object && slot.rect)) {
      frame = requestAnimationFrame(paint)
    }
  }

  function paint(time) {
    frame = 0
    if (disposed || contextLost || document.hidden) return
    renderer.setScissorTest(false)
    renderer.clear()
    renderer.setScissorTest(true)

    for (const slot of slots) {
      if (!slot.object || !slot.visible || !slot.rect) continue
      const { object, element, scanner, texture, index } = slot
      slot.start ??= time
      const progress = reducedMotion.matches ? 1 : Math.min((time - slot.start) / duration, 1)
      const lift = Math.sin(progress * Math.PI)
      const settle = (1 - progress) ** 3
      const direction = index === 1 ? -1 : 1
      object.position.y = 0.1 * lift - 0.14 * settle
      object.rotation.set(-0.12 + lift * 0.12, direction * (0.22 + settle * 0.55 - lift * 0.16), -direction * 0.08)
      scanner.height.value = -1.25 + progress * 2.5
      scanner.strength.value = lift * 2.8
      if (texture) texture.rotation.z = -settle * 0.72
      renderer.setViewport(...slot.rect)
      renderer.setScissor(...slot.rect)
      renderer.render(slot.scene, slot.camera)
      if (!element.hasAttribute('data-rendered')) element.setAttribute('data-rendered', '')
      if (progress < 1) schedule()
    }
  }

  function resize() {
    const { clientWidth: width, clientHeight: height } = grid
    if (!width || !height) return
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5))
    renderer.setSize(width, height, false)
    const bounds = grid.getBoundingClientRect()
    for (const slot of slots) {
      const rect = slot.element.getBoundingClientRect()
      if (!rect.width || !rect.height) continue
      slot.rect = [rect.left - bounds.left, height - (rect.bottom - bounds.top), rect.width, rect.height]
      slot.camera.aspect = rect.width / rect.height
      slot.camera.position.z = Math.max(4.5, 3.9 / slot.camera.aspect)
      slot.camera.updateProjectionMatrix()
    }
    schedule()
  }

  const visibility = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      const slot = slots.find(({ element }) => element === entry.target)
      slot.visible = entry.isIntersecting
    }
    schedule()
  })
  const sizing = new ResizeObserver(resize)
  sizing.observe(grid)

  function resetCanvas(event) {
    event.preventDefault()
    contextLost = true
    for (const { element } of slots) element.removeAttribute('data-rendered')
  }

  function restoreCanvas() {
    contextLost = false
    resize()
  }

  canvas.addEventListener('webglcontextlost', resetCanvas)
  canvas.addEventListener('webglcontextrestored', restoreCanvas)
  reducedMotion.addEventListener('change', schedule)
  document.addEventListener('visibilitychange', schedule)

  for (const slot of slots) {
    const model = slot.element.dataset.researchModel
    visibility.observe(slot.element)
    if (model === 'iris') {
      const { object, texture } = makeIris(slot.scanner)
      slot.object = object
      slot.texture = texture
      slot.scene.add(object)
      continue
    }
    const palm = model === 'palm'
    const material = slot.scanner.apply(new MeshStandardMaterial({ color: '#6095e3', metalness: 0.17, roughness: 0.32 }))
    slot.sculptureMaterial = material
    void loadSculpture(palm ? '/art/hand.glb' : '/art/head.glb', palm ? Math.PI / 2 : 0,
      palm ? 2.12 : 2.06, material, controller.signal).then((object) => {
      if (disposed) {
        object.traverse((part) => part.geometry?.dispose())
        return
      }
      slot.object = object
      slot.scene.add(object)
      schedule()
    }).catch(() => {
      // This card keeps its static icon if its model could not be loaded.
    })
  }
  resize()

  return () => {
    disposed = true
    controller.abort()
    cancelAnimationFrame(frame)
    sizing.disconnect()
    visibility.disconnect()
    canvas.removeEventListener('webglcontextlost', resetCanvas)
    canvas.removeEventListener('webglcontextrestored', restoreCanvas)
    reducedMotion.removeEventListener('change', schedule)
    document.removeEventListener('visibilitychange', schedule)
    for (const slot of slots) {
      slot.element.removeAttribute('data-rendered')
      const materials = new Set(slot.sculptureMaterial ? [slot.sculptureMaterial] : [])
      slot.scene.traverse((part) => {
        part.geometry?.dispose()
        if (part.material) materials.add(part.material)
      })
      for (const material of materials) material.dispose()
    }
    renderer.dispose()
  }
}
