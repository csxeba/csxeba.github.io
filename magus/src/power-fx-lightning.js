const MAIN_SEGMENTS = 16;
const BRANCHES = 4;
const BRANCH_SEGMENTS = 5;
const BRANCH_POINTS = BRANCH_SEGMENTS + 1;

export function createStrand() {
  return {
    main: new Float32Array((MAIN_SEGMENTS + 1) * 3),
    branches: new Float32Array(BRANCHES * BRANCH_POINTS * 3),
  };
}

export function shapeStrand(strand, from, to, amplitude, reach, random) {
  const { main, branches } = strand;
  const last = MAIN_SEGMENTS * 3;
  main[0] = from.x;
  main[1] = from.y;
  main[2] = from.z;
  main[last] = to.x;
  main[last + 1] = to.y;
  main[last + 2] = to.z;
  let offset = amplitude;
  for (let step = MAIN_SEGMENTS; step > 1; step /= 2) {
    const half = step / 2;
    for (let index = half; index < MAIN_SEGMENTS; index += step) {
      for (let axis = 0; axis < 3; axis += 1) {
        const middle = (main[(index - half) * 3 + axis] + main[(index + half) * 3 + axis]) / 2;
        main[index * 3 + axis] = middle + (random() * 2 - 1) * offset;
      }
    }
    offset *= 0.56;
  }
  for (let branch = 0; branch < BRANCHES; branch += 1) {
    const root = 2 + Math.floor(random() * (MAIN_SEGMENTS - 4));
    const base = branch * BRANCH_POINTS * 3;
    const length = reach * (0.4 + random() * 0.6);
    let dx = (to.x - from.x) * 0.25 + (random() * 2 - 1);
    let dy = (to.y - from.y) * 0.25 + (random() * 2 - 1) * 0.8;
    let dz = (to.z - from.z) * 0.25 + (random() * 2 - 1);
    const scale = length / (Math.hypot(dx, dy, dz) * BRANCH_SEGMENTS + 0.001);
    dx *= scale;
    dy *= scale;
    dz *= scale;
    for (let index = 0; index <= BRANCH_SEGMENTS; index += 1) {
      const jitter = index === 0 ? 0 : length * 0.13;
      const at = base + index * 3;
      branches[at] = main[root * 3] + dx * index + (random() * 2 - 1) * jitter;
      branches[at + 1] = Math.max(0.03, main[root * 3 + 1] + dy * index + (random() * 2 - 1) * jitter);
      branches[at + 2] = main[root * 3 + 2] + dz * index + (random() * 2 - 1) * jitter;
    }
  }
}

function drawPath(stage, points, base, segments, width, taper, alpha) {
  for (let index = 0; index < segments; index += 1) {
    const at = base + index * 3;
    const fade = 1 - (index / segments) * taper;
    stage.segment(
      points[at],
      points[at + 1],
      points[at + 2],
      points[at + 3],
      points[at + 4],
      points[at + 5],
      width * fade,
      alpha * fade,
    );
  }
}

export function drawStrand(stage, strand, width, alpha, branchAlpha = 0.75) {
  drawPath(stage, strand.main, 0, MAIN_SEGMENTS, width, 0.15, alpha);
  if (branchAlpha > 0) {
    for (let branch = 0; branch < BRANCHES; branch += 1) {
      const base = branch * BRANCH_POINTS * 3;
      drawPath(stage, strand.branches, base, BRANCH_SEGMENTS, width * 0.6, 0.75, alpha * branchAlpha);
    }
  }
}
