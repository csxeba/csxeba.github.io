import { isAttackViewKind, runAttackCinematicView } from "./attack-cinematic-view.js";

const OVERLAY_CLASS = "dice-cinematic-overlay";
const CARD_CLASS = "dice-cinematic-card";
const FOCUS_MS = 320;
const FRAMING_FRACTION = 0.8;
const FRAMING_PADDING_CELLS = 0.5;
const FADE_MS = 220;
const ROLL_MS = 900;
const SETTLE_MS = 460;
const INTRO_MS = 140;
const STATE_ENTRY_MS = 1000;
const DIE_SIZE = 108;
export const D10_APEX_HEIGHT = 1.08;
export const D10_RING_HEIGHT = D10_APEX_HEIGHT * Math.tan(Math.PI / 10) ** 2;
const TAU = Math.PI * 2;
const GRAVITY = -26;
const RESTITUTION = 0.42;
const MIN_BOUNCE = 1.4;
const TENS_LABELS = ["00", "10", "20", "30", "40", "50", "60", "70", "80", "90"];
const ONES_LABELS = ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9"];
const D6_LABELS = ["1", "2", "3", "4", "5", "6"];
const D10_ONE_TO_TEN_LABELS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "10"];

const POISON_SVG = `<svg class="dice-poison" viewBox="0 0 120 120" aria-hidden="true" focusable="false">
<path class="dice-poison-blade" d="M18 18 L34 20 L76 62 L66 72 L24 30 Z"/>
<path class="dice-poison-guard" d="M58 82 L86 54"/>
<path class="dice-poison-grip" d="M74 70 L96 92"/>
<path class="dice-poison-drop dice-poison-drop-first" d="M22 34 C 30 46, 34 52, 28 58 C 20 62, 14 54, 22 34 Z"/>
<path class="dice-poison-drop dice-poison-drop-second" d="M42 54 C 48 64, 50 68, 46 72 C 40 76, 34 68, 42 54 Z"/>
<ellipse class="dice-poison-wound" cx="30" cy="100" rx="24" ry="8"/>
</svg>`;

const SWORD_SVG = `<svg class="dice-sword" viewBox="0 0 120 120" aria-hidden="true" focusable="false">
<path class="dice-sword-slash" d="M8 104 C 34 92, 74 54, 112 16"/>
<g class="dice-sword-blade">
<path class="dice-sword-steel" d="M60 6 L70 30 L67 76 L60 88 L53 76 L50 30 Z"/>
<path class="dice-sword-edge" d="M60 9 L60 84"/>
<rect class="dice-sword-guard" x="34" y="78" width="52" height="9" rx="4.5"/>
<rect class="dice-sword-grip" x="55" y="87" width="10" height="22" rx="4"/>
<circle class="dice-sword-pommel" cx="60" cy="112" r="6"/>
</g>
</svg>`;


function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className !== undefined) {
    node.className = className;
  }
  if (text !== undefined) {
    node.textContent = text;
  }
  return node;
}

function clampNumber(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function projectedY(centerY, upDistance, factor, lift) {
  return centerY - upDistance * factor - lift;
}

export function hasDiceRoll(cinematic) {
  if (cinematic === null || cinematic === undefined) {
    return false;
  }
  if (cinematic.diceMode === "none") {
    return false;
  }
  if (Array.isArray(cinematic.dice) && cinematic.dice.length > 0) {
    return true;
  }
  return cinematic.tens !== null && cinematic.tens !== undefined &&
    cinematic.ones !== null && cinematic.ones !== undefined;
}

function vectorLength(vector) {
  return Math.hypot(vector[0], vector[1], vector[2]) || 1;
}

function normalize(vector) {
  const length = vectorLength(vector);
  return [vector[0] / length, vector[1] / length, vector[2] / length];
}

function subtract(left, right) {
  return [left[0] - right[0], left[1] - right[1], left[2] - right[2]];
}

function add(left, right) {
  return [left[0] + right[0], left[1] + right[1], left[2] + right[2]];
}

function multiply(vector, factor) {
  return [vector[0] * factor, vector[1] * factor, vector[2] * factor];
}

function dot(left, right) {
  return left[0] * right[0] + left[1] * right[1] + left[2] * right[2];
}

function cross(left, right) {
  return [
    left[1] * right[2] - left[2] * right[1],
    left[2] * right[0] - left[0] * right[2],
    left[0] * right[1] - left[1] * right[0],
  ];
}

function quatFromAxisAngle(axis, angle) {
  const half = angle / 2;
  const sine = Math.sin(half);
  return [axis[0] * sine, axis[1] * sine, axis[2] * sine, Math.cos(half)];
}

function quatMultiply(left, right) {
  return [
    left[3] * right[0] + left[0] * right[3] + left[1] * right[2] - left[2] * right[1],
    left[3] * right[1] + left[1] * right[3] + left[2] * right[0] - left[0] * right[2],
    left[3] * right[2] + left[2] * right[3] + left[0] * right[1] - left[1] * right[0],
    left[3] * right[3] - left[0] * right[0] - left[1] * right[1] - left[2] * right[2],
  ];
}

function quatNormalize(quaternion) {
  const length = Math.hypot(quaternion[0], quaternion[1], quaternion[2], quaternion[3]) || 1;
  return [
    quaternion[0] / length,
    quaternion[1] / length,
    quaternion[2] / length,
    quaternion[3] / length,
  ];
}

function quatSlerp(from, to, tween) {
  let target = to;
  let cosine =
    from[0] * to[0] + from[1] * to[1] + from[2] * to[2] + from[3] * to[3];
  if (cosine < 0) {
    target = [-to[0], -to[1], -to[2], -to[3]];
    cosine = -cosine;
  }
  if (cosine > 0.9995) {
    return quatNormalize([
      from[0] + (target[0] - from[0]) * tween,
      from[1] + (target[1] - from[1]) * tween,
      from[2] + (target[2] - from[2]) * tween,
      from[3] + (target[3] - from[3]) * tween,
    ]);
  }
  const angle = Math.acos(clampNumber(cosine, -1, 1));
  const sine = Math.sin(angle);
  const fromWeight = Math.sin((1 - tween) * angle) / sine;
  const toWeight = Math.sin(tween * angle) / sine;
  return quatNormalize([
    from[0] * fromWeight + target[0] * toWeight,
    from[1] * fromWeight + target[1] * toWeight,
    from[2] * fromWeight + target[2] * toWeight,
    from[3] * fromWeight + target[3] * toWeight,
  ]);
}

function quatToMatrix(quaternion) {
  const [x, y, z, w] = quaternion;
  return [
    1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w),
    2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w),
    2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y),
  ];
}

function quatFromMatrix(matrix) {
  const trace = matrix[0] + matrix[4] + matrix[8];
  if (trace > 0) {
    const scale = Math.sqrt(trace + 1) * 2;
    return quatNormalize([
      (matrix[7] - matrix[5]) / scale,
      (matrix[2] - matrix[6]) / scale,
      (matrix[3] - matrix[1]) / scale,
      0.25 * scale,
    ]);
  }
  if (matrix[0] > matrix[4] && matrix[0] > matrix[8]) {
    const scale = Math.sqrt(1 + matrix[0] - matrix[4] - matrix[8]) * 2;
    return quatNormalize([
      0.25 * scale,
      (matrix[1] + matrix[3]) / scale,
      (matrix[2] + matrix[6]) / scale,
      (matrix[7] - matrix[5]) / scale,
    ]);
  }
  if (matrix[4] > matrix[8]) {
    const scale = Math.sqrt(1 + matrix[4] - matrix[0] - matrix[8]) * 2;
    return quatNormalize([
      (matrix[1] + matrix[3]) / scale,
      0.25 * scale,
      (matrix[5] + matrix[7]) / scale,
      (matrix[2] - matrix[6]) / scale,
    ]);
  }
  const scale = Math.sqrt(1 + matrix[8] - matrix[0] - matrix[4]) * 2;
  return quatNormalize([
    (matrix[2] + matrix[6]) / scale,
    (matrix[5] + matrix[7]) / scale,
    0.25 * scale,
    (matrix[3] - matrix[1]) / scale,
  ]);
}

function rotateByMatrix(matrix, vector) {
  return [
    matrix[0] * vector[0] + matrix[1] * vector[1] + matrix[2] * vector[2],
    matrix[3] * vector[0] + matrix[4] * vector[1] + matrix[5] * vector[2],
    matrix[6] * vector[0] + matrix[7] * vector[1] + matrix[8] * vector[2],
  ];
}

function newellNormal(vertices) {
  const normal = [0, 0, 0];
  for (let index = 0; index < vertices.length; index += 1) {
    const current = vertices[index];
    const next = vertices[(index + 1) % vertices.length];
    normal[0] += (current[1] - next[1]) * (current[2] + next[2]);
    normal[1] += (current[2] - next[2]) * (current[0] + next[0]);
    normal[2] += (current[0] - next[0]) * (current[1] + next[1]);
  }
  return normalize(normal);
}

function centroidOf(vertices) {
  const total = vertices.reduce(
    (sum, vertex) => [sum[0] + vertex[0], sum[1] + vertex[1], sum[2] + vertex[2]],
    [0, 0, 0],
  );
  return [total[0] / vertices.length, total[1] / vertices.length, total[2] / vertices.length];
}

function makeFace(vertices, upTarget, label, index) {
  const centroid = centroidOf(vertices);
  let normal = newellNormal(vertices);
  let ordered = vertices;
  if (dot(normal, centroid) < 0) {
    normal = multiply(normal, -1);
    ordered = [...vertices].reverse();
  }
  const rawUp = subtract(upTarget, centroid);
  const projectedUp = subtract(rawUp, multiply(normal, dot(rawUp, normal)));
  const up = vectorLength(projectedUp) > 1e-6 ? normalize(projectedUp) : [0, 1, 0];
  return { vertices: ordered, centroid, normal, up, label, index };
}

export function buildD10Faces(labels) {
  const ringRadius = 1;
  const ringHeight = D10_RING_HEIGHT;
  const apexHeight = D10_APEX_HEIGHT;
  const top = [0, apexHeight, 0];
  const bottom = [0, -apexHeight, 0];
  const upper = [];
  const lower = [];
  for (let index = 0; index < 5; index += 1) {
    const angle = (index / 5) * TAU;
    upper.push([
      Math.cos(angle) * ringRadius,
      ringHeight,
      Math.sin(angle) * ringRadius,
    ]);
    const offset = angle + TAU / 10;
    lower.push([
      Math.cos(offset) * ringRadius,
      -ringHeight,
      Math.sin(offset) * ringRadius,
    ]);
  }
  const raw = [];
  for (let index = 0; index < 5; index += 1) {
    raw.push({
      vertices: [top, upper[index], lower[index], upper[(index + 1) % 5]],
      upTarget: top,
    });
    raw.push({
      vertices: [bottom, lower[index], upper[(index + 1) % 5], lower[(index + 1) % 5]],
      upTarget: bottom,
    });
  }
  return raw.map((entry, position) =>
    makeFace(entry.vertices, entry.upTarget, labels[position], position),
  );
}

export function buildD6Faces(labels) {
  const h = 0.72;
  const raw = [
    {
      vertices: [[-h, -h, h], [h, -h, h], [h, h, h], [-h, h, h]],
      upTarget: [0, 1, 0],
    },
    {
      vertices: [[h, -h, -h], [-h, -h, -h], [-h, h, -h], [h, h, -h]],
      upTarget: [0, 1, 0],
    },
    {
      vertices: [[h, -h, h], [h, -h, -h], [h, h, -h], [h, h, h]],
      upTarget: [0, 1, 0],
    },
    {
      vertices: [[-h, -h, -h], [-h, -h, h], [-h, h, h], [-h, h, -h]],
      upTarget: [0, 1, 0],
    },
    {
      vertices: [[-h, h, h], [h, h, h], [h, h, -h], [-h, h, -h]],
      upTarget: [0, 0, -1],
    },
    {
      vertices: [[-h, -h, -h], [h, -h, -h], [h, -h, h], [-h, -h, h]],
      upTarget: [0, 0, 1],
    },
  ];
  return raw.map((entry, position) =>
    makeFace(entry.vertices, entry.upTarget, labels[position], position),
  );
}

function faceQuaternion(face) {
  const normal = face.normal;
  const up = normalize(subtract(face.up, multiply(normal, dot(face.up, normal))));
  const side = cross(normal, up);
  return quatFromMatrix([
    -side[0], -side[1], -side[2],
    up[0], up[1], up[2],
    normal[0], normal[1], normal[2],
  ]);
}

function polygonArea(points) {
  let total = 0;
  for (let index = 0; index < points.length; index += 1) {
    const current = points[index];
    const next = points[(index + 1) % points.length];
    total += current.x * next.y - next.x * current.y;
  }
  return total / 2;
}

function prefersReducedMotion(view) {
  return typeof view.matchMedia === "function"
    ? view.matchMedia("(prefers-reduced-motion: reduce)").matches
    : false;
}

function createRandom(seed) {
  let state = (seed >>> 0) + 0x9e3779b9;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

export function createDie(canvas, labels, view, shapeOrOptions = "d10", extraOptions = {}) {
  const optionSource =
    shapeOrOptions !== null && typeof shapeOrOptions === "object"
      ? shapeOrOptions
      : extraOptions;
  const shape =
    typeof shapeOrOptions === "string"
      ? shapeOrOptions
      : typeof optionSource.shape === "string"
        ? optionSource.shape
        : "d10";
  const size =
    Number.isFinite(optionSource.size) && optionSource.size > 0
      ? optionSource.size
      : DIE_SIZE;
  const hue = Number.isFinite(optionSource.hue) ? optionSource.hue : 43;
  const saturation = Number.isFinite(optionSource.saturation)
    ? optionSource.saturation
    : 62;
  const glowColor =
    typeof optionSource.glow === "string"
      ? optionSource.glow
      : "rgba(255, 222, 132, 0.95)";
  if (Number.isFinite(optionSource.size) && canvas.style !== undefined) {
    canvas.style.width = `${size}px`;
    canvas.style.height = `${size}px`;
  }
  const context = typeof canvas.getContext === "function" ? canvas.getContext("2d") : null;
  const faces = shape === "d6" ? buildD6Faces(labels) : buildD10Faces(labels);
  let quaternion = quatFromMatrix([1, 0, 0, 0, 1, 0, 0, 0, 1]);
  let settleFrom = quaternion;
  let targetQuaternion = quaternion;
  let targetFace = 0;
  let phase = "idle";
  let spinAxis = [0, 1, 0];
  let spinSpeed = 0;
  let height = 0;
  let velocity = 0;
  let settleStart = 0;
  let pixelRatio = 1;

  function resize() {
    pixelRatio =
      typeof view.devicePixelRatio === "number" ? Math.min(view.devicePixelRatio, 2) : 1;
    canvas.width = Math.round(size * pixelRatio);
    canvas.height = Math.round(size * pixelRatio);
  }

  function projectFactory(eye, forward, right, up, centerX, centerY, lift) {
    const focal = size * 1.35;
    return (point) => {
      const relative = subtract(point, eye);
      const depth = dot(relative, forward);
      const factor = focal / Math.max(0.2, depth);
      return {
        x: centerX + dot(relative, right) * factor,
        y: projectedY(centerY, dot(relative, up), factor, lift),
        depth,
      };
    };
  }

  function draw() {
    if (context === null) {
      return;
    }
    context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    context.clearRect(0, 0, size, size);
    const matrix = quatToMatrix(quaternion);
    const eye = [0, 1.62, 4.4];
    const look = [0, 0.05, 0];
    const forward = normalize(subtract(look, eye));
    const right = normalize(cross(forward, [0, 1, 0]));
    const up = cross(right, forward);
    const centerX = size / 2;
    const centerY = size * 0.55;
    const lift = clampNumber(height, 0, 2) * size * 0.14;
    const project = projectFactory(eye, forward, right, up, centerX, centerY, lift);
    const light = normalize([-0.45, 0.8, 0.6]);
    const shadowScale = 1 - clampNumber(height, 0, 2) * 0.12;

    context.save();
    context.globalAlpha = 0.34 * shadowScale;
    context.fillStyle = "rgba(0, 0, 0, 0.85)";
    context.beginPath();
    context.ellipse(
      centerX,
      centerY + size * 0.34,
      size * 0.3 * shadowScale,
      size * 0.1 * shadowScale,
      0,
      0,
      TAU,
    );
    context.fill();
    context.restore();

    const prepared = faces.map((face) => {
      const vertices = face.vertices.map((vertex) => rotateByMatrix(matrix, vertex));
      const centroid = rotateByMatrix(matrix, face.centroid);
      const normal = rotateByMatrix(matrix, face.normal);
      const upVector = rotateByMatrix(matrix, face.up);
      const points = vertices.map(project);
      const depth =
        points.reduce((sum, point) => sum + point.depth, 0) / points.length;
      const facing = dot(normal, normalize(subtract(eye, centroid)));
      return { face, points, centroid, normal, upVector, depth, facing };
    });
    const visible = prepared
      .filter((entry) => entry.facing > 0.06)
      .sort((left, rightEntry) => rightEntry.depth - left.depth);

    for (const entry of visible) {
      const face = entry.face;
      const brightness = 0.32 + 0.68 * Math.max(0, dot(entry.normal, light));
      const lightness = 24 + brightness * 38;
      context.beginPath();
      context.moveTo(entry.points[0].x, entry.points[0].y);
      for (let index = 1; index < entry.points.length; index += 1) {
        context.lineTo(entry.points[index].x, entry.points[index].y);
      }
      context.closePath();
      context.fillStyle = `hsl(${hue}, ${saturation}%, ${lightness.toFixed(1)}%)`;
      if (phase === "rest" && face.index === targetFace) {
        context.save();
        context.shadowColor = glowColor;
        context.shadowBlur = 20;
        context.fill();
        context.restore();
      } else {
        context.fill();
      }
      context.lineWidth = 1.1;
      context.strokeStyle = "rgba(64, 42, 9, 0.9)";
      context.stroke();

      if (entry.facing > 0.4) {
        const center = project(entry.centroid);
        const upTip = project(add(entry.centroid, multiply(entry.upVector, 0.22)));
        const dx = upTip.x - center.x;
        const dy = upTip.y - center.y;
        const angle = Math.hypot(dx, dy) > 0.5 ? Math.atan2(dx, -dy) : 0;
        const area = Math.abs(polygonArea(entry.points));
        const fontSize = clampNumber(Math.sqrt(area) * 0.46, 8, 22);
        context.save();
        context.translate(center.x, center.y);
        context.rotate(angle);
        context.font = `700 ${fontSize.toFixed(1)}px Georgia, "Times New Roman", serif`;
        context.textAlign = "center";
        context.textBaseline = "middle";
        context.fillStyle = "#2b1d05";
        context.shadowColor = "rgba(255, 244, 200, 0.55)";
        context.shadowBlur = 1;
        context.fillText(face.label, 0, 0);
        context.restore();
      }
    }
  }

  function step(now, deltaMs) {
    if (context === null) {
      return;
    }
    const delta = clampNumber(deltaMs / 1000, 0, 0.05);
    if (phase === "tumble" || phase === "settle") {
      velocity += GRAVITY * delta;
      height += velocity * delta;
      if (height <= 0) {
        height = 0;
        velocity = Math.abs(velocity) > MIN_BOUNCE ? -velocity * RESTITUTION : 0;
      }
    }
    if (phase === "tumble") {
      const spin = quatFromAxisAngle(spinAxis, spinSpeed * delta);
      quaternion = quatNormalize(quatMultiply(spin, quaternion));
    } else if (phase === "settle") {
      const progress = clampNumber((now - settleStart) / SETTLE_MS, 0, 1);
      const eased = 1 - (1 - progress) * (1 - progress) * (1 - progress);
      quaternion = quatSlerp(settleFrom, targetQuaternion, eased);
      if (progress >= 1) {
        quaternion = targetQuaternion;
        height = 0;
        velocity = 0;
        phase = "rest";
        canvas.classList.add("is-landed");
      }
    }
    draw();
  }

  function roll(valueIndex, seed) {
    targetFace = clampNumber(Math.round(valueIndex), 0, faces.length - 1);
    targetQuaternion = faceQuaternion(faces[targetFace]);
    canvas.classList.remove("is-landed");
    if (prefersReducedMotion(view)) {
      quaternion = targetQuaternion;
      height = 0;
      velocity = 0;
      phase = "rest";
      canvas.classList.add("is-landed");
      draw();
      return;
    }
    quaternion = quatFromMatrix([1, 0, 0, 0, 1, 0, 0, 0, 1]);
    const random = createRandom(seed);
    spinAxis = normalize([random() * 2 - 1, random() * 2 - 1, random() * 2 - 1]);
    spinSpeed = 8 + random() * 6;
    height = 1.2;
    velocity = 0;
    phase = "tumble";
    draw();
  }

  function land() {
    if (phase === "rest") {
      return;
    }
    if (prefersReducedMotion(view)) {
      quaternion = targetQuaternion;
      height = 0;
      velocity = 0;
      phase = "rest";
      canvas.classList.add("is-landed");
      draw();
      return;
    }
    settleFrom = quaternion;
    settleStart = view.performance.now();
    phase = "settle";
  }

  function reset() {
    phase = "idle";
    height = 0;
    velocity = 0;
    settleFrom = quaternion;
    canvas.classList.remove("is-landed");
    draw();
  }

  function isAnimating() {
    return phase === "tumble" || phase === "settle";
  }

  resize();
  draw();

  return { resize, roll, land, reset, step, isAnimating };
}

function labelIndex(labels, label) {
  const index = labels.indexOf(label);
  return index < 0 ? 0 : index;
}

function cellSpan(left, right) {
  if (!Array.isArray(left) || !Array.isArray(right)) {
    return 1;
  }
  return Math.max(Math.abs(left[0] - right[0]), Math.abs(left[1] - right[1]));
}

function cameraZoom(cinematic) {
  const span = cellSpan(cinematic.attackerCell, cinematic.defenderCell);
  const preferred = cinematic.isRanged ? 1.25 : 1.85;
  const fitted = 9 / (span + 4) + 0.35;
  return clampNumber(Math.min(preferred, fitted), 0.8, 2.4);
}

export function createDiceCinematic(container, options = {}) {
  const host =
    container ?? (typeof document !== "undefined" ? document.body : null);
  const view = typeof window !== "undefined" ? window : globalThis;
  const portraitIcon =
    typeof options?.portraitIcon === "function" ? options.portraitIcon : null;
  let overlay = null;
  let card = null;
  let headerNode = null;
  let badgesNode = null;
  let formulaNode = null;
  let iconNode = null;
  let titleNode = null;
  let subtitleNode = null;
  let rowNode = null;
  let footerNode = null;
  let activeDice = [];
  let frameHandle = null;
  let lastFrame = 0;
  let runId = 0;
  let activeResolve = null;
  let activeScene = null;
  let focusedCells = null;
  let cameraScene = null;
  let disposed = false;
  const timers = new Map();

  function ensureMounted() {
    if (overlay !== null || typeof document === "undefined" || host === null) {
      return;
    }
    overlay = element("div", OVERLAY_CLASS);
    overlay.setAttribute("aria-hidden", "true");
    card = element("div", CARD_CLASS);
    headerNode = element("div", "dice-header");
    badgesNode = element("div", "dice-badges");
    formulaNode = element("div", "dice-formula");
    iconNode = element("div", "dice-icon");
    titleNode = element("div", "dice-title");
    subtitleNode = element("div", "dice-subtitle");
    rowNode = element("div", "dice-row");
    footerNode = element("div", "dice-footer");
    card.append(
      headerNode,
      badgesNode,
      formulaNode,
      iconNode,
      titleNode,
      rowNode,
      subtitleNode,
      footerNode,
    );
    overlay.append(card);
    host.append(overlay);
  }

  function setIcon(cinematic) {
    if (iconNode === null) {
      return;
    }
    iconNode.replaceChildren();
    iconNode.className = "dice-icon";
    if (cinematic.icon === "sword") {
      iconNode.classList.add("is-sword");
      iconNode.innerHTML = SWORD_SVG;
    } else if (cinematic.icon === "poison") {
      iconNode.classList.add("is-poison");
      iconNode.innerHTML = POISON_SVG;
    } else if (
      cinematic.icon === "power" ||
      cinematic.kind === "power" ||
      cinematic.kind === "power_resist"
    ) {
      iconNode.classList.add("is-power");
      iconNode.textContent = "✧";
    }
  }

  function stopDiceLoop() {
    if (frameHandle !== null) {
      view.cancelAnimationFrame?.(frameHandle);
      frameHandle = null;
    }
    lastFrame = 0;
  }

  function diceAnimating() {
    return activeDice.some((die) => die.isAnimating());
  }

  function tick(now) {
    const delta = lastFrame === 0 ? 16 : now - lastFrame;
    lastFrame = now;
    for (const die of activeDice) {
      die.step(now, delta);
    }
    if (diceAnimating()) {
      frameHandle = view.requestAnimationFrame(tick);
    } else {
      frameHandle = null;
      lastFrame = 0;
    }
  }

  function startDiceLoop() {
    if (frameHandle !== null) {
      return;
    }
    lastFrame = 0;
    frameHandle = view.requestAnimationFrame(tick);
  }

  function resetDice() {
    stopDiceLoop();
    for (const die of activeDice) {
      die.reset();
    }
  }

  function seedFor(cinematic, index) {
    const base = Number.isFinite(cinematic.k100Value)
      ? cinematic.k100Value
      : (cinematic.dice?.[index]?.value ?? 1);
    return base * 31 + index * 17 + (cinematic.isDoubleZero ? 7 : 0);
  }

  function mountDieSlot(dieLabel, labels, value, index, cinematic, shape) {
    const canvasNode = element("canvas", "dice-canvas");
    canvasNode.setAttribute("aria-hidden", "true");
    const slot = element("div", "dice-slot");
    slot.append(canvasNode, element("span", "dice-die-label", dieLabel));
    rowNode.append(slot);
    const die = createDie(canvasNode, labels, view, shape);
    activeDice.push(die);
    die.roll(labelIndex(labels, value), seedFor(cinematic, index));
  }

  function startRolling(cinematic) {
    resetDice();
    activeDice = [];
    card?.classList.remove("is-action-card");
    card?.replaceChildren(
      headerNode,
      badgesNode,
      formulaNode,
      iconNode,
      titleNode,
      rowNode,
      subtitleNode,
      footerNode,
    );
    rowNode?.replaceChildren();
    titleNode.textContent = typeof cinematic.title === "string" ? cinematic.title : "";
    subtitleNode.textContent =
      typeof cinematic.subtitle === "string" ? cinematic.subtitle : "";
    const headerText = typeof cinematic.header === "string" ? cinematic.header : "";
    headerNode.textContent = headerText;
    headerNode.hidden = headerText === "";
    const badges = Array.isArray(cinematic.badges)
      ? cinematic.badges.filter((badge) => typeof badge === "string" && badge.length > 0)
      : [];
    badgesNode.replaceChildren(
      ...badges.map((badge) => element("span", "dice-badge", badge)),
    );
    badgesNode.hidden = badges.length === 0;
    const formula = typeof cinematic.formula === "string" ? cinematic.formula : "";
    formulaNode.textContent = formula;
    formulaNode.hidden = formula === "";
    const footerLines = Array.isArray(cinematic.footer)
      ? cinematic.footer.filter((line) => typeof line === "string" && line.length > 0)
      : [];
    footerNode.replaceChildren(
      ...footerLines.map((line) => element("div", "dice-footer-line", line)),
    );
    footerNode.hidden = footerLines.length === 0;
    setIcon(cinematic);
    overlay.classList.add("is-visible");
    overlay.setAttribute("aria-hidden", "false");
    const showDice = hasDiceRoll(cinematic);
    const hasDamageDice = Array.isArray(cinematic.dice) && cinematic.dice.length > 0;
    const diceCount = hasDamageDice ? cinematic.dice.length : showDice ? 2 : 0;
    if (rowNode !== null) {
      rowNode.hidden = !showDice;
      rowNode.classList.toggle("is-dense", diceCount === 4);
      rowNode.classList.toggle("is-packed", diceCount > 4);
    }
    if (!showDice || rowNode === null) {
      return;
    }
    if (hasDamageDice) {
      cinematic.dice.forEach((entry, index) => {
        const isD6 = entry.sides === 6;
        const labels = isD6 ? D6_LABELS : D10_ONE_TO_TEN_LABELS;
        const value = String(entry.label ?? entry.value ?? labels[0]);
        mountDieSlot(
          entry.tag,
          labels,
          value,
          index,
          cinematic,
          isD6 ? "d6" : "d10",
        );
      });
    } else {
      mountDieSlot("TÍZES", TENS_LABELS, cinematic.tens, 0, cinematic, "d10");
      mountDieSlot("EGYES", ONES_LABELS, cinematic.ones, 1, cinematic, "d10");
    }
    startDiceLoop();
  }

  function landDice() {
    for (const die of activeDice) {
      die.land();
    }
    startDiceLoop();
  }

  function hideCard() {
    if (overlay !== null) {
      overlay.classList.remove("is-visible");
      overlay.setAttribute("aria-hidden", "true");
    }
    resetDice();
  }

  function showStateEntry(entry) {
    if (headerNode !== null) {
      const headerText = typeof entry?.header === "string" ? entry.header : "";
      headerNode.textContent = headerText;
      headerNode.hidden = headerText === "";
    }
    if (subtitleNode !== null) {
      subtitleNode.textContent =
        typeof entry?.subtitle === "string" ? entry.subtitle : "";
    }
  }

  function entryFigureKey(entry) {
    const actorId = entry?.actorId ?? null;
    if (actorId !== null && actorId !== "") {
      return `id:${actorId}`;
    }
    const cell = Array.isArray(entry?.cell) ? entry.cell : null;
    return cell === null ? null : `cell:${cell[0]},${cell[1]}`;
  }

  function revealOverlay() {
    if (overlay === null) {
      return;
    }
    overlay.classList.add("is-visible");
    overlay.setAttribute("aria-hidden", "false");
  }

  const diceController = {
    create({ labels, shape = "d10", options: dieOptions = {}, className = "dice-canvas" }) {
      const canvasNode = element("canvas", className);
      canvasNode.setAttribute("aria-hidden", "true");
      const die = createDie(canvasNode, labels, view, shape, dieOptions);
      activeDice.push(die);
      return { canvas: canvasNode, die, labels };
    },
    roll(target, value, seed) {
      target.die.roll(labelIndex(target.labels, String(value)), seed);
    },
    landAll() {
      landDice();
    },
    startLoop() {
      startDiceLoop();
    },
  };

  function wait(id, durationMs) {
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        timers.delete(timer);
        resolve(id === runId && !disposed);
      }, durationMs);
      timers.set(timer, resolve);
    });
  }

  function isAlive(id) {
    return id === runId && !disposed;
  }

  function settle(id, value) {
    if (id !== runId) {
      return;
    }
    const resolve = activeResolve;
    activeResolve = null;
    activeScene = null;
    if (resolve !== null) {
      resolve(value);
    }
  }

  function cellSignature(cells) {
    return cells
      .map((cell) => `${cell[0]},${cell[1]}`)
      .sort()
      .join("|");
  }

  function releaseCamera(scene3d = null) {
    const scene = scene3d ?? cameraScene;
    if (
      (focusedCells !== null || cameraScene !== null) &&
      scene !== null &&
      scene !== undefined &&
      typeof scene.clearFocus === "function"
    ) {
      scene.clearFocus({ durationMs: FOCUS_MS });
    }
    focusedCells = null;
    cameraScene = null;
  }

  function focusCamera(scene3d, cinematic, holdCamera) {
    if (scene3d === null || scene3d === undefined) {
      return false;
    }
    const attackerCell = cinematic.attackerCell ?? null;
    const defenderCell = cinematic.defenderCell ?? null;
    const focus = Array.isArray(cinematic.focus) ? cinematic.focus : null;
    const focusCells = Array.isArray(cinematic.focusCells) ? cinematic.focusCells : null;
    const held = holdCamera === true && focusedCells !== null && cameraScene === scene3d;
    if (
      focusCells !== null &&
      focusCells.length > 0 &&
      typeof scene3d.focusOnCells === "function"
    ) {
      const signature = cellSignature(focusCells);
      if (!held && (focusedCells !== signature || cameraScene !== scene3d)) {
        scene3d.focusOnCells(focusCells, {
          isRanged: cinematic.isRanged === true,
          fraction: FRAMING_FRACTION,
          paddingCells: FRAMING_PADDING_CELLS,
          durationMs: FOCUS_MS,
        });
        focusedCells = signature;
        cameraScene = scene3d;
      }
      return true;
    }
    if (
      attackerCell !== null &&
      defenderCell !== null &&
      typeof scene3d.focusOnCells === "function"
    ) {
      const cells = [attackerCell, defenderCell];
      const signature = cellSignature(cells);
      if (!held && (focusedCells !== signature || cameraScene !== scene3d)) {
        scene3d.focusOnCells(cells, {
          isRanged: cinematic.isRanged === true,
          fraction: FRAMING_FRACTION,
          paddingCells: FRAMING_PADDING_CELLS,
          durationMs: FOCUS_MS,
        });
        focusedCells = signature;
        cameraScene = scene3d;
      }
      return true;
    }
    if (focus !== null && typeof scene3d.focusOnCell === "function") {
      const signature = cellSignature([[focus[0], focus[1]]]);
      if (!held && (focusedCells !== signature || cameraScene !== scene3d)) {
        scene3d.focusOnCell(focus[0], focus[1], {
          zoom: cameraZoom(cinematic),
          durationMs: FOCUS_MS,
        });
        focusedCells = signature;
        cameraScene = scene3d;
      }
      return true;
    }
    return false;
  }

  function focusStateEntry(scene3d, entry, cinematic, holdCamera) {
    if (
      scene3d === null ||
      scene3d === undefined ||
      typeof scene3d.focusOnCell !== "function"
    ) {
      return false;
    }
    const cell = Array.isArray(entry?.cell) ? entry.cell : null;
    if (cell === null) {
      return false;
    }
    const signature = cellSignature([[cell[0], cell[1]]]);
    const held = holdCamera === true && focusedCells !== null && cameraScene === scene3d;
    if (!held && (focusedCells !== signature || cameraScene !== scene3d)) {
      scene3d.focusOnCell(cell[0], cell[1], {
        zoom: cameraZoom(cinematic),
        durationMs: FOCUS_MS,
      });
      focusedCells = signature;
      cameraScene = scene3d;
    }
    return true;
  }

  function cancelActive({ restoreCamera }) {
    runId += 1;
    stopDiceLoop();
    for (const [timer, resolve] of timers) {
      clearTimeout(timer);
      resolve(false);
    }
    timers.clear();
    const scene = activeScene;
    activeScene = null;
    if (scene !== null) {
      if (typeof scene.setTimeScale === "function") {
        scene.setTimeScale(1);
      }
    }
    if (restoreCamera) {
      releaseCamera(scene ?? cameraScene);
    }
    const resolve = activeResolve;
    activeResolve = null;
    if (resolve !== null) {
      resolve(null);
    }
    hideCard();
  }

  function failRun(id, scene3d) {
    if (id !== runId) {
      return;
    }
    activeScene = null;
    if (scene3d !== null) {
      if (typeof scene3d.setTimeScale === "function") {
        scene3d.setTimeScale(1);
      }
    }
    releaseCamera(scene3d ?? cameraScene);
    hideCard();
    settle(id, null);
  }

  async function run(id, cinematic, scene3d, holdCamera, hidden, iconResolver) {
    const entries =
      Array.isArray(cinematic.entries) && cinematic.entries.length > 0
        ? cinematic.entries
        : null;
    const didFocus =
      entries === null
        ? focusCamera(scene3d, cinematic, holdCamera)
        : focusStateEntry(scene3d, entries[0] ?? null, cinematic, holdCamera);
    if (!(await wait(id, INTRO_MS)) || !isAlive(id)) {
      return;
    }
    if (isAttackViewKind(cinematic.kind)) {
      resetDice();
      activeDice = [];
      card?.classList.add("is-action-card");
      card?.replaceChildren();
      revealOverlay();
      const completed = await runAttackCinematicView({
        card,
        descriptor: cinematic,
        dice: diceController,
        waitMs: (ms) => wait(id, ms),
        isAlive: () => isAlive(id),
        reduced: prefersReducedMotion(view),
        portraitIcon: iconResolver,
        hidden,
      });
      if (!completed || !isAlive(id)) {
        return;
      }
      hideCard();
    } else if (entries !== null) {
      startRolling(cinematic);
      let previousKey = entryFigureKey(entries[0] ?? null);
      for (let index = 0; index < entries.length; index += 1) {
        const entry = entries[index];
        showStateEntry(entry);
        if (index > 0) {
          const key = entryFigureKey(entry);
          if (key !== previousKey) {
            focusStateEntry(scene3d, entry, cinematic);
          }
          previousKey = key;
        }
        if (!(await wait(id, STATE_ENTRY_MS)) || !isAlive(id)) {
          return;
        }
      }
      hideCard();
    } else {
      startRolling(cinematic);
      if (!(await wait(id, ROLL_MS)) || !isAlive(id)) {
        return;
      }
      landDice();
      const holdMs = Math.max(900, cinematic.durationMs - (FOCUS_MS + ROLL_MS + FADE_MS));
      if (!(await wait(id, holdMs)) || !isAlive(id)) {
        return;
      }
      hideCard();
    }
    if (scene3d !== null && scene3d !== undefined) {
      if (typeof scene3d.setTimeScale === "function") {
        scene3d.setTimeScale(1);
      }
      if (!holdCamera && didFocus) {
        releaseCamera(scene3d);
      }
    }
    if (!(await wait(id, FADE_MS)) || !isAlive(id)) {
      return;
    }
    settle(id, cinematic);
  }

  function play(
    cinematic,
    { scene3d = null, holdCamera = false, hidden = null, portraitIcon: playPortraitIcon = null } = {},
  ) {
    if (
      cinematic === null ||
      cinematic === undefined ||
      disposed ||
      typeof document === "undefined" ||
      host === null
    ) {
      return null;
    }
    cancelActive({ restoreCamera: false });
    ensureMounted();
    if (overlay === null) {
      return null;
    }
    const id = runId;
    activeScene = scene3d;
    const promise = new Promise((resolve) => {
      activeResolve = resolve;
    });
    const iconResolver =
      typeof playPortraitIcon === "function" ? playPortraitIcon : portraitIcon;
    run(id, cinematic, scene3d, holdCamera === true, hidden, iconResolver).catch(() =>
      failRun(id, scene3d),
    );
    return promise;
  }

  function clear() {
    cancelActive({ restoreCamera: true });
  }

  function dispose() {
    if (disposed) {
      return;
    }
    disposed = true;
    clear();
    stopDiceLoop();
    if (overlay !== null) {
      overlay.remove();
    }
    overlay = null;
    card = null;
    headerNode = null;
    badgesNode = null;
    formulaNode = null;
    iconNode = null;
    titleNode = null;
    subtitleNode = null;
    rowNode = null;
    footerNode = null;
    activeDice = [];
  }

  return { play, clear, dispose, releaseCamera };
}
