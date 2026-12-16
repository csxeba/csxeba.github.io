import { drawSprite } from "./sprites.js";
import { sideOrder } from "./sides.js";

const TILE = 16;
const MIN_SCALE = 2;
const MAX_SCALE = 4;
const TARGET_WIDTH = 720;
const FLOOR_TILE = [1, 9];
const WALL_TILE = [6, 10];
const TABLE_TILE = [10, 8];
const FRAME_TILE = [4, 4];
const FIGHTER_SPRITES = [
  [0, 8],
  [1, 8],
  [2, 8],
  [3, 8],
  [4, 8],
];
const SIDE_COLORS = ["#b23a2a", "#2f5d7c", "#3f6b3a"];
const TILE_CHARS = {
  "#": WALL_TILE,
  ".": FLOOR_TILE,
  t: TABLE_TILE,
};
const FACING_VECTORS = {
  n: [0, -1],
  ne: [1, -1],
  e: [1, 0],
  se: [1, 1],
  s: [0, 1],
  sw: [-1, 1],
  w: [-1, 0],
  nw: [-1, -1],
};

function clamp01(value) {
  return Math.max(0, Math.min(1, value));
}

function pointAlongPoints(points, t) {
  if (points.length === 0) {
    return null;
  }
  if (points.length === 1) {
    return points[0];
  }
  const span = points.length - 1;
  const progress = clamp01(t) * span;
  const index = Math.min(Math.floor(progress), span - 1);
  const local = progress - index;
  const from = points[index];
  const to = points[index + 1];
  return {
    x: from.x + (to.x - from.x) * local,
    y: from.y + (to.y - from.y) * local,
  };
}

function attackLabels(data) {
  const labels = [];
  if (data.charge) {
    labels.push("Roham!");
  }
  if (data.hold_off) {
    labels.push("Feltartva!");
  }
  if (data.angle === "side") {
    labels.push("Oldalba!");
  }
  if (data.angle === "back" || data.angle === "half_back") {
    labels.push("Hátba!");
  }
  if (data.result === "overstrike") {
    labels.push("Túlütés!");
  }
  return labels.join(" ");
}

export function createRenderer(canvas, sheets, response) {
  const scene = response.scene;
  const width = scene.width;
  const height = scene.height;
  const scale = Math.max(
    MIN_SCALE,
    Math.min(MAX_SCALE, Math.floor(TARGET_WIDTH / ((width + 2) * TILE))),
  );
  const tileSize = TILE * scale;
  const margin = tileSize;
  canvas.width = (width + 2) * tileSize;
  canvas.height = (height + 2) * tileSize;
  const ctx = canvas.getContext("2d");
  if (ctx === null) {
    throw new Error("A vászon nem használható.");
  }
  ctx.imageSmoothingEnabled = false;

  const sides = sideOrder(response.fighters);
  const fighters = response.fighters.map((fighter, order) => ({
    ...fighter,
    order,
    sprite: FIGHTER_SPRITES[order % FIGHTER_SPRITES.length],
    sideIndex: sides.indexOf(fighter.side),
  }));
  const byId = new Map(fighters.map((fighter) => [fighter.id, fighter]));

  function cellCenter(cell) {
    return {
      x: margin + (cell[0] + 0.5) * tileSize,
      y: margin + (cell[1] + 0.5) * tileSize,
    };
  }

  function stateCenter(id, state) {
    const fighterState = state.fighters[id];
    const fighter = byId.get(id);
    const position = fighterState?.pos ?? fighter?.position;
    return position === undefined ? null : cellCenter(position);
  }

  function drawBoard() {
    ctx.fillStyle = "#151110";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    for (let row = -1; row <= height; row += 1) {
      for (let col = -1; col <= width; col += 1) {
        const outside = row < 0 || col < 0 || row >= height || col >= width;
        const character = outside ? "." : (scene.rows[row]?.[col] ?? ".");
        const x = margin + col * tileSize;
        const y = margin + row * tileSize;
        if (outside) {
          drawSprite(ctx, sheets.tiles, FRAME_TILE[0], FRAME_TILE[1], x, y, scale);
          continue;
        }
        if (character === "t") {
          drawSprite(ctx, sheets.tiles, FLOOR_TILE[0], FLOOR_TILE[1], x, y, scale);
          drawSprite(ctx, sheets.tiles, TABLE_TILE[0], TABLE_TILE[1], x, y, scale);
          continue;
        }
        const tile = TILE_CHARS[character] ?? FLOOR_TILE;
        drawSprite(ctx, sheets.tiles, tile[0], tile[1], x, y, scale);
      }
    }
    ctx.strokeStyle = "#c9a45c";
    ctx.lineWidth = Math.max(2, scale);
    ctx.strokeRect(margin - scale / 2, margin - scale / 2, width * tileSize + scale, height * tileSize + scale);
  }

  function drawRing(center, color) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(center.x, center.y, tileSize * 0.46, 0, Math.PI * 2);
    ctx.globalAlpha = 0.3;
    ctx.fillStyle = color;
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.lineWidth = Math.max(2, tileSize * 0.07);
    ctx.strokeStyle = color;
    ctx.stroke();
    ctx.restore();
  }

  function drawFacing(center, facing) {
    const vector = FACING_VECTORS[facing];
    if (vector === undefined) {
      return;
    }
    ctx.save();
    ctx.translate(center.x, center.y);
    ctx.rotate(Math.atan2(vector[1], vector[0]));
    ctx.fillStyle = "#ffd166";
    ctx.strokeStyle = "rgba(24, 16, 10, 0.9)";
    ctx.lineWidth = Math.max(1.5, tileSize * 0.04);
    const offset = tileSize * 0.34;
    ctx.beginPath();
    ctx.moveTo(offset + tileSize * 0.1, 0);
    ctx.lineTo(offset - tileSize * 0.06, -tileSize * 0.12);
    ctx.lineTo(offset - tileSize * 0.06, tileSize * 0.12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  function moveCenter(fighter, fighterState, active, tween) {
    if (
      active !== null &&
      active.type === "move" &&
      active.actor === fighter.id &&
      fighterState.motion !== null
    ) {
      return pointAlongPoints(fighterState.motion.path.map(cellCenter), tween);
    }
    const position = fighterState.pos ?? fighter.position;
    return cellCenter(position);
  }

  function drawFighter(fighter, fighterState, active, tween, state) {
    const center = moveCenter(fighter, fighterState, active, tween);
    let offsetX = 0;
    let offsetY = 0;
    if (
      active !== null &&
      active.type === "attack" &&
      active.actor === fighter.id &&
      active.data.kind !== "ranged"
    ) {
      const targetCenter = stateCenter(active.target, state);
      if (targetCenter !== null) {
        const pulse = Math.sin(Math.PI * tween);
        offsetX = (targetCenter.x - center.x) * 0.22 * pulse;
        offsetY = (targetCenter.y - center.y) * 0.22 * pulse;
      }
    }
    const centerX = center.x + offsetX;
    const centerY = center.y + offsetY;
    const color = SIDE_COLORS[fighter.sideIndex % SIDE_COLORS.length];
    const down = !fighterState.alive || !fighterState.conscious;

    drawRing({ x: centerX, y: centerY }, color);

    ctx.save();
    if (down) {
      ctx.translate(centerX, centerY);
      ctx.rotate(Math.PI / 2);
      ctx.globalAlpha = fighterState.alive ? 0.85 : 0.6;
      drawSprite(
        ctx,
        sheets.chars,
        fighter.sprite[0],
        fighter.sprite[1],
        -tileSize / 2,
        -tileSize / 2,
        scale,
      );
    } else {
      drawSprite(
        ctx,
        sheets.chars,
        fighter.sprite[0],
        fighter.sprite[1],
        centerX - tileSize / 2,
        centerY - tileSize / 2,
        scale,
      );
    }
    ctx.restore();

    drawFacing({ x: centerX, y: centerY }, fighterState.facing);

    if (active !== null && active.type === "damage" && active.target === fighter.id) {
      ctx.fillStyle = `rgba(255, 255, 255, ${0.75 * (1 - tween)})`;
      ctx.fillRect(centerX - tileSize / 2, centerY - tileSize / 2, tileSize, tileSize);
    }
  }

  function drawProjectile(active, tween, state) {
    if (active === null || active.type !== "attack" || active.data.kind !== "ranged") {
      return;
    }
    const actorCenter = stateCenter(active.actor, state);
    const targetCenter = stateCenter(active.target, state);
    if (actorCenter === null || targetCenter === null) {
      return;
    }
    const line = Array.isArray(active.data.line) ? active.data.line : [];
    const points = [actorCenter, ...line.map(cellCenter), targetCenter];
    const point = pointAlongPoints(points, tween);
    if (point === null) {
      return;
    }
    ctx.save();
    ctx.fillStyle = "#ffe08a";
    ctx.strokeStyle = "rgba(24, 16, 10, 0.9)";
    ctx.lineWidth = Math.max(1.5, tileSize * 0.04);
    ctx.beginPath();
    ctx.arc(point.x, point.y, tileSize * 0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  function drawFloating(active, tween, state) {
    if (active === null) {
      return;
    }
    let text = null;
    let color = "#fff7e6";
    let anchor = null;
    if (active.type === "damage") {
      anchor = stateCenter(active.target ?? active.actor, state);
      if (active.data.pool === "ep") {
        text = `-${active.data.ep_loss} Ép`;
        color = "#ff6b5e";
      } else if (active.data.pool === "fp") {
        text = `-${active.data.final} Fp`;
      } else {
        text = "0 Fp";
      }
    } else if (active.type === "attack") {
      const label = attackLabels(active.data);
      if (label !== "") {
        text = label;
        color = "#ffd166";
        anchor = stateCenter(active.actor, state);
      }
    } else if (active.type === "charge_broken") {
      text = "Roham megtört!";
      color = "#ff9f68";
      anchor = stateCenter(active.actor, state);
    }
    if (text === null || anchor === null) {
      return;
    }
    const rise = 30 * tween;
    const alpha = 1 - tween;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = `700 ${Math.round(tileSize * 0.36)}px system-ui, sans-serif`;
    ctx.textAlign = "center";
    ctx.lineWidth = 4;
    ctx.strokeStyle = "rgba(24, 16, 10, 0.9)";
    ctx.fillStyle = color;
    const x = anchor.x;
    const y = anchor.y - tileSize / 2 - 10 - rise;
    ctx.strokeText(text, x, y);
    ctx.fillText(text, x, y);
    ctx.restore();
  }

  function draw(state, tweenT) {
    const tween = clamp01(tweenT);
    drawBoard();
    for (const fighter of fighters) {
      const fighterState = state.fighters[fighter.id];
      if (fighterState !== undefined) {
        drawFighter(fighter, fighterState, state.lastEvent, tween, state);
      }
    }
    drawProjectile(state.lastEvent, tween, state);
    drawFloating(state.lastEvent, tween, state);
  }

  return { draw };
}
