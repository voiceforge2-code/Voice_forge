/**
 * WebGL (gl-transitions style) multi-transition shader engine + Smart Silence Cutter,
 * Beat Marker generator, and Auto-Reframe (16:9 -> 9:16) crop helpers.
 */

import type {WhisperWordTimestamp} from '../services/aiEngineWs';

export type WebGLEffectType = 'zoom' | 'glitch' | 'flash' | 'blur' | 'speed-ramp';

export interface StackedTransitionItem {
  id: string;
  type: WebGLEffectType;
  intensity: number; // 0..1
  enabled: boolean;
}

export interface AutoReframePreset {
  id: '16:9' | '9:16' | '1:1' | '4:5';
  label: string;
  ratio: number;
  hint: string;
}

export const AUTO_REFRAME_PRESETS: AutoReframePreset[] = [
  {id: '16:9', label: '16:9 YouTube', ratio: 16 / 9, hint: 'Widescreen landscape'},
  {id: '9:16', label: '9:16 Reels/Shorts', ratio: 9 / 16, hint: 'Vertical mobile crop'},
  {id: '1:1', label: '1:1 Square', ratio: 1, hint: 'Instagram feed'},
  {id: '4:5', label: '4:5 Portrait', ratio: 4 / 5, hint: 'Social portrait'},
];

export function computeAutoReframeCrop(
  srcW: number,
  srcH: number,
  targetAspect: AutoReframePreset['id'],
  focalX = 0.5,
): {sx: number; sy: number; sw: number; sh: number} {
  const safeW = Math.max(1, srcW);
  const safeH = Math.max(1, srcH);
  const preset = AUTO_REFRAME_PRESETS.find((p) => p.id === targetAspect) || AUTO_REFRAME_PRESETS[0];
  const srcRatio = safeW / safeH;
  const clampedFocal = Math.max(0, Math.min(1, focalX));

  if (srcRatio > preset.ratio) {
    const sw = Math.round(safeH * preset.ratio);
    const maxOffset = Math.max(0, safeW - sw);
    return {sx: Math.round(maxOffset * clampedFocal), sy: 0, sw, sh: safeH};
  }
  const sh = Math.round(safeW / preset.ratio);
  const sy = Math.round(Math.max(0, safeH - sh) * 0.5);
  return {sx: 0, sy, sw: safeW, sh};
}

export function generateBeatMarkers(durationSec: number, bpm: number): number[] {
  const safeDur = Math.max(1, durationSec);
  const safeBpm = Math.max(40, Math.min(240, bpm));
  const interval = 60 / safeBpm;
  const beats: number[] = [];
  for (let t = 0; t <= safeDur + 1e-4; t += interval) {
    beats.push(Number(t.toFixed(2)));
  }
  return beats;
}

export function detectSmartSilenceCuts(
  words: WhisperWordTimestamp[],
  minGapSec = 0.45,
): {
  silences: Array<{start: number; end: number; gapSec: number}>;
  keepRanges: Array<{start: number; end: number}>;
  totalSilenceSec: number;
} {
  if (!words || words.length === 0) {
    return {silences: [], keepRanges: [], totalSilenceSec: 0};
  }
  const sorted = [...words].sort((a, b) => a.start - b.start);
  const silences: Array<{start: number; end: number; gapSec: number}> = [];
  const keepRanges: Array<{start: number; end: number}> = [];

  let segStart = Math.max(0, sorted[0].start);
  let lastEnd = sorted[0].end;
  let totalSilenceSec = 0;

  for (let i = 1; i < sorted.length; i += 1) {
    const w = sorted[i];
    const gap = w.start - lastEnd;
    if (gap >= minGapSec) {
      silences.push({start: Number(lastEnd.toFixed(2)), end: Number(w.start.toFixed(2)), gapSec: Number(gap.toFixed(2))});
      keepRanges.push({start: Number(segStart.toFixed(2)), end: Number(lastEnd.toFixed(2))});
      segStart = w.start;
      totalSilenceSec += gap;
    }
    if (w.end > lastEnd) lastEnd = w.end;
  }
  keepRanges.push({start: Number(segStart.toFixed(2)), end: Number(lastEnd.toFixed(2))});
  return {
    silences,
    keepRanges,
    totalSilenceSec: Number(totalSilenceSec.toFixed(2)),
  };
}

const VERTEX_SHADER_SRC = `
attribute vec2 a_position;
varying vec2 v_uv;
void main() {
  v_uv = vec2((a_position.x + 1.0) * 0.5, 1.0 - (a_position.y + 1.0) * 0.5);
  gl_Position = vec4(a_position, 0.0, 1.0);
}
`;

const FRAGMENT_SHADER_SRC = `
precision mediump float;
uniform sampler2D u_tex;
uniform float u_progress;
uniform float u_zoom;
uniform float u_glitch;
uniform float u_flash;
uniform float u_blur;
uniform float u_speed;
varying vec2 v_uv;

void main() {
  float p = clamp(u_progress, 0.0, 1.0);
  // Speed-ramp ease-in-out curve
  float ramp = p < 0.5 ? 2.0 * p * p : 1.0 - pow(-2.0 * p + 2.0, 2.0) / 2.0;
  float effP = mix(p, ramp, u_speed);
  float pulse = sin(effP * 3.14159265);

  vec2 uv = v_uv;
  // Zoom transition
  float z = 1.0 + u_zoom * pulse * 0.45;
  uv = (uv - 0.5) / z + 0.5;

  // Glitch RGB split + horizontal jitter
  float shift = u_glitch * pulse * 0.03 * sin(uv.y * 55.0 + effP * 20.0);
  vec2 rUv = clamp(vec2(uv.x + shift, uv.y), 0.0, 1.0);
  vec2 bUv = clamp(vec2(uv.x - shift, uv.y), 0.0, 1.0);
  vec2 gUv = clamp(uv, 0.0, 1.0);

  vec3 col = vec3(
    texture2D(u_tex, rUv).r,
    texture2D(u_tex, gUv).g,
    texture2D(u_tex, bUv).b
  );

  // Directional blur pass
  if (u_blur > 0.01) {
    float b = u_blur * pulse * 0.012;
    vec3 acc = col * 0.4;
    acc += texture2D(u_tex, clamp(gUv + vec2(b, 0.0), 0.0, 1.0)).rgb * 0.15;
    acc += texture2D(u_tex, clamp(gUv - vec2(b, 0.0), 0.0, 1.0)).rgb * 0.15;
    acc += texture2D(u_tex, clamp(gUv + vec2(0.0, b), 0.0, 1.0)).rgb * 0.15;
    acc += texture2D(u_tex, clamp(gUv - vec2(0.0, b), 0.0, 1.0)).rgb * 0.15;
    col = acc;
  }

  // Flash exposure boost
  col += vec3(u_flash * pulse * 0.72);
  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;

interface GlCacheEntry {
  gl: WebGLRenderingContext;
  program: WebGLProgram;
  texture: WebGLTexture;
  uniforms: {
    progress: WebGLUniformLocation | null;
    zoom: WebGLUniformLocation | null;
    glitch: WebGLUniformLocation | null;
    flash: WebGLUniformLocation | null;
    blur: WebGLUniformLocation | null;
    speed: WebGLUniformLocation | null;
  };
}

const glCache = new WeakMap<HTMLCanvasElement, GlCacheEntry>();

function initGlEntry(canvas: HTMLCanvasElement): GlCacheEntry | null {
  const existing = glCache.get(canvas);
  if (existing) return existing;
  const gl = canvas.getContext('webgl', {preserveDrawingBuffer: true});
  if (!gl) return null;

  const compile = (type: number, src: string) => {
    const sh = gl.createShader(type);
    if (!sh) return null;
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      gl.deleteShader(sh);
      return null;
    }
    return sh;
  };

  const vs = compile(gl.VERTEX_SHADER, VERTEX_SHADER_SRC);
  const fs = compile(gl.FRAGMENT_SHADER, FRAGMENT_SHADER_SRC);
  if (!vs || !fs) return null;

  const program = gl.createProgram();
  if (!program) return null;
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;

  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const posLoc = gl.getAttribLocation(program, 'a_position');
  gl.enableVertexAttribArray(posLoc);
  gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

  const texture = gl.createTexture();
  if (!texture) return null;
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

  const entry: GlCacheEntry = {
    gl,
    program,
    texture,
    uniforms: {
      progress: gl.getUniformLocation(program, 'u_progress'),
      zoom: gl.getUniformLocation(program, 'u_zoom'),
      glitch: gl.getUniformLocation(program, 'u_glitch'),
      flash: gl.getUniformLocation(program, 'u_flash'),
      blur: gl.getUniformLocation(program, 'u_blur'),
      speed: gl.getUniformLocation(program, 'u_speed'),
    },
  };
  glCache.set(canvas, entry);
  return entry;
}

/**
 * Renders stacked WebGL transitions/effects on a single canvas pass with graceful 2D fallback.
 */
export function renderStackedWebGLEffects(
  canvas: HTMLCanvasElement,
  sourceEl: HTMLCanvasElement | HTMLVideoElement | HTMLImageElement,
  stack: StackedTransitionItem[],
  progress: number,
): 'webgl' | 'canvas2d' {
  const weights: Record<WebGLEffectType, number> = {
    zoom: 0,
    glitch: 0,
    flash: 0,
    blur: 0,
    'speed-ramp': 0,
  };
  for (const item of stack) {
    if (item.enabled) {
      weights[item.type] = Math.min(1, weights[item.type] + Math.max(0, Math.min(1, item.intensity)));
    }
  }

  const entry = initGlEntry(canvas);
  if (entry) {
    const {gl, program, texture, uniforms} = entry;
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.useProgram(program);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    try {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sourceEl);
      gl.uniform1f(uniforms.progress, Math.max(0, Math.min(1, progress)));
      gl.uniform1f(uniforms.zoom, weights.zoom);
      gl.uniform1f(uniforms.glitch, weights.glitch);
      gl.uniform1f(uniforms.flash, weights.flash);
      gl.uniform1f(uniforms.blur, weights.blur);
      gl.uniform1f(uniforms.speed, weights['speed-ramp']);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      return 'webgl';
    } catch {
      // Fall through to 2D canvas fallback
    }
  }

  const ctx = canvas.getContext('2d');
  if (ctx) {
    const pulse = Math.sin(Math.max(0, Math.min(1, progress)) * Math.PI);
    ctx.save();
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.filter = `blur(${(weights.blur * pulse * 6).toFixed(1)}px) brightness(${(1 + weights.flash * pulse * 0.8).toFixed(2)})`;
    const scale = 1 + weights.zoom * pulse * 0.25;
    const dw = canvas.width * scale;
    const dh = canvas.height * scale;
    ctx.drawImage(sourceEl, (canvas.width - dw) / 2, (canvas.height - dh) / 2, dw, dh);
    ctx.restore();
  }
  return 'canvas2d';
}
