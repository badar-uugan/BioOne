import {
  AdditiveBlending, Box3, BufferGeometry, Float32BufferAttribute, Group, MathUtils, Mesh,
  PerspectiveCamera, Points, Scene, ShaderMaterial, Vector2, Vector3, WebGLRenderer,
} from 'three'
import { MeshSurfaceSampler } from 'three/addons/math/MeshSurfaceSampler.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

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
    float contour = hand ? length(p * vec2(1.,.74)) + .048*sin(p.y*13.) + depth*.15 : p.y + depth*.22;
    float band = contour * (hand ? 45. : 36.);
    float line = 1. - smoothstep(.02, .05 + fwidth(band)*.67, abs(fract(band)-.5));
    float scan = abs(altitude - sweep);
    float halo = exp(-scan * 3.8);
    float detail = hand ? mix(dots*.5, line, 1.-smoothstep(.31,.55,length(p))) : dots;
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

// A shallow, inclined orbit passes behind the head and across the foreground.
function orbit(uniforms) {
  const positions = []
  for (let i = 0; i < 4200; i++) {
    const t = i * 2.39996
    const spread = i < 2100 ? .012 : .65 * Math.random() ** 3
    const x = 2.66 * Math.cos(t) + (Math.random() - .5) * spread
    const z = 1.32 * Math.sin(t)
    positions.push(x, -.32 + .26*x - .49*z + (Math.random() - .5)*spread, z)
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  return new Points(geometry, new ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, blending: AdditiveBlending,
    vertexShader: `
      uniform float density;
      uniform float clock;
      varying float power;
      void main(){
        vec3 p = position;
        float seed = fract(float(gl_VertexID)*.754877);
        float t = atan(p.z*2.,p.x);
        float pulse = pow(max(0.,cos(t-clock*.84)),12.);
        p.y += .08 * sin(clock + t*2.);
        power = (.52 + pulse*.85) * (.22 + seed);
        gl_PointSize = density * (1.1+seed*1.3+pulse*2.);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p,1.);
      }`,
    fragmentShader: `
      varying float power;
      void main(){
        float a = 1. - smoothstep(.0,.5,length(gl_PointCoord-.5));
        gl_FragColor = vec4(.20,.57,1.,a*power);
      }`,
  }))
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
    build: { value: 3 }, sweep: { value: 3 }, clock: { value: 0 }, density: { value: 1 },
  }
  const trail = orbit(uniforms)
  trail.renderOrder = 3
  scene.add(trail)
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
    palm.position.set(-1.12 - offset*.28, -.12 + Math.sin(t*.93)*.065 - settle*.32, .34)
    palm.rotation.set(-.12 + y*.24, -.28 - settle*.72 + x*.52 + Math.sin(t*.57)*.12, .10 + offset*.16)
    face.position.set(.78 + offset*.34, .02 + Math.cos(t*.87)*.055 + offset*.26, -.12)
    face.rotation.set(.025 + y*.16, -.50 + settle*.77 + x*.48 + Math.sin(t*.67)*.17, .025)
    trail.rotation.set(y*.15, x*.24, .04 + offset*.26)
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
    if (!frame && !disposed && visible && !lost && palm && face && !document.hidden) frame = requestAnimationFrame(paint)
  }

  function resize() {
    const { clientWidth, clientHeight } = viewport
    if (!clientWidth || !clientHeight) return
    uniforms.density.value = Math.min(window.devicePixelRatio, hoverPointer.matches ? 1.65 : 1.35)
    renderer.setPixelRatio(uniforms.density.value)
    renderer.setSize(clientWidth, clientHeight, false)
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
      uniforms: { ...uniforms, hand: { value: Boolean(tiltX) } },
      vertexShader: surfaceVertex, fragmentShader: fragment, transparent: true,
    })
    void loadSculpture(path, tiltX, height, material, controller.signal).then(sculpture => {
      if (disposed) {
        sculpture.traverse(object => object.geometry?.dispose())
        material.dispose()
        return
      }
      for (const mesh of sculpture.children[0].children) {
        mesh.renderOrder = tiltX ? 1 : 0
        surfaceCloud(mesh, uniforms, hoverPointer.matches ? 13500 : 6200)
      }
      scene.add(sculpture)
      if (tiltX) palm = sculpture
      else face = sculpture
      if (palm && face) resize()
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
    renderer.dispose()
  }
  return { dispose, pause(value) { paused = value; wake() } }
}
