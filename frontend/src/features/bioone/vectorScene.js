import {
  AdditiveBlending, BufferAttribute, BufferGeometry, CanvasTexture, CircleGeometry, CubicBezierCurve3,
  Float32BufferAttribute, Group, Line, LineBasicMaterial, Mesh, MeshBasicMaterial, PerspectiveCamera,
  Points, PointsMaterial, RingGeometry, Scene, ShaderMaterial, Vector3, WebGLRenderer,
} from 'three'
import { loadSculpture } from './biometricScene.js'

// One looping story, in seconds: 0 look, 1 turn into numbers, 2 let the picture go, 3 compare next time.
// Stage 4 is the last moment of the loop, when the new numbers are close enough to the stored ones.
const stageStarts = [0, 3.4, 6.6, 9.8, 12.2]
const loopLength = 13.6
const fov = 30
const cloudSize = 1.7
const pointCount = 1500

const layouts = {
  wide: {
    half: [5.7, 2.95], dir: [1, 0], scale: 1,
    palm: [-4.05, 1.12], face: [-4.05, -1.22], hub: [0, -0.05],
    palmVector: [4.05, 1.12], faceVector: [4.05, -1.22],
  },
  tall: {
    half: [3.05, 4.05], dir: [0, -1], scale: 0.86,
    palm: [-1.45, 2.85], face: [1.45, 2.85], hub: [0, 0.4],
    palmVector: [-1.45, -2.55], faceVector: [1.45, -2.55],
  },
}

const cloudVertex = `
  uniform vec3 uHub; uniform float uFly; uniform float uAlpha; uniform float uScan; uniform float uPx;
  attribute float aSeed;
  varying float vAlpha; varying float vHot;
  void main() {
    vec3 world = (modelMatrix * vec4(position, 1.0)).xyz;
    float t = clamp((uFly - aSeed * 0.55) / 0.45, 0.0, 1.0);
    float e = t * t * (3.0 - 2.0 * t);
    vec3 bend = mix(world, uHub, 0.5) + vec3((aSeed - 0.5) * 1.4, (0.5 - aSeed) * 1.1, (aSeed - 0.5) * 0.8);
    vec3 p = mix(mix(world, bend, e), mix(bend, uHub, e), e);
    float scan = 1.0 - smoothstep(0.0, 0.2, abs(world.y - uScan));
    vHot = scan;
    vAlpha = uAlpha * (1.0 - smoothstep(0.86, 1.0, t));
    vec4 view = viewMatrix * vec4(p, 1.0);
    gl_PointSize = uPx * (0.9 + scan * 1.5) * (1.0 - 0.45 * e) / -view.z;
    gl_Position = projectionMatrix * view;
  }`

const cloudFragment = `
  varying float vAlpha; varying float vHot;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    if (d > 0.5) discard;
    vec3 colour = mix(vec3(0.27, 0.52, 1.0), vec3(0.78, 0.9, 1.0), vHot);
    gl_FragColor = vec4(colour, smoothstep(0.5, 0.1, d) * vAlpha);
  }`

function seeded(seed) {
  let state = seed
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let value = Math.imul(state ^ (state >>> 15), 1 | state)
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296
  }
}

async function loadCloud(path, tiltX, seed, signal) {
  const root = await loadSculpture(path, tiltX, cloudSize, new MeshBasicMaterial(), signal)
  root.updateMatrixWorld(true)
  const vertices = []
  const vertex = new Vector3()
  root.traverse((object) => {
    if (!object.isMesh) return
    const positions = object.geometry.getAttribute('position')
    for (let index = 0; index < positions.count; index += 1) {
      vertices.push(vertex.fromBufferAttribute(positions, index).applyMatrix4(object.matrixWorld).toArray())
    }
    object.geometry.dispose()
  })

  const random = seeded(seed)
  const step = vertices.length / pointCount
  const positions = new Float32Array(pointCount * 3)
  const seeds = new Float32Array(pointCount)
  for (let index = 0; index < pointCount; index += 1) {
    const source = vertices[Math.min(vertices.length - 1, Math.floor((index + random()) * step))]
    positions.set(source, index * 3)
    seeds[index] = random()
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(positions, 3))
  geometry.setAttribute('aSeed', new BufferAttribute(seeds, 1))
  return geometry
}

function glowTexture() {
  const size = 128
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const context = canvas.getContext('2d')
  const gradient = context.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2)
  gradient.addColorStop(0, 'rgba(90,150,255,0.85)')
  gradient.addColorStop(0.45, 'rgba(60,120,255,0.28)')
  gradient.addColorStop(1, 'rgba(60,120,255,0)')
  context.fillStyle = gradient
  context.fillRect(0, 0, size, size)
  return new CanvasTexture(canvas)
}

const ease = (value) => value * value * (3 - 2 * value)
const clamp01 = (value) => Math.min(1, Math.max(0, value))
const ramp = (time, from, to) => ease(clamp01((time - from) / (to - from)))

export function mountVectorScene(canvas, handlers) {
  let renderer
  try {
    renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true })
  } catch {
    handlers.onReady(false)
    return () => {}
  }

  const viewport = canvas.parentElement
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
  const controller = new AbortController()
  const scene = new Scene()
  const camera = new PerspectiveCamera(fov, 1, 0.1, 60)
  const tan = Math.tan((fov * Math.PI) / 360)

  const cloudMaterials = [0, 1].map(() => new ShaderMaterial({
    uniforms: {
      uHub: { value: new Vector3() }, uFly: { value: 0 }, uAlpha: { value: 0 },
      uScan: { value: -9 }, uPx: { value: 40 },
    },
    vertexShader: cloudVertex,
    fragmentShader: cloudFragment,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
  }))
  const clouds = [new Group(), new Group()]
  scene.add(...clouds)

  const hub = new Group()
  const core = new Mesh(new CircleGeometry(0.5, 64), new MeshBasicMaterial({ color: '#081330' }))
  const rim = new Mesh(new RingGeometry(0.5, 0.535, 96), new MeshBasicMaterial({ color: '#5b9bff' }))
  const arc = new Mesh(new RingGeometry(0.64, 0.67, 64, 1, 0, Math.PI * 1.15), new MeshBasicMaterial({ color: '#9cc4ff', transparent: true }))
  const glowMap = glowTexture()
  const glow = new Mesh(new CircleGeometry(1.35, 48), new MeshBasicMaterial({
    map: glowMap, transparent: true, depthWrite: false, blending: AdditiveBlending,
  }))
  glow.position.z = -0.05
  hub.add(glow, core, rim, arc)
  scene.add(hub)

  const flowDots = new Float32BufferAttribute(new Float32Array(4 * 6 * 3), 3)
  const dotsGeometry = new BufferGeometry()
  dotsGeometry.setAttribute('position', flowDots)
  const dotsMaterial = new PointsMaterial({
    color: '#a9ccff', size: 0.09, transparent: true, depthWrite: false, blending: AdditiveBlending,
  })
  scene.add(new Points(dotsGeometry, dotsMaterial))

  const lineMaterial = new LineBasicMaterial({ color: '#5b8be0', transparent: true, opacity: 0.85 })
  const lines = []
  let curves = []
  let current = layouts.wide
  let anchors = {}
  let vertical = false
  let stage = -1
  let loaded = 0
  let frame = 0
  let startedAt
  let drawn = false
  let visible = true
  let disposed = false

  function place() {
    const point = (pair) => new Vector3(pair[0], pair[1], 0)
    const [dx, dy] = current.dir
    const reach = vertical ? 1.5 : 2.1
    const edge = 0.56
    const hubPosition = point(current.hub)
    const make = (from, to, outbound) => {
      const start = point(from)
      const end = point(to)
      if (outbound) start.set(start.x + dx * edge, start.y + dy * edge, 0)
      else end.set(end.x - dx * edge, end.y - dy * edge, 0)
      return new CubicBezierCurve3(
        start,
        new Vector3(start.x + dx * reach, start.y + dy * reach, 0),
        new Vector3(end.x - dx * reach, end.y - dy * reach, 0),
        end,
      )
    }
    const sourceStart = (from) => {
      const start = point(from)
      start.set(start.x + dx * 0.95 * current.scale, start.y + dy * 0.95 * current.scale + (vertical ? 0.2 : 0), 0)
      return start
    }
    curves = [
      new CubicBezierCurve3(sourceStart(current.palm), sourceStart(current.palm).add(new Vector3(dx * reach, dy * reach, 0)),
        hubPosition.clone().sub(new Vector3(dx * (reach + edge), dy * (reach + edge), 0)), hubPosition.clone().sub(new Vector3(dx * edge, dy * edge, 0))),
      new CubicBezierCurve3(sourceStart(current.face), sourceStart(current.face).add(new Vector3(dx * reach, dy * reach, 0)),
        hubPosition.clone().sub(new Vector3(dx * (reach + edge), dy * (reach + edge), 0)), hubPosition.clone().sub(new Vector3(dx * edge, dy * edge, 0))),
      make(current.hub, vertical ? [current.palmVector[0], current.palmVector[1] + 0.55] : [current.palmVector[0] - 1.35, current.palmVector[1]], true),
      make(current.hub, vertical ? [current.faceVector[0], current.faceVector[1] + 0.55] : [current.faceVector[0] - 1.35, current.faceVector[1]], true),
    ]
    for (const line of lines) {
      scene.remove(line)
      line.geometry.dispose()
    }
    lines.length = 0
    for (const curve of curves) {
      const line = new Line(new BufferGeometry().setFromPoints(curve.getPoints(48)), lineMaterial)
      line.position.z = -0.1
      scene.add(line)
      lines.push(line)
    }
    hub.position.copy(hubPosition)
    clouds[0].position.set(current.palm[0], current.palm[1] + (vertical ? 0 : 0.02), 0)
    clouds[1].position.set(current.face[0], current.face[1], 0)
    for (const cloud of clouds) cloud.scale.setScalar(current.scale)
    for (const material of cloudMaterials) material.uniforms.uHub.value.copy(hubPosition)
  }

  function project() {
    const toPercent = (x, y) => {
      const vector = new Vector3(x, y, 0).project(camera)
      return [(vector.x * 0.5 + 0.5) * 100, (-vector.y * 0.5 + 0.5) * 100]
    }
    const labelDrop = (cloudScale) => (cloudSize * cloudScale) / 2 + 0.38
    anchors = {
      palm: toPercent(current.palm[0], current.palm[1] - labelDrop(current.scale)),
      face: toPercent(current.face[0], current.face[1] - labelDrop(current.scale)),
      hub: toPercent(current.hub[0], current.hub[1]),
      hubTag: toPercent(current.hub[0], current.hub[1] - (vertical ? 1.15 : 1.05)),
      palmVector: toPercent(current.palmVector[0], current.palmVector[1]),
      faceVector: toPercent(current.faceVector[0], current.faceVector[1]),
      palmGone: toPercent(current.palm[0], current.palm[1] + (vertical ? 0.1 : 0)),
      faceGone: toPercent(current.face[0], current.face[1] + (vertical ? 0.1 : 0)),
    }
    handlers.onLayout({ vertical, anchors })
  }

  function resize() {
    const { clientWidth, clientHeight } = viewport
    if (!clientWidth || !clientHeight) return
    const aspect = clientWidth / clientHeight
    vertical = aspect < 1
    current = vertical ? layouts.tall : layouts.wide
    renderer.setDrawingBufferSize(clientWidth, clientHeight, Math.min(window.devicePixelRatio, 1.75))
    camera.aspect = aspect
    camera.position.z = Math.max(current.half[1] / tan, current.half[0] / (tan * aspect))
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld(true)
    const pixelRatio = renderer.getPixelRatio()
    for (const material of cloudMaterials) material.uniforms.uPx.value = (0.05 * clientHeight * pixelRatio) / (2 * tan)
    dotsMaterial.size = 0.09
    place()
    project()
    wake()
  }

  function stageAt(time) {
    let index = 0
    for (let i = 0; i < stageStarts.length; i += 1) if (time >= stageStarts[i]) index = i
    return index
  }

  const point = new Vector3()
  function setDots(time) {
    const flowIn = clamp01(Math.min(ramp(time, 0.9, 1.6), 1 - ramp(time, 6.2, 6.6))) +
      clamp01(Math.min(ramp(time, 10.4, 10.9), 1 - ramp(time, 12.5, 13.2)))
    const flowOut = clamp01(Math.min(ramp(time, 6.4, 6.9), 1 - ramp(time, 9.0, 9.6)))
    dotsMaterial.opacity = Math.max(flowIn, flowOut)
    const array = flowDots.array
    let write = 0
    for (let curveIndex = 0; curveIndex < curves.length; curveIndex += 1) {
      const outgoing = curveIndex > 1
      for (let dot = 0; dot < 6; dot += 1) {
        const progress = ((time * 0.34 + dot / 6) % 1)
        curves[curveIndex].getPoint(progress, point)
        const live = outgoing ? flowOut : flowIn
        array[write] = point.x
        array[write + 1] = point.y
        array[write + 2] = live > 0.02 ? 0.05 : 99
        write += 3
      }
    }
    flowDots.needsUpdate = true
  }

  function update(time) {
    const reduced = reducedMotion.matches
    const t = reduced ? 8 : time
    const nextStage = stageAt(t)
    if (nextStage !== stage) {
      stage = nextStage
      handlers.onStage(stage)
    }

    const first = t < stageStarts[3]
    const fly = first ? ramp(t, 3.7, 5.9) : ramp(t, 10.6, 12.1)
    const alpha = first ? ramp(t, 0, 0.9) : ramp(t, stageStarts[3], stageStarts[3] + 0.6)
    const sweep = first ? clamp01((t - 0.7) / 2.4) : clamp01((t - 9.9) / 0.65)
    const scanSpan = cloudSize * current.scale * 0.5 + 0.1
    for (let index = 0; index < 2; index += 1) {
      const uniforms = cloudMaterials[index].uniforms
      uniforms.uFly.value = reduced ? 1 : fly
      uniforms.uAlpha.value = reduced ? 0 : alpha
      const centre = clouds[index].position.y
      uniforms.uScan.value = sweep > 0 && sweep < 1 && fly === 0
        ? centre - scanSpan + sweep * scanSpan * 2 : -99
      clouds[index].rotation.y = reduced ? -0.25 : Math.sin(time * 0.7 + index * 1.7) * 0.5
    }

    const absorbing = reduced ? 0 : Math.sin(Math.PI * clamp01((fly - 0.2) / 0.8))
    const matching = reduced ? 0 : ramp(t, stageStarts[4], stageStarts[4] + 0.4) * (1 - ramp(t, loopLength - 0.4, loopLength))
    hub.scale.setScalar(1 + absorbing * 0.14 + matching * 0.08)
    glow.material.opacity = 0.55 + absorbing * 0.45 + matching * 0.4
    arc.rotation.z = -time * (0.7 + absorbing * 2.4)
    arc.material.opacity = 0.55 + absorbing * 0.45
    if (!reduced) setDots(t)
    else dotsMaterial.opacity = 0
    renderer.render(scene, camera)
    if (!drawn) {
      drawn = true
      handlers.onReady(true)
    }
  }

  function paint(timestamp) {
    frame = 0
    if (loaded < 2 || !visible || document.hidden) return
    startedAt ??= timestamp
    const elapsed = (timestamp - startedAt) / 1000
    update(elapsed % loopLength)
    if (!reducedMotion.matches) wake()
  }

  function wake() {
    if (!frame && !disposed && visible && curves.length && loaded === 2 && !document.hidden) frame = requestAnimationFrame(paint)
  }

  function restorePoster(event) {
    event.preventDefault()
    drawn = false
    handlers.onReady(false)
  }

  const resizeObserver = new ResizeObserver(resize)
  const intersection = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting
    wake()
  })
  resizeObserver.observe(viewport)
  intersection.observe(viewport)
  document.addEventListener('visibilitychange', wake)
  reducedMotion.addEventListener('change', wake)
  canvas.addEventListener('webglcontextlost', restorePoster)
  canvas.addEventListener('webglcontextrestored', wake)

  const loads = [['/art/hand.glb', Math.PI / 2, 11], ['/art/head.glb', 0, 29]].map(([path, tilt, seed], index) =>
    loadCloud(path, tilt, seed, controller.signal).then((geometry) => {
      if (disposed) {
        geometry.dispose()
        return
      }
      clouds[index].add(new Points(geometry, cloudMaterials[index]))
      loaded += 1
    }))
  void Promise.all(loads).then(() => {
    if (!disposed) wake()
  }).catch(() => {
    if (!disposed) handlers.onReady(false)
  })

  return () => {
    disposed = true
    controller.abort()
    cancelAnimationFrame(frame)
    resizeObserver.disconnect()
    intersection.disconnect()
    document.removeEventListener('visibilitychange', wake)
    reducedMotion.removeEventListener('change', wake)
    canvas.removeEventListener('webglcontextlost', restorePoster)
    canvas.removeEventListener('webglcontextrestored', wake)
    scene.traverse((object) => {
      object.geometry?.dispose()
    })
    for (const material of cloudMaterials) material.dispose()
    lineMaterial.dispose()
    dotsMaterial.dispose()
    glowMap.dispose()
    renderer.dispose()
  }
}
