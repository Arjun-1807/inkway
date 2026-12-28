import type { CustomLayerInterface, Map as MapLibreMap } from "maplibre-gl";
import { project, type Point } from "./geo";
import type { Model } from "./model";
import { FLIGHT, MODES, STILL } from "./modes";

/**
 * Draws the trails as a WebGL layer inside the map.
 *
 * Every segment is uploaded once. Showing a moment in time only changes a uniform, so ten
 * years of points cost about the same per frame as one. World coordinates are split into a
 * coarse and a fine part, because 32-bit floats alone are too rough at street level.
 */

const LINE_VERTEX = `#version 300 es
precision highp float;
in vec2 corner;
in vec4 from;   // coarse xy, fine xy
in vec4 to;
in vec4 info;   // playback start, playback end, colour, flight?
in vec2 along;  // distance along the flight, world units
uniform vec4 center;
uniform vec2 screen;
uniform float world, wrap, now, thickness, density, only, accent, others;
uniform vec3 palette[${MODES.length}];
out vec3 color;
out float alpha, across, halfWidth, dash, flying;

vec2 toPixels(vec4 p) {
  return ((p.xy - center.xy) + (p.zw - center.zw) + vec2(wrap, 0.0)) * world;
}

void main() {
  bool hidden = only >= 0.0 && abs(info.z - only) > 0.5;
  if (hidden || info.x > now) { gl_Position = vec4(2.0, 2.0, 0.0, 1.0); return; }
  float done = clamp((now - info.x) / max(info.y - info.x, 1e-6), 0.0, 1.0);
  vec2 a = toPixels(from);
  vec2 b = mix(a, toPixels(to), done);
  float glow = exp(-max(now - info.y, 0.0) / 0.5);
  flying = info.w;
  bool special = abs(info.z - accent) < 0.5;
  halfWidth = thickness * mix(1.0, 1.9, glow) * (special ? 0.85 : 0.5);
  vec2 d = b - a;
  float len = length(d);
  d = len > 1e-4 ? d / len : vec2(1.0, 0.0);
  float reach = halfWidth + 1.0;
  vec2 pos = mix(a - d * halfWidth, b + d * halfWidth, corner.x) + vec2(-d.y, d.x) * corner.y * reach;
  across = corner.y * reach;
  dash = mix(along.x, mix(along.x, along.y, done), corner.x) * world;
  color = mix(palette[int(info.z)], vec3(1.0), glow * 0.35);
  alpha = special ? 0.95 : mix(flying > 0.5 ? 0.5 : density, 0.95, glow) * others;
  gl_Position = vec4(pos.x / screen.x * 2.0, -pos.y / screen.y * 2.0, 0.0, 1.0);
}`;

const LINE_FRAGMENT = `#version 300 es
precision highp float;
in vec3 color;
in float alpha, across, halfWidth, dash, flying;
out vec4 result;
void main() {
  float a = alpha * clamp(halfWidth + 0.5 - abs(across), 0.0, 1.0);
  if (flying > 0.5) a *= smoothstep(0.0, 1.0, 3.5 - abs(mod(dash, 11.0) - 5.5));
  result = vec4(color * a, a);
}`;

const DOT_VERTEX = `#version 300 es
precision highp float;
in vec2 corner;
in vec4 spot;   // coarse xy, fine xy
in vec4 info;   // playback time, radius, colour (-1: white), traveller?
uniform vec4 center;
uniform vec2 screen;
uniform float world, wrap, now, accent, others;
uniform vec3 palette[${MODES.length}];
out vec2 offset;
out vec3 color;
out float radius, age, head, strength;
void main() {
  age = now - info.x;
  if (age < 0.0) { gl_Position = vec4(2.0, 2.0, 0.0, 1.0); return; }
  vec2 p = ((spot.xy - center.xy) + (spot.zw - center.zw) + vec2(wrap, 0.0)) * world;
  offset = vec2(corner.x * 2.0 - 1.0, corner.y) * 30.0;
  radius = info.y;
  head = info.w;
  strength = abs(info.z - accent) < 0.5 ? 1.0 : others;
  color = info.z < 0.0 ? vec3(1.0) : palette[int(info.z)];
  p += offset;
  gl_Position = vec4(p.x / screen.x * 2.0, -p.y / screen.y * 2.0, 0.0, 1.0);
}`;

const DOT_FRAGMENT = `#version 300 es
precision highp float;
in vec2 offset;
in vec3 color;
in float radius, age, head, strength;
out vec4 result;
float disc(float r, float d) { return clamp(r + 0.5 - d, 0.0, 1.0); }
void main() {
  float d = length(offset);
  if (head > 0.5) {
    float halo = pow(max(0.0, 1.0 - d / 30.0), 2.0) * 0.6;
    float ring = disc(8.0, d);
    float core = disc(5.0, d);
    vec4 c = vec4(color * halo, halo * 0.4);
    c = mix(c, vec4(color, 1.0), ring);
    result = mix(c, vec4(1.0), core);
    return;
  }
  float dot_ = disc(radius, d) * 0.8;
  float t = clamp(age / 1.1, 0.0, 1.0);
  float ring = clamp(1.0 - abs(d - (radius + t * 20.0)), 0.0, 1.0) * (1.0 - t) * 0.8;
  result = vec4(color, 1.0) * max(dot_, ring) * strength;
}`;

const LINE_FLOATS = 14;
const DOT_FLOATS = 8;

export interface Scene {
  now: number;
  /** Whoever is on the move. Empty: just the routes. `mode` is a colour. */
  heads: (Point & { mode: number })[];
  /** Show only this way of travelling. */
  only: number | null;
  /** How strongly to draw everything except the accent colour. Left out, fully. */
  others?: number;
}

/** One person's routes. */
export interface Track {
  model: Model;
  /** Index into the layer's colours for the step that ends at point `i`. */
  colorOf: (i: number) => number;
  /** Colour of the places they stayed. -1 is white. */
  dotColor: number;
}

export interface Dot extends Point {
  /** Playback second it appears. */
  at: number;
  hours: number;
  color: number;
}

interface Program {
  program: WebGLProgram;
  uniform: (name: string) => WebGLUniformLocation | null;
}

export class TrailLayer implements CustomLayerInterface {
  readonly id = "trails";
  readonly type = "custom" as const;
  readonly renderingMode = "2d" as const;
  scene: Scene = { now: 0, heads: [], only: null };

  private map!: MapLibreMap;
  private gl!: WebGL2RenderingContext;
  private lines!: Program;
  private dots!: Program;
  private lineArray!: WebGLVertexArrayObject;
  private dotArray!: WebGLVertexArrayObject;
  private headArray!: WebGLVertexArrayObject;
  private lineBuffer!: WebGLBuffer;
  private dotBuffer!: WebGLBuffer;
  private headBuffer!: WebGLBuffer;
  private quad!: WebGLBuffer;
  private lineCount = 0;
  private readonly linesByMode = new Float64Array(MODES.length);
  private dotCount = 0;
  private tracks: Track[] = [];
  private extraDots: Dot[] = [];
  private readonly palette = new Float32Array(MODES.length * 3).fill(1);

  /** The accent is one of the colours. It's drawn last, thicker, and never fades. */
  constructor(
    colors: string[] = MODES.map((m) => m.color),
    private readonly accent = -9,
  ) {
    this.palette.set(colors.flatMap(rgb));
  }

  onAdd(map: MapLibreMap, gl: WebGL2RenderingContext): void {
    this.map = map;
    this.gl = gl;
    this.lines = link(gl, LINE_VERTEX, LINE_FRAGMENT);
    this.dots = link(gl, DOT_VERTEX, DOT_FRAGMENT);
    this.quad = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, -1, 1, -1, 0, 1, 1, 1]), gl.STATIC_DRAW);
    this.lineBuffer = gl.createBuffer();
    this.dotBuffer = gl.createBuffer();
    this.headBuffer = gl.createBuffer();
    const lineLayout = [["from", 4], ["to", 4], ["info", 4], ["along", 2]] as const;
    const dotLayout = [["spot", 4], ["info", 4]] as const;
    this.lineArray = this.vertexArray(this.lines.program, this.lineBuffer, lineLayout);
    this.dotArray = this.vertexArray(this.dots.program, this.dotBuffer, dotLayout);
    this.headArray = this.vertexArray(this.dots.program, this.headBuffer, dotLayout);
    if (this.tracks.length) this.upload();
  }

  onRemove(_: MapLibreMap, gl: WebGL2RenderingContext): void {
    for (const b of [this.quad, this.lineBuffer, this.dotBuffer, this.headBuffer]) gl.deleteBuffer(b);
    for (const a of [this.lineArray, this.dotArray, this.headArray]) gl.deleteVertexArray(a);
    gl.deleteProgram(this.lines.program);
    gl.deleteProgram(this.dots.program);
  }

  setModel(model: Model): void {
    this.setTracks([{ model, colorOf: (i) => model.mode[i], dotColor: -1 }]);
  }

  setTracks(tracks: Track[], extraDots: Dot[] = []): void {
    this.tracks = tracks;
    this.extraDots = extraDots;
    if (this.gl) this.upload();
  }

  private upload(): void {
    const plain: number[] = [];
    const accented: number[] = [];
    this.linesByMode.fill(0);
    const segment = (a: Point, b: Point, start: number, end: number, color: number, flying: boolean, s0 = 0, s1 = 0) => {
      this.linesByMode[color]++;
      const data = color === this.accent ? accented : plain;
      data.push(...split(a), ...split(b), start, end, color, flying ? 1 : 0, s0, s1);
    };
    const dots: Dot[] = [];
    for (const { model, colorOf, dotColor } of this.tracks) {
      const { x, y, at, mode, count, flights } = model;
      for (let i = 1; i < count; i++) {
        if (mode[i] === STILL || mode[i] === FLIGHT) continue;
        segment({ x: x[i - 1], y: y[i - 1] }, { x: x[i], y: y[i] }, at[i - 1], at[i], colorOf(i), false);
      }
      for (const { from, arc } of flights) {
        const steps = arc.length - 1;
        const time = (k: number) => at[from] + ((at[from + 1] - at[from]) * k) / steps;
        let s = 0;
        for (let k = 0; k < steps; k++) {
          const next = s + Math.hypot(arc[k + 1].x - arc[k].x, arc[k + 1].y - arc[k].y);
          segment(arc[k], arc[k + 1], time(k), time(k + 1), colorOf(from + 1), true, s, next);
          s = next;
        }
      }
      for (const p of model.places) dots.push({ ...p, color: dotColor });
    }
    const data = plain.concat(accented);
    const dotData = [...dots, ...this.extraDots].flatMap((p) => {
      const radius = Math.min(4.5, 1.6 + Math.log10(1 + p.hours) * 0.9) + (p.color === this.accent ? 2 : 0);
      return [...split(p), p.at, radius, p.color, 0];
    });

    const gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.lineBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.dotBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(dotData), gl.STATIC_DRAW);
    this.lineCount = data.length / LINE_FLOATS;
    this.dotCount = dotData.length / DOT_FLOATS;
  }

  private vertexArray(
    program: WebGLProgram,
    buffer: WebGLBuffer,
    layout: readonly (readonly [string, number])[],
  ): WebGLVertexArrayObject {
    const gl = this.gl;
    const array = gl.createVertexArray();
    gl.bindVertexArray(array);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
    const corner = gl.getAttribLocation(program, "corner");
    gl.enableVertexAttribArray(corner);
    gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    const stride = layout.reduce((n, [, size]) => n + size, 0) * 4;
    let offset = 0;
    for (const [name, size] of layout) {
      const location = gl.getAttribLocation(program, name);
      gl.enableVertexAttribArray(location);
      gl.vertexAttribPointer(location, size, gl.FLOAT, false, stride, offset);
      gl.vertexAttribDivisor(location, 1);
      offset += size * 4;
    }
    gl.bindVertexArray(null);
    return array;
  }

  render(gl: WebGL2RenderingContext): void {
    const { map, scene } = this;
    const box = map.getCanvas();
    const width = box.clientWidth;
    const height = box.clientHeight;
    const zoom = map.getZoom();
    const world = 512 * 2 ** zoom;
    const lngLat = map.getCenter();
    const center = project(lngLat.lat, lngLat.lng);
    const reach = width / 2 / world;

    const { heads, only } = scene;
    if (heads.length) {
      const headData = new Float32Array(heads.flatMap((head) => [...split(head), 0, 0, head.mode, 1]));
      gl.bindBuffer(gl.ARRAY_BUFFER, this.headBuffer);
      gl.bufferData(gl.ARRAY_BUFFER, headData, gl.DYNAMIC_DRAW);
    }

    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.STENCIL_TEST);
    gl.disable(gl.CULL_FACE);
    gl.enable(gl.BLEND);

    const bind = ({ program, uniform }: Program) => {
      gl.useProgram(program);
      gl.uniform4fv(uniform("center"), split(center));
      gl.uniform2f(uniform("screen"), width, height);
      gl.uniform1f(uniform("world"), world);
      gl.uniform1f(uniform("now"), scene.now);
      gl.uniform3fv(uniform("palette"), this.palette);
      gl.uniform1f(uniform("accent"), this.accent);
      gl.uniform1f(uniform("others"), scene.others ?? 1);
    };
    // The map repeats sideways when zoomed out, and so must the trails.
    const copies: number[] = [];
    for (let k = Math.floor(center.x - reach - 1); k <= Math.ceil(center.x + reach); k++) copies.push(k);
    const draw = (p: Program, array: WebGLVertexArrayObject, count: number) => {
      if (!count) return;
      gl.bindVertexArray(array);
      for (const k of copies) {
        gl.uniform1f(p.uniform("wrap"), k);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
      }
    };

    // Repeated trips build up to the solid colour of how they were made, never to white.
    bind(this.lines);
    gl.uniform1f(this.lines.uniform("thickness"), Math.max(1.2, Math.min(3, (zoom - 7) * 0.45)));
    gl.uniform1f(this.lines.uniform("density"), density(only === null ? this.lineCount : this.linesByMode[only]));
    gl.uniform1f(this.lines.uniform("only"), only ?? -1);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    draw(this.lines, this.lineArray, this.lineCount);

    bind(this.dots);
    // Places belong to every way of getting there, so they only clutter a single one.
    if (only === null) draw(this.dots, this.dotArray, this.dotCount);
    draw(this.dots, this.headArray, heads.length);
    gl.bindVertexArray(null);
  }
}

/** Fainter trails for longer histories, so routes taken once don't drown out the daily ones. */
const density = (segments: number) => Math.max(0.12, Math.min(0.5, 50 / Math.sqrt(segments + 1)));

const split = (p: Point): [number, number, number, number] => {
  const x = Math.fround(p.x);
  const y = Math.fround(p.y);
  return [x, y, p.x - x, p.y - y];
};

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);

function link(gl: WebGL2RenderingContext, vertex: string, fragment: string): Program {
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      throw new Error(`Shader failed to compile: ${gl.getShaderInfoLog(shader)}`);
    }
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    throw new Error(`Shader failed to link: ${gl.getProgramInfoLog(program)}`);
  }
  const cache = new Map<string, WebGLUniformLocation | null>();
  return {
    program,
    uniform: (name) => {
      if (!cache.has(name)) cache.set(name, gl.getUniformLocation(program, name));
      return cache.get(name)!;
    },
  };
}
