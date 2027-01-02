import * as THREE from "three";
import { PALETTE, createBatch, createNoiseTexture, createSharedUniforms } from "./power-fx-batch.js";
import { SHEET, createSheetBatch, writeSheet } from "./power-fx-sheets.js";

export const EFFECT_LIGHTS = 2;
const PARTICLE_CAPACITY = 1100;
const SPRITE_CAPACITY = 1400;
const SHEET_CAPACITY = 420;
const DECAL_CAPACITY = 160;
const WAVE_CAPACITY = 40;
const ARC_CAPACITY = 1100;
const PARTICLE_FLOATS = 14;
const WAVE_FLOATS = 12;
const LIGHT_DISTANCE = 6.5;

const TILE = { glow: 0, flame: 1, smoke: 2, spark: 3, star: 4 };

export const SPRITE = {
  glow: { tile: TILE.glow, palette: PALETTE.fire, additive: 1, heat: 0.8, alpha: 1 },
  flame: { tile: TILE.flame, palette: PALETTE.fire, additive: 0.5, heat: 1, alpha: 1, life: 0.42, grow: 0.7, drag: 2.5, lift: 1.6 },
  spark: { tile: TILE.spark, palette: PALETTE.fire, additive: 1, heat: 1, alpha: 1, life: 0.55, grow: 0.4, drag: 1.2, lift: -5, stretch: 0.055 },
  ember: { tile: TILE.glow, palette: PALETTE.fire, additive: 1, heat: 0.9, alpha: 1, life: 0.95, grow: 0.3, drag: 1.4, lift: 0.9, wander: 2.4 },
  smoke: { tile: TILE.smoke, palette: PALETTE.smoke, additive: 0, heat: 0.8, alpha: 0.5, life: 1.15, grow: 2.6, drag: 1.8, lift: 0.7 },
  flash: { tile: TILE.star, palette: PALETTE.fire, additive: 1, heat: 1, alpha: 1, life: 0.2, grow: 0.5, drag: 0, lift: 0 },
  volt: { tile: TILE.spark, palette: PALETTE.lightning, additive: 1, heat: 1, alpha: 1, life: 0.32, grow: 0.4, drag: 2, lift: -4, stretch: 0.05 },
  voltFlash: { tile: TILE.star, palette: PALETTE.lightning, additive: 1, heat: 0.9, alpha: 1, life: 0.12, grow: 0.6, drag: 0, lift: 0 },
  voltGlow: { tile: TILE.glow, palette: PALETTE.lightning, additive: 1, heat: 0.45, alpha: 1 },
  mote: { tile: TILE.star, palette: PALETTE.holy, additive: 1, heat: 0.95, alpha: 1, life: 1, grow: 0.5, drag: 1.1, lift: 0.7, wander: 0.9 },
  holyFlash: { tile: TILE.star, palette: PALETTE.holy, additive: 1, heat: 1, alpha: 1, life: 0.38, grow: 0.7, drag: 0, lift: 0 },
  holyGlow: { tile: TILE.glow, palette: PALETTE.holy, additive: 1, heat: 0.6, alpha: 1 },
  ink: { tile: TILE.smoke, palette: PALETTE.dark, additive: 0.1, heat: 0.75, alpha: 0.95, life: 0.6, grow: 1.6, drag: 2.2, lift: 0.35, wander: 1.2 },
  gloom: { tile: TILE.glow, palette: PALETTE.dark, additive: 0.9, heat: 0.55, alpha: 0.8 },
  hex: { tile: TILE.spark, palette: PALETTE.dark, additive: 1, heat: 1, alpha: 1, life: 0.4, grow: 0.5, drag: 0.4, lift: 0, stretch: 0.06 },
  blood: { tile: TILE.flame, palette: PALETTE.blood, additive: 0.55, heat: 0.95, alpha: 1, life: 0.38, grow: 0.6, drag: 1, lift: 0.1 },
  bloodGlow: { tile: TILE.glow, palette: PALETTE.blood, additive: 1, heat: 0.7, alpha: 1 },
  thought: { tile: TILE.glow, palette: PALETTE.mind, additive: 1, heat: 0.95, alpha: 1, life: 0.6, grow: 0.4, drag: 0.6, lift: 0 },
  mindGlow: { tile: TILE.glow, palette: PALETTE.mind, additive: 1, heat: 0.4, alpha: 1 },
};

export const DECAL = { embers: 0, shock: 1, sigil: 2, ripple: 3, pool: 4, light: 5, hoop: 6, rift: 7 };

const SPRITE_VERTEX = `
void main() {
  vUv = position.xy;
  vA = i2;
  vB = i3;
  vec4 center = viewMatrix * vec4(i0.xyz, 1.0);
  vec2 offset;
  if (i1.w > 0.0) {
    vec2 motion = (viewMatrix * vec4(i1.xyz, 0.0)).xy;
    float speed = length(motion);
    vec2 along = speed > 0.001 ? motion / speed : vec2(0.0, 1.0);
    offset = along * position.y * (i0.w + speed * i1.w) + vec2(-along.y, along.x) * position.x * i0.w;
  } else {
    float c = cos(i2.y);
    float s = sin(i2.y);
    offset = mat2(c, s, -s, c) * position.xy * i0.w;
  }
  center.xy += offset;
  center.z += 0.3 + i0.w;
  gl_Position = projectionMatrix * center;
}
`;

const SPRITE_FRAGMENT = `
void main() {
  float tile = vA.x;
  float age = vA.z;
  float r = length(vUv);
  float alpha = 0.0;
  float heat = 0.0;
  if (tile < 0.5) {
    float d = max(0.0, 1.0 - r);
    alpha = d * d * (0.35 + 0.65 * d);
    heat = d * d * 1.4;
    alpha *= 1.0 - smoothstep(0.45, 1.0, age);
  } else if (tile < 1.5) {
    vec2 at = vUv * 0.17 + vec2(vB.z, vB.z * 1.7);
    float n = texture2D(noiseMap, at + vec2(0.0, age * 0.12)).r;
    float m = texture2D(noiseMap, at * 2.1 - vec2(0.0, age * 0.2)).g;
    float body = (1.0 - r) * 1.5 + (n - 0.5) * 1.3 + (m - 0.5) * 0.5;
    float gate = mix(0.25, 1.15, age * age);
    alpha = smoothstep(gate, gate + 0.22, body) * smoothstep(1.0, 0.8, r);
    heat = (body - gate) * 1.15 * (1.0 - age * 0.65) + 0.18 * (1.0 - age);
  } else if (tile < 2.5) {
    vec2 at = vUv * 0.14 + vec2(vB.z, vB.z * 2.3);
    float n = texture2D(noiseMap, at + vec2(0.0, age * 0.05)).r;
    float lit = n - texture2D(noiseMap, at + vec2(-0.02, 0.035)).r;
    float body = (1.0 - r) * 1.25 + (n - 0.5) * 1.5;
    float gate = 0.2 + age * 0.55;
    alpha = smoothstep(gate, gate + 0.45, body) * smoothstep(1.0, 0.65, r);
    alpha *= smoothstep(0.0, 0.12, age) * (1.0 - age);
    heat = 0.35 + lit * 2.2 + (1.0 - smoothstep(0.05, 0.4, body - gate)) * 0.35;
  } else if (tile < 3.5) {
    float across = max(0.0, 1.0 - abs(vUv.x));
    float along = max(0.0, 1.0 - abs(vUv.y));
    alpha = across * across * smoothstep(0.0, 0.5, along) * (1.0 - age * age);
    heat = across * (1.1 - age * 0.7);
  } else {
    float d = max(0.0, 1.0 - r);
    float rays = 0.045 / (abs(vUv.x * vUv.y) * 9.0 + 0.045);
    alpha = clamp(d * d * d * 1.5 + rays * d * d, 0.0, 1.0);
    alpha *= 1.0 - age * age;
    heat = d * 1.1 + rays * 0.4;
  }
  alpha *= vA.w;
  if (alpha < 0.004) discard;
  vec3 color = ramp(vB.x, clamp(heat * vB.w, 0.0, 1.0));
  gl_FragColor = vec4(color * alpha, alpha * (1.0 - vB.y));
}
`;

const DECAL_VERTEX = `
void main() {
  vUv = position.xy;
  vA = i1;
  vB = i2;
  vec3 world;
  if (dot(i1.xyz, i1.xyz) < 0.01) {
    vec4 center = viewMatrix * vec4(i0.xyz, 1.0);
    center.xy += position.xy * i0.w;
    center.z += 0.35;
    gl_Position = projectionMatrix * center;
    return;
  }
  vec3 normal = normalize(i1.xyz);
  vec3 helper = abs(normal.y) > 0.9 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0);
  vec3 tangent = normalize(cross(helper, normal));
  vec3 side = cross(normal, tangent);
  world = i0.xyz + (tangent * position.x + side * position.y) * i0.w;
  vA.xy = world.xz;
  vA.z = dot(normal, vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]));
  gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
}
`;

const DECAL_FRAGMENT = `
float band(float value, float center, float width) {
  return smoothstep(width, 0.0, abs(value - center));
}
void main() {
  float kind = vA.w;
  float r = length(vUv);
  float angle = atan(vUv.y, vUv.x);
  float age = vB.w;
  float alpha = 0.0;
  float heat = 0.0;
  float cover = 0.0;
  if (kind < 0.5) {
    vec2 edge = smoothstep(vec2(1.0), vec2(0.55), abs(vUv));
    float n = texture2D(noiseMap, vA.xy * 0.19).r;
    float m = texture2D(noiseMap, vA.xy * 0.43 + vec2(time * 0.02, -time * 0.013)).g;
    float pulse = 0.75 + 0.25 * sin(time * 2.6 + n * 14.0);
    float vein = pow(smoothstep(0.13, 0.0, abs(m - 0.5)), 1.5) * smoothstep(0.38, 0.62, n);
    float shape = edge.x * edge.y;
    cover = shape * 0.62;
    alpha = shape * (0.1 + vein * pulse * 0.9);
    heat = 0.2 + vein * pulse * 0.48;
    alpha *= vB.y;
    cover *= vB.y;
    vec3 glow = ramp(vB.x, clamp(heat, 0.0, 1.0)) * alpha;
    gl_FragColor = vec4(glow, cover);
    return;
  } else if (kind < 1.5) {
    if (r > 1.0) discard;
    float n = texture2D(noiseMap, vec2(angle * 0.4775, r * 0.25 + vB.z)).r;
    float outer = smoothstep(1.0, 0.94, r);
    float inner = smoothstep(0.45 + age * 0.35, 0.96, r);
    alpha = outer * inner * inner * (0.45 + n * 0.8) * (1.0 - age);
    heat = inner * inner * (1.1 - age * 0.6);
  } else if (kind < 2.5) {
    if (r > 1.0) discard;
    float turn = angle + vB.z + time * 0.25;
    float rings = band(r, 0.93, 0.035) + band(r, 0.76, 0.022) + band(r, 0.3, 0.025);
    float spokes = smoothstep(0.05, 0.0, abs(sin(turn * 4.0)) * r) * step(0.3, r) * step(r, 0.76);
    float beads = smoothstep(0.35, 0.1, abs(sin(turn * 8.0))) * band(r, 0.845, 0.035);
    vec2 cell = vUv * mat2(cos(turn - angle), sin(turn - angle), -sin(turn - angle), cos(turn - angle));
    float square = max(abs(cell.x), abs(cell.y));
    float tilted = (abs(cell.x) + abs(cell.y)) * 0.7071;
    float star = band(square, 0.53, 0.02) * step(r, 0.76) + band(tilted, 0.53, 0.02) * step(r, 0.76);
    float haze = (1.0 - r) * 0.22 + smoothstep(0.5, 1.0, r) * smoothstep(1.0, 0.9, r) * 0.18;
    alpha = clamp(rings + spokes * 0.7 + beads + star * 0.8, 0.0, 1.0) + haze;
    heat = clamp(rings + star + beads, 0.0, 1.0) * 0.45 + 0.42;
  } else if (kind < 3.5) {
    if (r > 1.0) discard;
    float wave = sin((r * 3.2 - age * 3.4) * 6.2832);
    float line = smoothstep(0.55, 1.0, wave);
    float front = smoothstep(age * 1.35 + 0.05, age * 1.35 - 0.12, r);
    alpha = (line * 0.95 + 0.08) * front * smoothstep(1.0, 0.55, r) * (1.0 - age * age);
    heat = line * 0.7 + 0.15;
  } else if (kind < 4.5) {
    if (r > 1.0) discard;
    float twist = angle + (1.0 - r) * 3.4 + time * 0.9;
    float n = texture2D(noiseMap, vec2(twist * 0.3183, r * 0.32 - time * 0.09 + vB.z)).r;
    float m = texture2D(noiseMap, vec2(twist * 0.4775, r * 0.5 + time * 0.05)).g;
    float body = (1.0 - r) * 1.7 + (n - 0.5) * 1.1;
    float shape = smoothstep(0.25, 0.6, body);
    float rim = smoothstep(0.2, 0.42, body) * smoothstep(0.75, 0.42, body);
    float vein = smoothstep(0.62, 0.85, m) * shape;
    cover = shape * 0.88 * vB.y;
    vec3 glow = ramp(vB.x, 0.75) * (rim * 0.75 + vein * 0.5) * vB.y;
    gl_FragColor = vec4(ramp(vB.x, 0.0) * cover + glow, cover);
    return;
  } else if (kind < 5.5) {
    float d = max(0.0, 1.0 - r);
    alpha = d * d * 0.7;
    heat = 0.25 + d * 0.4;
  } else if (kind > 6.5) {
    float tall = 1.0 - vUv.y * vUv.y;
    float sway = texture2D(noiseMap, vec2(vUv.y * 0.3 + vB.z, time * 0.04)).r - 0.5;
    float fray = texture2D(noiseMap, vec2(vUv.y * 0.9 - time * 0.08, vB.z)).g - 0.5;
    float span = sqrt(max(tall, 0.0)) * mix(0.015, 0.64, age) + fray * 0.16 * age * tall;
    float x = abs(vUv.x + sway * 0.22 * (1.0 - age * 0.7) * tall);
    float inside = smoothstep(span + 0.01, span - 0.03, x) * smoothstep(0.0, 0.05, tall);
    float beyond = max(0.0, x - span);
    float rim = smoothstep(0.055, 0.0, abs(x - span)) * smoothstep(0.0, 0.08, tall);
    float halo = pow(max(0.0, 1.0 - beyond / 0.3), 3.0) * smoothstep(0.0, 0.3, tall) * (1.0 - inside);
    float twist = angle + r * 2.6 - time * 0.7;
    float vein = texture2D(noiseMap, vec2(twist * 0.3183, r * 0.4 - time * 0.12 + vB.z)).r;
    float deep = inside * smoothstep(0.5, 0.95, vein) * smoothstep(0.05, 0.5, r);
    cover = inside * mix(0.3, 0.97, step(0.0, vA.z)) * vB.y;
    vec3 glow = ramp(vB.x, 0.95) * rim + ramp(vB.x, 0.6) * halo * 0.6 + ramp(vB.x, 0.55) * deep * 0.7;
    gl_FragColor = vec4(glow * vB.y, cover);
    return;
  } else {
    if (r > 1.0) discard;
    float n = texture2D(noiseMap, vec2(angle * 0.3183 + time * 0.2, vB.z)).r;
    alpha = band(r, 0.88, 0.05) + band(r, 0.88, 0.16) * 0.35 * (0.5 + n);
    heat = band(r, 0.88, 0.05) * 0.8 + 0.25;
  }
  alpha = clamp(alpha * vB.y, 0.0, 1.0);
  if (alpha < 0.004) discard;
  gl_FragColor = vec4(ramp(vB.x, clamp(heat, 0.0, 1.0)) * alpha, 0.0);
}
`;

const ARC_VERTEX = `
void main() {
  vec3 start = (viewMatrix * vec4(i0.xyz, 1.0)).xyz;
  vec3 end = (viewMatrix * vec4(i1.xyz, 1.0)).xyz;
  vec2 delta = end.xy - start.xy;
  float span = length(delta);
  vec2 along = span > 0.0001 ? delta / span : vec2(1.0, 0.0);
  float reach = i0.w;
  vec2 local = vec2(mix(-reach, span + reach, position.x * 0.5 + 0.5), position.y * reach);
  vec3 at = mix(start, end, clamp(position.x * 0.5 + 0.5, 0.0, 1.0));
  at.xy = start.xy + along * local.x + vec2(-along.y, along.x) * local.y;
  at.z += 0.35;
  vUv = local;
  vA = vec4(span, reach, i1.w, i2.x);
  vB = i2;
  gl_Position = projectionMatrix * vec4(at, 1.0);
}
`;

const ARC_FRAGMENT = `
void main() {
  float beyond = vUv.x - clamp(vUv.x, 0.0, vA.x);
  float d = length(vec2(beyond, vUv.y)) / vA.y;
  if (d > 1.0) discard;
  float core = smoothstep(0.17, 0.06, d);
  float halo = pow(1.0 - d, 2.4);
  vec3 bright = mix(ramp(vA.w, 0.5), ramp(vA.w, 1.0), vA.z);
  vec3 color = ramp(vA.w, 0.12 + halo * 0.3) * halo * 0.75 * vA.z;
  color = mix(color, bright, core * smoothstep(0.0, 0.5, vA.z));
  gl_FragColor = vec4(color, 0.0);
}
`;

function createLights(root) {
  const lights = Array.from({ length: EFFECT_LIGHTS }, () => {
    const light = new THREE.PointLight(0xffffff, 0, LIGHT_DISTANCE, 1.6);
    light.castShadow = false;
    root.add(light);
    return light;
  });

  function begin() {
    for (const light of lights) {
      light.intensity = 0;
    }
  }

  function request(x, y, z, color, intensity) {
    let weakest = lights[0];
    for (const light of lights) {
      if (light.intensity < weakest.intensity) {
        weakest = light;
      }
    }
    if (intensity > weakest.intensity) {
      weakest.position.set(x, y, z);
      weakest.color.setHex(color);
      weakest.intensity = intensity;
    }
  }

  function dispose() {
    for (const light of lights) {
      light.dispose();
    }
  }

  return { begin, request, dispose };
}

export function createStage(scene, random = Math.random) {
  const root = new THREE.Group();
  root.name = "powerFx";
  const noise = createNoiseTexture();
  const uniforms = createSharedUniforms(noise);
  const sprites = createBatch({ capacity: SPRITE_CAPACITY, vertex: SPRITE_VERTEX, fragment: SPRITE_FRAGMENT, uniforms, renderOrder: 23 });
  const sheets = createSheetBatch(SHEET_CAPACITY, uniforms);
  const decals = createBatch({ capacity: DECAL_CAPACITY, vertex: DECAL_VERTEX, fragment: DECAL_FRAGMENT, uniforms, renderOrder: 21 });
  const arcs = createBatch({ capacity: ARC_CAPACITY, vertex: ARC_VERTEX, fragment: ARC_FRAGMENT, uniforms, renderOrder: 24, screen: true });
  const batches = [decals, sheets, sprites, arcs];
  for (const batch of batches) {
    root.add(batch.mesh);
  }
  const lights = createLights(root);
  scene.add(root);

  const particles = new Float32Array(PARTICLE_CAPACITY * PARTICLE_FLOATS);
  const particleKinds = new Array(PARTICLE_CAPACITY).fill(null);
  let particleCount = 0;
  const waves = new Float32Array(WAVE_CAPACITY * WAVE_FLOATS);
  let waveCount = 0;

  function spread(amount) {
    return (random() * 2 - 1) * amount;
  }

  function emit(kind, x, y, z, vx, vy, vz, size, lifeScale = 1) {
    if (particleCount >= PARTICLE_CAPACITY) {
      return;
    }
    const at = particleCount * PARTICLE_FLOATS;
    particleKinds[particleCount] = kind;
    particleCount += 1;
    particles[at] = x;
    particles[at + 1] = y;
    particles[at + 2] = z;
    particles[at + 3] = vx;
    particles[at + 4] = vy;
    particles[at + 5] = vz;
    particles[at + 6] = size * (0.75 + random() * 0.5);
    particles[at + 7] = 0;
    particles[at + 8] = kind.life * lifeScale * (0.7 + random() * 0.6);
    particles[at + 9] = kind.tile === TILE.star ? 0 : random() * Math.PI * 2;
    particles[at + 10] = random();
    particles[at + 11] = spread(1.4);
  }

  function writeSprite(kind, x, y, z, vx, vy, vz, size, rotation, age, alpha, seed) {
    const at = sprites.next();
    if (at < 0) {
      return;
    }
    const data = sprites.data;
    data[at] = x;
    data[at + 1] = y;
    data[at + 2] = z;
    data[at + 3] = size;
    data[at + 4] = vx;
    data[at + 5] = vy;
    data[at + 6] = vz;
    data[at + 7] = kind.stretch ?? 0;
    data[at + 8] = kind.tile;
    data[at + 9] = rotation;
    data[at + 10] = age;
    data[at + 11] = alpha * kind.alpha;
    data[at + 12] = kind.palette;
    data[at + 13] = kind.additive;
    data[at + 14] = seed;
    data[at + 15] = kind.heat;
  }

  function sprite(kind, x, y, z, size, alpha = 1, rotation = 0) {
    writeSprite(kind, x, y, z, 0, 0, 0, size, rotation, 0, alpha, 0);
  }

  function flame(x, y, z, width, height, alpha, seed, palette = PALETTE.fire, leanX = 0, leanZ = 0) {
    if (alpha > 0.01 && height > 0.01) {
      writeSheet(sheets, SHEET.flame, x, y, z, width, height, leanX, leanZ, palette, alpha, seed, 0.35);
    }
  }

  function shaft(x, y, z, width, height, alpha, seed, palette = PALETTE.holy) {
    if (alpha > 0.01) {
      writeSheet(sheets, SHEET.shaft, x, y, z, width, height, 0, 0, palette, alpha, seed, 0);
    }
  }

  function decal(kind, x, y, z, nx, ny, nz, size, palette, alpha, seed, age = 0) {
    if (alpha <= 0.01) {
      return;
    }
    const at = decals.next();
    if (at < 0) {
      return;
    }
    const data = decals.data;
    data[at] = x;
    data[at + 1] = y;
    data[at + 2] = z;
    data[at + 3] = size;
    data[at + 4] = nx;
    data[at + 5] = ny;
    data[at + 6] = nz;
    data[at + 7] = kind;
    data[at + 8] = palette;
    data[at + 9] = alpha;
    data[at + 10] = seed;
    data[at + 11] = age;
  }

  function wave(kind, x, y, z, nx, ny, nz, from, to, life, palette, alpha) {
    if (waveCount >= WAVE_CAPACITY) {
      return;
    }
    const at = waveCount * WAVE_FLOATS;
    waveCount += 1;
    waves[at] = x;
    waves[at + 1] = y;
    waves[at + 2] = z;
    waves[at + 3] = nx;
    waves[at + 4] = ny;
    waves[at + 5] = nz;
    waves[at + 6] = from;
    waves[at + 7] = to;
    waves[at + 8] = life;
    waves[at + 9] = 0;
    waves[at + 10] = kind + palette * 16;
    waves[at + 11] = alpha;
  }

  function segment(ax, ay, az, bx, by, bz, width, alpha, palette = PALETTE.lightning) {
    const at = arcs.next();
    if (at < 0) {
      return;
    }
    const data = arcs.data;
    data[at] = ax;
    data[at + 1] = ay;
    data[at + 2] = az;
    data[at + 3] = width;
    data[at + 4] = bx;
    data[at + 5] = by;
    data[at + 6] = bz;
    data[at + 7] = alpha;
    data[at + 8] = palette;
  }

  function stepParticles(delta) {
    let index = 0;
    while (index < particleCount) {
      const at = index * PARTICLE_FLOATS;
      const age = particles[at + 7] + delta;
      const life = particles[at + 8];
      if (age >= life) {
        particleCount -= 1;
        const last = particleCount * PARTICLE_FLOATS;
        particles.copyWithin(at, last, last + PARTICLE_FLOATS);
        particleKinds[index] = particleKinds[particleCount];
        particleKinds[particleCount] = null;
        continue;
      }
      const kind = particleKinds[index];
      const slow = Math.max(0, 1 - kind.drag * delta);
      const wander = (kind.wander ?? 0) * delta;
      const seed = particles[at + 10];
      particles[at + 7] = age;
      particles[at + 3] = particles[at + 3] * slow + Math.sin(age * 9 + seed * 40) * wander;
      particles[at + 4] = particles[at + 4] * slow + kind.lift * delta;
      particles[at + 5] = particles[at + 5] * slow + Math.cos(age * 8 + seed * 60) * wander;
      particles[at] += particles[at + 3] * delta;
      particles[at + 1] += particles[at + 4] * delta;
      particles[at + 2] += particles[at + 5] * delta;
      if (particles[at + 1] < 0.03) {
        particles[at + 1] = 0.03;
        particles[at + 4] = Math.abs(particles[at + 4]) * 0.35;
      }
      const t = age / life;
      writeSprite(
        kind,
        particles[at],
        particles[at + 1],
        particles[at + 2],
        particles[at + 3],
        particles[at + 4],
        particles[at + 5],
        particles[at + 6] * (1 + (kind.grow - 1) * t),
        particles[at + 9] + particles[at + 11] * age,
        t,
        1,
        seed,
      );
      index += 1;
    }
  }

  function stepWaves(delta) {
    let index = 0;
    while (index < waveCount) {
      const at = index * WAVE_FLOATS;
      waves[at + 9] += delta;
      const t = waves[at + 9] / waves[at + 8];
      if (t >= 1) {
        waveCount -= 1;
        const last = waveCount * WAVE_FLOATS;
        waves.copyWithin(at, last, last + WAVE_FLOATS);
        continue;
      }
      const eased = 1 - (1 - t) * (1 - t) * (1 - t);
      const code = waves[at + 10];
      const palette = Math.floor(code / 16);
      decal(
        code - palette * 16,
        waves[at],
        waves[at + 1],
        waves[at + 2],
        waves[at + 3],
        waves[at + 4],
        waves[at + 5],
        waves[at + 6] + (waves[at + 7] - waves[at + 6]) * eased,
        palette,
        waves[at + 11] * Math.min(1, (1 - t) * 2.5),
        waves[at] + waves[at + 2],
        t,
      );
      index += 1;
    }
  }

  function begin(seconds) {
    uniforms.time.value = seconds % 600;
    for (const batch of batches) {
      batch.begin();
    }
    lights.begin();
  }

  function end(delta) {
    stepParticles(delta);
    stepWaves(delta);
    for (const batch of batches) {
      batch.end();
    }
  }

  function dispose() {
    for (const batch of batches) {
      batch.dispose();
    }
    lights.dispose();
    noise.dispose();
    root.removeFromParent();
    particleCount = 0;
    waveCount = 0;
    particleKinds.fill(null);
  }

  return {
    root,
    random,
    spread,
    emit,
    sprite,
    flame,
    shaft,
    decal,
    wave,
    segment,
    light: lights.request,
    begin,
    end,
    dispose,
    particleCount: () => particleCount,
  };
}
