import {
  AdditiveBlending, Box3, BufferGeometry, CanvasTexture, LineBasicMaterial, LineSegments, Float32BufferAttribute, Group, MathUtils, Mesh,
  PerspectiveCamera, Points, Scene, ShaderMaterial, Vector2, Vector3, WebGLRenderer,
} from 'three'
import { MeshSurfaceSampler } from 'three/addons/math/MeshSurfaceSampler.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

// Keep the hero's baked meshes available while it is mounted. Each subsequent
// scene owns its copy so its renderer can dispose it independently.
const heroGeometry = new Map()

async function bakeGeometry(path, tiltX, signal) {
  const response = await fetch(path, { signal })
  if (!response.ok) throw new Error(`Could not load ${path}`)

  const { scene } = await new GLTFLoader().parseAsync(await response.arrayBuffer(), '')
  scene.updateMatrixWorld(true)
  const geometries = []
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
    geometries.push(geometry)
  })
  return geometries
}

export async function loadSculpture(path, tiltX, height, material, signal, cacheForPage = false) {
  const key = `${path}:${tiltX}`
  const cached = heroGeometry.get(key)
  const geometries = cached ?? await bakeGeometry(path, tiltX, signal)
  if (cacheForPage && !signal.aborted) heroGeometry.set(key, geometries)
  const sculpture = new Group()
  for (const geometry of geometries) sculpture.add(new Mesh(cached ? geometry.clone() : geometry, material))

  sculpture.rotation.x = tiltX
  const bounds = new Box3().setFromObject(sculpture)
  const scale = height / bounds.getSize(new Vector3()).y
  sculpture.scale.setScalar(scale)
  sculpture.position.copy(bounds.getCenter(new Vector3())).multiplyScalar(-scale)
  return new Group().add(sculpture)
}

// The same moving boundary gathers the point cloud and reveals the solid surface.
const surfaceVertex = `
  attribute float edgeOpacity;
  varying float fade;
  varying vec3 local;
  varying vec3 n;
  varying vec3 eye;
  varying float altitude;
  void main() {
    vec4 world = modelMatrix * vec4(position, 1.);
    vec4 view = viewMatrix * world;
    local = position;
    altitude = world.y;
    fade = edgeOpacity;
    n = normalMatrix * normal;
    eye = -view.xyz;
    gl_Position = projectionMatrix * view;
  }`

const fragment = `
  uniform float build;
  uniform float sweep;
  uniform bool hand;
  uniform sampler2D printMap;
  varying float fade;
  varying float altitude;
  varying vec3 local;
  varying vec3 n;
  varying vec3 eye;
  void main() {
    vec3 N = normalize(n);
    vec3 V = normalize(eye);
    vec3 L = normalize(vec3(-.65, .9, .65));
    float rim = pow(1. - clamp(dot(N,V), 0., 1.), 2.3);
    float light = max(0., dot(N,L));
    float key = pow(max(dot(N, normalize(L+V)),0.), 28.);
    float side = pow(max(0.,dot(N,normalize(vec3(.95,.28,-.35)))), 2.);
    vec3 ice = vec3(.46,.93,1.);
    vec3 blue = vec3(.05,.37,1.);
    vec3 color = mix(vec3(.012,.052,.20), vec3(.14,.46,1.), light);
    color += key * vec3(.47,.59,.76) + side * vec3(.11,.41,1.);
    color += rim * mix(blue, ice, .58 + .4*N.y);

    // Fine ridges on the palm, and depth-warped sampling points on the face.
    vec2 p = hand ? (local.xz - vec2(.033,-.086)) * 9. : local.xy * .19;
    float depth = hand ? local.y * 7. : local.z * .12;
    vec2 grid = (p + vec2(.03,.12)*depth) * 34.;
    vec2 delta = fract(grid) - .5;
    float dots = 1. - smoothstep(.035, .095 + fwidth(grid.x)*.45, length(delta));
    vec2 uv = (local.xz - vec2(-.01816,-.21023)) / vec2(.1368,.18557);
    float creases = texture2D(printMap, uv).r;
    float ridges = .5 + .5*sin(195.*length(p - vec2(.36,.08)) + 3.*sin(p.y*16.));
    float scan = abs(altitude - sweep);
    float halo = exp(-scan * 3.8);
    float detail = hand ? .42*ridges + 2.1*creases : .58*dots;
    if (hand) color += ice * creases * .35;
    color += ice * detail * (.26 + .66*halo + .3*rim);
    color += blue * halo * .46 + ice * (1. - smoothstep(0.,.023,scan));
    float base = hand ? fade : smoothstep(-1.76,-.42,local.y*.46 - abs(local.x)*.085);
    float assembled = smoothstep(altitude-.45, altitude+.25, build);
    gl_FragColor = vec4(color, base * (.24 + .76 * assembled));
  }`

function surfaceCloud(mesh, uniforms, count) {
  const sampler = new MeshSurfaceSampler(mesh).build()
  const positions = new Float32Array(count * 3)
  const point = new Vector3()
  for (let i = 0; i < count; i++) {
    sampler.sample(point)
    point.toArray(positions, i * 3)
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  const material = new ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, blending: AdditiveBlending,
    vertexShader: `
      uniform float build;
      uniform float sweep;
      uniform float density;
      varying float intensity;
      void main(){
        vec4 world = modelMatrix * vec4(position, 1.);
        float seed = fract(float(gl_VertexID)*.618034);
        float drift = smoothstep(0.,2.7,world.y - build + seed*.68);
        float flare = exp(-abs(world.y - sweep)*4.);
        world.xyz += drift * vec3(sin(seed*73.+build)*1.34, seed-.45, cos(seed*38.)*1.5);
        intensity = (.10 + .64 * drift + .62*flare) * (.35+.65*seed)
          * smoothstep(-1.64,-.8,world.y);
        gl_Position = projectionMatrix * viewMatrix * world;
        gl_PointSize = density * (1. + seed*1.7 + flare);
      }`,
    fragmentShader: `
      varying float intensity;
      void main(){
        float a = 1. - smoothstep(.04,.5,length(gl_PointCoord-.5));
        gl_FragColor = vec4(.35,.76,1.,a*intensity);
      }`,
  })
  const cloud = new Points(geometry, material)
  cloud.renderOrder = 2
  mesh.add(cloud)
}

// Synthetic creases in the hand model's X/Z plane. No captured palm data.
function palmPrint() {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 704
  const ctx = canvas.getContext('2d', { alpha: false })
  ctx.scale(5.12, 7.04)
  ctx.lineCap = 'round'
  ctx.strokeStyle = 'white'
  ctx.shadowColor = 'white'
  ctx.shadowBlur = 5
  ctx.lineWidth = .9
  ctx.stroke(new Path2D(`
    M8 56 C22 51 27 61 43 57 Q54 54 57 49
    M14 72 Q27 69 39 63 Q50 57 64 63
    M65 64 C47 62 35 74 39 82 Q43 88 39 94
    M27 89 Q30 86 29 78 L33 57`))
  ctx.lineWidth = .48
  ctx.stroke(new Path2D(`
    M10 60 Q18 57 28 61 M16 77 Q22 76 29 70 L36 69 M40 64 L43 57
    M22 88 Q20 82 27 77 M17 67 L23 70 M30 80 L37 71
    M43 86 Q43 72 60 67 M48 82 Q52 75 63 73 M55 66 L68 68
    M31 56 L27 50 M41 54 L51 51 M59 60 L63 55 M12 81 L18 83`))
  const map = new CanvasTexture(canvas)
  map.flipY = false
  return map
}

// Five illustrative anchors on head.glb, projected with the model as it turns.
function facialGuides(mesh, uniforms) {
  const anchors = [
    [-.65, 1.63, 1.88], [.65, 1.63, 1.88], [0, 1.04, 2.57],
    [-.4, .47, 2.16], [.4, .47, 2.16],
  ]
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(anchors.flat(), 3))
  const lines = new BufferGeometry()
  const bracket = [2.09, 2.27].flatMap(y => [anchors[0], anchors[1]].map(([x,,z]) => [x,y,z]))
  lines.setAttribute('position', new Float32BufferAttribute([...anchors, ...bracket].flat(), 3))
  lines.setIndex([0,1, 0,2, 1,2, 2,3, 2,4, 3,4, 0,3, 1,4, 5,6, 5,7, 6,8])
  const outline = new LineSegments(lines, new LineBasicMaterial({
    color: 0x9af6ff, transparent: true, depthTest: false, depthWrite: false,
  }))
  const dots = new Points(geometry, new ShaderMaterial({
    uniforms, transparent: true, depthTest: false, depthWrite: false,
    vertexShader: `
      uniform float density;
      uniform float clock;
      void main(){
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
        gl_PointSize = density * (12. + 2. * sin(clock * 3.));
      }`,
    fragmentShader: `
      uniform float build;
      void main(){
        float r = length(gl_PointCoord - .5);
        float core = 1. - smoothstep(.17,.24,r);
        vec3 color = mix(vec3(.06,.49,1.), vec3(1.),core);
        gl_FragColor = vec4(color, (1. - smoothstep(.22,.5,r)) * smoothstep(-.1,1.,build));
      }`,
  }))
  outline.renderOrder = 3
  dots.renderOrder = 4
  mesh.add(outline, dots)
  return outline
}

export function mountBiometricScene(canvas, onReady) {
  let renderer
  try {
    renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true })
  } catch {
    onReady(false)
    return { dispose() {}, pause() {} }
  }

  const viewport = canvas.parentElement
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
  const hoverPointer = window.matchMedia('(hover: hover) and (pointer: fine)')
  const controller = new AbortController()
  const scene = new Scene()
  const camera = new PerspectiveCamera(33, 1, 0.1, 50)
  const pointer = new Vector2()
  const easedPointer = new Vector2()
  const uniforms = {
    build: { value: 3 }, sweep: { value: 3 }, clock: { value: 0 }, density: { value: 0 },
  }
  const printMap = palmPrint()
  let guides
  let palm
  let face
  let frame = 0
  let last = 0
  let elapsed = 0
  let drawn = false
  let visible = true
  let paused = false
  let lost = false
  let disposed = false
  let scroll = 0

  function paint(time) {
    frame = 0
    if (!palm || !face || !visible || document.hidden || lost || disposed) return
    const still = reducedMotion.matches
    const dt = last ? Math.min((time - last) / 1000, .06) : 0
    last = time
    if (!paused && !still) elapsed += dt
    const t = still ? 2.7 : elapsed
    const settle = Math.max(0, 1 - t / 2.6) ** 3
    if (!paused) easedPointer.lerp(pointer, 1 - Math.exp(-dt * 8))
    const x = still ? 0 : easedPointer.x
    const y = still ? 0 : easedPointer.y
    const offset = still ? 0 : scroll
    palm.position.set(-1.32 - offset*.16, .05 + Math.sin(t*.93)*.065 - settle*.32, .34)
    palm.rotation.set(-.12 + y*.24, -.19 - settle*.72 + x*.36 + Math.sin(t*.57)*.08, .10 + offset*.16)
    face.position.set(1.03 + offset*.2, .13 + Math.cos(t*.87)*.055 + offset*.26, -.12)
    face.rotation.set(.025 + y*.16, -.14 + settle*.52 + x*.32 + Math.sin(t*.67)*.095, .025)
    guides.material.opacity = MathUtils.smoothstep(t, 1.1, 1.9) * (.79 + .17 * Math.sin(t*3))
    uniforms.clock.value = t
    uniforms.build.value = -2.65 + Math.min(t/2.35, 1)*5.7
    uniforms.sweep.value = still ? -3 : -2.25 + (t % 6.4)*1.75
    renderer.render(scene, camera)
    if (!drawn) {
      drawn = true
      onReady(true)
    }
    if (!still && !paused) wake()
  }

  function wake() {
    if (!frame && !disposed && visible && !lost && uniforms.density.value && palm && face && !document.hidden) frame = requestAnimationFrame(paint)
  }

  function resize() {
    const { clientWidth, clientHeight } = viewport
    if (!clientWidth || !clientHeight) return
    uniforms.density.value = Math.min(window.devicePixelRatio, hoverPointer.matches ? 1.65 : 1.35)
    renderer.setDrawingBufferSize(clientWidth, clientHeight, uniforms.density.value)
    camera.aspect = clientWidth / clientHeight
    camera.position.z = Math.max(7.45, 10.35 / camera.aspect)
    camera.updateProjectionMatrix()
    wake()
  }

  function move(event) {
    if (reducedMotion.matches || !hoverPointer.matches || paused) return
    const rect = viewport.getBoundingClientRect()
    pointer.set((event.clientX - rect.left) / rect.width - .5, (event.clientY - rect.top) / rect.height - .5)
  }

  const options = { signal: controller.signal }
  const resizeObserver = new ResizeObserver(resize)
  const intersection = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting
    wake()
  })
  resizeObserver.observe(viewport)
  intersection.observe(viewport)
  viewport.addEventListener('pointermove', move, options)
  viewport.addEventListener('pointerleave', () => pointer.set(0, 0), options)
  window.addEventListener('scroll', () => {
    if (!paused) scroll = MathUtils.clamp(window.scrollY / window.innerHeight, 0, 1)
  }, { ...options, passive: true })
  document.addEventListener('visibilitychange', wake, options)
  reducedMotion.addEventListener('change', wake, options)
  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault()
    lost = true
    drawn = false
    onReady(false)
  }, options)
  canvas.addEventListener('webglcontextrestored', () => {
    lost = false
    wake()
  }, options)

  for (const [path, tiltX, height] of [['/art/hand.glb', Math.PI / 2, 2.8], ['/art/head.glb', 0, 3.67]]) {
    const material = new ShaderMaterial({
      uniforms: { ...uniforms, hand: { value: Boolean(tiltX) }, printMap: { value: printMap } },
      vertexShader: surfaceVertex, fragmentShader: fragment, transparent: true,
    })
    void loadSculpture(path, tiltX, height, material, controller.signal, true).then(sculpture => {
      if (disposed) {
        sculpture.traverse(object => object.geometry?.dispose())
        material.dispose()
        return
      }
      for (const mesh of sculpture.children[0].children) {
        if (!tiltX) guides = facialGuides(mesh, uniforms)
        mesh.renderOrder = tiltX ? 1 : 0
        surfaceCloud(mesh, uniforms, hoverPointer.matches ? 13500 : 6200)
      }
      scene.add(sculpture)
      if (tiltX) palm = sculpture
      else face = sculpture
      if (palm && face) wake()
    }).catch(() => {
      material.dispose()
      if (!disposed) onReady(false)
    })
  }

  function dispose() {
    disposed = true
    controller.abort()
    cancelAnimationFrame(frame)
    resizeObserver.disconnect()
    intersection.disconnect()
    scene.traverse(object => {
      object.geometry?.dispose()
      object.material?.dispose()
    })
    heroGeometry.clear()
    printMap.dispose()
    renderer.dispose()
  }
  return { dispose, pause(value) { paused = value; wake() } }
}
