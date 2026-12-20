import {
  AmbientLight, CanvasTexture, DirectionalLight, Mesh, MeshStandardMaterial, PerspectiveCamera,
  Scene, SphereGeometry, Vector3, WebGLRenderer,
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

const noiseGlsl = `
float rHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float rNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(rHash(i), rHash(i + vec2(1.0, 0.0)), f.x), mix(rHash(i + vec2(0.0, 1.0)), rHash(i + vec2(1.0, 1.0)), f.x), f.y);
}
`

// Paths are in the hand's local X/Z projection, from fingertips to wrist.
function veinMap() {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 704
  const ctx = canvas.getContext('2d', { alpha: false })
  ctx.scale(5.12, 7.04)
  ctx.lineCap = 'round'
  ctx.shadowColor = 'deepskyblue'
  ctx.shadowBlur = 9
  const vessels = [
    'M26 101 Q29 94 25 86 T26 71 Q32 66 29 58 T28 43 Q32 35 27 27 T24 10',
    'M43 101 Q39 92 44 85 T42 72 Q38 66 44 59 T47 43 Q44 36 48 28 T51 5',
    'M44 85 Q55 80 55 72 T61 57 Q66 53 65 44 T72 28 Q76 24 79 9',
    'M26 71 Q17 68 16 59 T10 47 L3 30 M55 72 Q70 74 76 66 T94 52',
  ]
  const branches = [
    'M25 86 Q17 80 18 75 T12 65 M29 58 Q22 54 16 59 M28 43 Q22 37 23 29',
    'M42 72 Q36 69 37 62 T30 53 M44 59 Q51 55 56 48 T65 44 M47 43 Q41 41 42 32',
    'M55 72 Q48 69 51 63 T49 53 M61 57 Q64 62 70 60 M44 85 Q35 86 33 79 T26 71',
    'M43 98 Q49 91 56 89 T68 80 M76 66 Q84 66 89 59 M10 47 L11 41 M72 28 L71 20',
  ]
  for (const [paths, width, color] of [[vessels, 2.1, 'royalblue'], [branches, 0.8, 'skyblue'], [vessels, 1.15, 'lightcyan']]) {
    ctx.lineWidth = width
    ctx.strokeStyle = color
    for (const path of paths) ctx.stroke(new Path2D(path))
  }
  const map = new CanvasTexture(canvas)
  map.flipY = false
  return map
}

const patterns = {
  palm: `
    vec2 uvPalm = q.xz + 0.004 * sin(q.zx * 78.0 + sin(q.xz * 45.0));
    vec3 veins = texture2D(uVeins, uvPalm).rgb;
    outgoingLight += veins * vec3(0.55, 0.96, 1.2) * (1.0 + scan);
    diffuseColor.a *= smoothstep(0.0, 0.12, 1.0 - q.z);`,
  face: `
    float level = (q.y + q.z * 0.105) * 43.0;
    float line = 1.0 - smoothstep(0.0, max(0.001, fwidth(level) * 0.86), abs(fract(level) - 0.5));
    float dots = pow(abs(cos(q.x * 205.0)), 14.0);
    outgoingLight += vec3(0.24, 0.74, 1.0) * line * (0.32 + dots + scan);
    diffuseColor.a *= smoothstep(0.435, 0.56, q.y);`,
  iris: `
    vec2 p = vLocal.xy;
    float r = length(p);
    float a = atan(p.y, p.x + 0.00001);
    vec2 axis = normalize(p + vec2(0.00001));
    float fold = rNoise(axis * 14.0 + r * 4.0);
    float band = 0.48 + 0.13 * (fold - 0.5) + 0.018 * sin(a * 29.0);
    vec2 fiber = axis * (1.0 + 0.025 * fold) + 0.009 * sin(r * 19.0 + axis * 8.0);
    float rays = rNoise(fiber * 53.0) * 0.65 + rNoise(fiber * 113.0) * 0.35;
    float crown = 1.0 - smoothstep(0.0, 0.085, abs(r - band));
    float edge = smoothstep(0.315, 0.36, r) * (1.0 - smoothstep(0.73, 0.97, r));
    vec3 pigment = mix(vec3(0.012, 0.06, 0.34), vec3(0.22, 0.87, 1.0), rays * rays + crown * 0.32);
    outgoingLight += edge * pigment * (0.4 + fold + scan);
    outgoingLight += vec3(0.18, 0.58, 1.0) * (0.5 + scan) *
      (smoothstep(0.94, 0.995, r) + 0.55 * exp(-150.0 * abs(r - 0.32)));`,
}

function makePattern(kind) {
  const box = { min: { value: new Vector3() }, size: { value: new Vector3(1, 1, 1) } }
  const veins = kind === 'palm' ? veinMap() : null

  function apply(material) {
    const previous = material.onBeforeCompile
    material.customProgramCacheKey = () => `research-${kind}` // same function text for both kinds: without this they would share one program
    material.onBeforeCompile = (shader, renderer) => {
      previous?.(shader, renderer)
      if (veins) shader.uniforms.uVeins = { value: veins }
      shader.uniforms.uBoxMin = box.min
      shader.uniforms.uBoxSize = box.size
      shader.vertexShader = `varying vec3 vLocal;\n${shader.vertexShader}`.replace(
        '#include <project_vertex>',
        '#include <project_vertex>\nvLocal = transformed;',
      )
      shader.fragmentShader = `varying vec3 vLocal;\nuniform vec3 uBoxMin;\nuniform vec3 uBoxSize;\nuniform sampler2D uVeins;\n${noiseGlsl}\n${shader.fragmentShader}`.replace(
        '#include <opaque_fragment>',
        `vec3 q = (vLocal - uBoxMin) / uBoxSize;
        float rim = pow(1.0 - max(dot(normal, normalize(vViewPosition)), 0.0), 2.5);
        outgoingLight += vec3(0.13, 0.45, 1.0) * rim;
        ${patterns[kind]}\n#include <opaque_fragment>`,
      )
    }
    return material
  }

  function fit(object) {
    const min = new Vector3(Infinity, Infinity, Infinity)
    const max = new Vector3(-Infinity, -Infinity, -Infinity)
    object.traverse((part) => {
      if (!part.geometry) return
      part.geometry.computeBoundingBox()
      min.min(part.geometry.boundingBox.min)
      max.max(part.geometry.boundingBox.max)
    })
    box.min.value.copy(min)
    box.size.value.copy(max).sub(min)
  }

  return { apply, fit, veins }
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
      const { object, element, scanner, index } = slot
      slot.start ??= time
      const progress = reducedMotion.matches ? 1 : Math.min((time - slot.start) / duration, 1)
      const lift = Math.sin(progress * Math.PI)
      const settle = (1 - progress) ** 3
      const direction = index === 1 ? -1 : 1
      object.position.y = 0.1 * lift - 0.14 * settle
      object.rotation.set(-0.12 + lift * 0.12, direction * ((index === 1 ? 0.4 : 0.16) + settle * 0.55 - lift * 0.16), -direction * 0.045)
      scanner.height.value = -1.25 + progress * 2.5
      scanner.strength.value = lift * 2.8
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
    const palm = model === 'palm'
    const iris = model === 'iris'
    const pattern = makePattern(model)
    const material = pattern.apply(slot.scanner.apply(new MeshStandardMaterial({
      color: iris ? 0x060f25 : 0x285ec2, metalness: 0.15, roughness: iris ? 0.17 : 0.38,
      transparent: !iris,
    })))
    slot.veins = pattern.veins
    slot.sculptureMaterial = material
    if (iris) {
      slot.object = new Mesh(new SphereGeometry(1, 96, 48), material)
      slot.object.scale.z = 0.48
      slot.scene.add(slot.object)
      continue
    }
    void loadSculpture(palm ? '/art/hand.glb' : '/art/head.glb', palm ? Math.PI / 2 : 0,
      palm ? 2.22 : 3.55, material, controller.signal).then((object) => {
      if (disposed) {
        object.traverse((part) => part.geometry?.dispose())
        return
      }
      // Center the head above the faded shoulders.
      if (!palm) object.children[0].position.y -= 0.83
      pattern.fit(object)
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
      slot.veins?.dispose()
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
