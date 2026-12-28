import * as THREE from "three";

export const FLOATS_PER_INSTANCE = 16;
export const PALETTE = {
  fire: 0,
  lightning: 1,
  holy: 2,
  dark: 3,
  mind: 4,
  smoke: 5,
  blood: 6,
};

const PALETTE_STOPS = [
  [0xffeeb0, 0xff7d18, 0x9c1804],
  [0xf4faff, 0x6aaeff, 0x2238ff],
  [0xfffbe4, 0xffd263, 0xb8741c],
  [0xd49bff, 0x6424a8, 0x0d0418],
  [0xecfffb, 0x4fd8c4, 0x175a8c],
  [0x63483c, 0x2b1e1a, 0x0b0706],
  [0xffa090, 0xc4142c, 0x32030c],
];

const NOISE_SIZE = 128;
const NOISE_OCTAVES = [4, 8, 16, 32];

const SHADER_COMMON = `
precision highp float;
uniform sampler2D noiseMap;
uniform float time;
uniform vec3 hotColors[7];
uniform vec3 midColors[7];
uniform vec3 coolColors[7];
varying vec2 vUv;
varying vec4 vA;
varying vec4 vB;
vec3 ramp(float palette, float heat) {
  int index = int(palette + 0.5);
  vec3 low = mix(coolColors[index], midColors[index], smoothstep(0.0, 0.5, heat));
  return mix(low, hotColors[index], smoothstep(0.5, 1.0, heat));
}
`;

const VERTEX_COMMON = `
attribute vec4 i0;
attribute vec4 i1;
attribute vec4 i2;
attribute vec4 i3;
uniform float time;
varying vec2 vUv;
varying vec4 vA;
varying vec4 vB;
`;

function lattice(period, seed) {
  let state = seed;
  return Float32Array.from({ length: period * period }, () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  });
}

function sampleLattice(values, period, u, v) {
  const x = u * period;
  const y = v * period;
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const row0 = (y0 % period) * period;
  const row1 = ((y0 + 1) % period) * period;
  const left = x0 % period;
  const right = (x0 + 1) % period;
  const top = values[row0 + left] + (values[row0 + right] - values[row0 + left]) * sx;
  const bottom = values[row1 + left] + (values[row1 + right] - values[row1 + left]) * sx;
  return top + (bottom - top) * sy;
}

function noiseChannel(data, channel, seed) {
  const lattices = NOISE_OCTAVES.map((period, index) => lattice(period, seed + index * 97));
  const samples = new Float32Array(NOISE_SIZE * NOISE_SIZE);
  let low = Infinity;
  let high = -Infinity;
  for (let index = 0; index < samples.length; index += 1) {
    const u = (index % NOISE_SIZE) / NOISE_SIZE;
    const v = Math.floor(index / NOISE_SIZE) / NOISE_SIZE;
    let sum = 0;
    let weight = 0.5;
    for (let octave = 0; octave < NOISE_OCTAVES.length; octave += 1) {
      sum += sampleLattice(lattices[octave], NOISE_OCTAVES[octave], u, v) * weight;
      weight *= 0.5;
    }
    samples[index] = sum;
    low = Math.min(low, sum);
    high = Math.max(high, sum);
  }
  for (let index = 0; index < samples.length; index += 1) {
    data[index * 4 + channel] = Math.round(((samples[index] - low) / (high - low)) * 255);
  }
}

export function createNoiseTexture() {
  const data = new Uint8Array(NOISE_SIZE * NOISE_SIZE * 4).fill(255);
  noiseChannel(data, 0, 11);
  noiseChannel(data, 1, 503);
  const texture = new THREE.DataTexture(data, NOISE_SIZE, NOISE_SIZE);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

function displayColor(hex) {
  return new THREE.Vector3(((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255);
}

export function createSharedUniforms(noise) {
  return {
    noiseMap: { value: noise },
    time: { value: 0 },
    hotColors: { value: PALETTE_STOPS.map((stops) => displayColor(stops[0])) },
    midColors: { value: PALETTE_STOPS.map((stops) => displayColor(stops[1])) },
    coolColors: { value: PALETTE_STOPS.map((stops) => displayColor(stops[2])) },
  };
}

export function createBatch({ capacity, vertex, fragment, uniforms, renderOrder, screen = false }) {
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3),
  );
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  const data = new Float32Array(capacity * FLOATS_PER_INSTANCE);
  const buffer = new THREE.InstancedInterleavedBuffer(data, FLOATS_PER_INSTANCE, 1);
  buffer.setUsage(THREE.DynamicDrawUsage);
  for (let slot = 0; slot < 4; slot += 1) {
    geometry.setAttribute(`i${slot}`, new THREE.InterleavedBufferAttribute(buffer, 4, slot * 4));
  }
  geometry.instanceCount = 0;
  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: VERTEX_COMMON + vertex,
    fragmentShader: SHADER_COMMON + fragment,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: screen ? THREE.OneMinusSrcColorFactor : THREE.OneMinusSrcAlphaFactor,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = renderOrder;
  mesh.raycast = () => {};
  let count = 0;

  function begin() {
    count = 0;
  }

  function next() {
    if (count >= capacity) {
      return -1;
    }
    count += 1;
    return (count - 1) * FLOATS_PER_INSTANCE;
  }

  function end() {
    geometry.instanceCount = count;
    if (count > 0) {
      buffer.clearUpdateRanges();
      buffer.addUpdateRange(0, count * FLOATS_PER_INSTANCE);
      buffer.needsUpdate = true;
    }
  }

  function dispose() {
    geometry.dispose();
    material.dispose();
  }

  return { mesh, data, begin, next, end, dispose };
}
