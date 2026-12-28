import { createBatch } from "./power-fx-batch.js";

export const SHEET = { flame: 0, shaft: 1 };

const SHEET_VERTEX = `
void main() {
  vUv = vec2(position.x, position.y * 0.5 + 0.5);
  vA = i1;
  vB = i2;
  vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 world = i0.xyz + right * position.x * i0.w;
  world.y += vUv.y * i1.x;
  world.xz += i1.yz * vUv.y * vUv.y;
  vec4 center = viewMatrix * vec4(world, 1.0);
  center.z += 0.12;
  gl_Position = projectionMatrix * center;
}
`;

const SHEET_FRAGMENT = `
void main() {
  float x = vUv.x;
  float y = vUv.y;
  float seed = vB.z;
  float alpha;
  float heat;
  if (vA.w < 0.5) {
    float speed = time * 0.85;
    float sway = texture2D(noiseMap, vec2(seed * 0.37 + x * 0.06, y * 0.24 - speed * 0.6 + seed)).r - 0.5;
    float lick = texture2D(noiseMap, vec2(x * 0.2 + seed, y * 0.22 - speed + seed * 3.1)).g;
    float px = x + sway * (0.25 + y) * 1.7;
    float width = mix(0.85, 0.12, pow(y, 0.8)) * smoothstep(-0.2, 0.16, y);
    float body = 1.0 - abs(px) / width;
    float field = body * 0.85 + (lick - 0.58) * 2.3 * (0.3 + y) + 0.2 - y * 0.35;
    alpha = smoothstep(0.0, 0.3, field) * smoothstep(1.0, 0.8, y) * smoothstep(1.0, 0.8, abs(x));
    heat = field * 0.85 + 0.12 - y * 0.3;
    alpha *= smoothstep(0.0, 0.18, y);
  } else {
    float streak = texture2D(noiseMap, vec2(x * 0.22 + seed, time * 0.05 + seed)).r;
    float fine = texture2D(noiseMap, vec2(x * 0.7 - time * 0.03, seed)).g;
    float core = 1.0 - x * x;
    alpha = core * core * (0.3 + streak * 0.65 + fine * 0.25);
    alpha *= smoothstep(1.0, 0.25, y) * smoothstep(0.0, 0.05, y);
    alpha = clamp(alpha + pow(core, 14.0) * 0.55 * smoothstep(1.0, 0.4, y), 0.0, 1.0);
    heat = core * 0.55 + pow(core, 10.0) * 0.5;
  }
  alpha *= vB.y;
  if (alpha < 0.004) discard;
  vec3 color = ramp(vB.x, clamp(heat, 0.0, 1.0));
  gl_FragColor = vec4(color * alpha, alpha * (1.0 - vB.w));
}
`;

export function createSheetBatch(capacity, uniforms) {
  return createBatch({ capacity, vertex: SHEET_VERTEX, fragment: SHEET_FRAGMENT, uniforms, renderOrder: 22 });
}

export function writeSheet(batch, kind, x, y, z, width, height, leanX, leanZ, palette, alpha, seed, solid) {
  const at = batch.next();
  if (at < 0) {
    return;
  }
  const { data } = batch;
  data[at] = x;
  data[at + 1] = y;
  data[at + 2] = z;
  data[at + 3] = width;
  data[at + 4] = height;
  data[at + 5] = leanX;
  data[at + 6] = leanZ;
  data[at + 7] = kind;
  data[at + 8] = palette;
  data[at + 9] = alpha;
  data[at + 10] = seed;
  data[at + 11] = 1 - solid;
}
