import type { Cast } from '../signs/caster'

const VERTEX = `#version 300 es
uniform vec2 uCenter, uExtent;
out vec2 vPos;
void main() {
  vec2 corner = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0;
  vPos = corner;
  gl_Position = vec4(uCenter + corner * uExtent, 0.0, 1.0);
}`

const FRAGMENT = `#version 300 es
precision highp float;
in vec2 vPos;
uniform float uTime, uPower, uSeed;
out vec4 color;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x),
             mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) { v += a * noise(p); p = p * 2.03 + 17.0; a *= 0.5; }
  return v;
}

void main() {
  // The palm sits at (0, -0.45); flames rise towards y = 1.
  vec2 p = vPos + vec2(0.0, 0.45);
  float t = uTime * 1.6 + uSeed;
  float rise = clamp(p.y / 1.35, 0.0, 1.0);
  float warp = fbm(vec2(p.x * 2.6 + uSeed, p.y * 1.9 - t)) - 0.47;
  p.x += warp * (0.25 + rise * 1.1);
  float width = mix(0.52, 0.06, pow(rise, 0.8));
  float body = 1.0 - length(vec2(p.x / width, min(p.y, 0.0) / 0.42));
  float licks = fbm(vec2(p.x * 4.2, p.y * 2.7 - t * 1.7) + uSeed);
  float heat = body + (licks - 0.45) * 1.5 - rise * 0.75;
  heat = smoothstep(0.0, 0.95, heat) * uPower;
  // Fade before the quad edge, so no hard border can show.
  vec2 edge = smoothstep(1.0, 0.75, abs(vPos));
  heat *= edge.x * edge.y;
  vec3 fire = mix(vec3(0.75, 0.08, 0.01), vec3(1.0, 0.45, 0.05), smoothstep(0.1, 0.5, heat));
  fire = mix(fire, vec3(1.0, 0.93, 0.62), smoothstep(0.6, 1.1, heat));
  // Premultiplied, with low alpha: the flame adds light instead of hiding the hand.
  color = vec4(fire * heat, heat * 0.35) * 0.8;
}`

const FADE_IN_PER_S = 5
const FADE_OUT_PER_S = 3.5
/** Tracking is slower than the screen, so flames glide to each new position. */
const GLIDE_S = 0.05

interface Flame {
  target: Cast
  x: number
  y: number
  size: number
  power: number
  seed: number
}

export class FlameRenderer {
  private readonly gl: WebGL2RenderingContext
  private readonly uniforms: Record<'uCenter' | 'uExtent' | 'uTime' | 'uPower' | 'uSeed', WebGLUniformLocation | null>
  private readonly flames = new Map<string, Flame>()
  private lastTime = 0

  constructor(canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl2', { premultipliedAlpha: true, antialias: false })
    if (!gl) throw new Error('This browser does not support WebGL 2, which the effects need.')
    this.gl = gl
    const program = createProgram(gl)
    gl.useProgram(program)
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    const find = (name: string) => gl.getUniformLocation(program, name)
    this.uniforms = {
      uCenter: find('uCenter'),
      uExtent: find('uExtent'),
      uTime: find('uTime'),
      uPower: find('uPower'),
      uSeed: find('uSeed'),
    }
  }

  render(casts: readonly Cast[], width: number, height: number, now: number) {
    const { gl, uniforms: u, flames } = this
    const time = now / 1000
    const dt = Math.min(time - this.lastTime, 0.1)
    this.lastTime = time
    const glide = 1 - Math.exp(-dt / GLIDE_S)

    const live = new Set<string>()
    for (const cast of casts) {
      live.add(cast.id)
      const flame = flames.get(cast.id)
      if (flame) flame.target = cast
      else {
        const { center, size } = cast
        flames.set(cast.id, { target: cast, ...center, size, power: 0, seed: Math.random() * 50 })
      }
    }

    gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight)
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT)

    for (const [id, flame] of flames) {
      flame.power = live.has(id)
        ? Math.min(1, flame.power + dt * FADE_IN_PER_S)
        : flame.power - dt * FADE_OUT_PER_S
      if (flame.power <= 0 && !live.has(id)) {
        flames.delete(id)
        continue
      }
      const { target } = flame
      flame.x += (target.center.x - flame.x) * glide
      flame.y += (target.center.y - flame.y) * glide
      flame.size += (target.size - flame.size) * glide
      const { size } = flame
      const halfWidth = size * 2.4
      const halfHeight = size * 2.9
      // The shader puts the palm at 45% below the quad's centre.
      const y = flame.y - halfHeight * 0.45
      gl.uniform2f(u.uCenter, (flame.x / width) * 2 - 1, 1 - (y / height) * 2)
      gl.uniform2f(u.uExtent, (halfWidth / width) * 2, (halfHeight / height) * 2)
      gl.uniform1f(u.uTime, time % 1000)
      gl.uniform1f(u.uPower, flame.power)
      gl.uniform1f(u.uSeed, flame.seed)
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
    }
  }
}

function createProgram(gl: WebGL2RenderingContext) {
  const program = gl.createProgram()
  for (const [type, source] of [
    [gl.VERTEX_SHADER, VERTEX],
    [gl.FRAGMENT_SHADER, FRAGMENT],
  ] as const) {
    const shader = gl.createShader(type)
    if (!shader) throw new Error('The graphics context was lost')
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      throw new Error(`Flame shader failed: ${gl.getShaderInfoLog(shader) ?? 'unknown error'}`)
    }
    gl.attachShader(program, shader)
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    throw new Error(`Flame shader failed to link: ${gl.getProgramInfoLog(program) ?? ''}`)
  }
  return program
}
