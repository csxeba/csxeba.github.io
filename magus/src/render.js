import { drawSprite } from "./sprites.js";

const TILE = 16;
const SCALE = 4;
const TILE_SIZE = TILE * SCALE;
const FLOOR_COLS = 6;
const FLOOR_ROWS = 6;
const ORIGIN_X = 64;
const ORIGIN_Y = 40;
const FLOOR_TILE = [1, 4];
const WALL_TILE = [4, 3];
const FIGHTER_SPRITES = [
  [0, 8],
  [1, 8],
];
const WEAPON_TILES = {
  kard: [9, 8],
  tőr: [10, 8],
};
const DEFAULT_WEAPON_TILE = [8, 8];

function clamp01(value) {
  return Math.max(0, Math.min(1, value));
}

function weaponTile(weapon) {
  for (const [name, tile] of Object.entries(WEAPON_TILES)) {
    if (weapon.includes(name)) {
      return tile;
    }
  }
  return DEFAULT_WEAPON_TILE;
}

export function createRenderer(canvas, sheets, response) {
  const ctx = canvas.getContext("2d");
  if (ctx === null) {
    throw new Error("A vászon nem használható.");
  }
  ctx.imageSmoothingEnabled = false;

  const fighters = response.fighters.map((fighter, order) => ({
    ...fighter,
    order,
    sprite: FIGHTER_SPRITES[order % FIGHTER_SPRITES.length],
    weapon: weaponTile(fighter.weapon),
    center: {
      x: ORIGIN_X + (fighter.position[0] + 1) * TILE_SIZE + TILE_SIZE / 2,
      y: ORIGIN_Y + (fighter.position[1] + 1) * TILE_SIZE + TILE_SIZE / 2,
    },
  }));
  const byId = new Map(fighters.map((fighter) => [fighter.id, fighter]));

  function drawBoard() {
    ctx.fillStyle = "#1c1611";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    for (let row = -1; row <= FLOOR_ROWS; row += 1) {
      for (let col = -1; col <= FLOOR_COLS; col += 1) {
        const x = ORIGIN_X + (col + 1) * TILE_SIZE;
        const y = ORIGIN_Y + (row + 1) * TILE_SIZE;
        const wall = col < 0 || row < 0 || col >= FLOOR_COLS || row >= FLOOR_ROWS;
        const tile = wall ? WALL_TILE : FLOOR_TILE;
        drawSprite(ctx, sheets.chars, tile[0], tile[1], x, y, SCALE);
      }
    }
  }

  function drawFighter(fighter, fighterState, active, tween) {
    let offsetX = 0;
    let offsetY = 0;
    if (active !== null && active.type === "attack" && active.actor === fighter.id) {
      const target = byId.get(active.target);
      if (target !== undefined) {
        const pulse = Math.sin(Math.PI * tween);
        offsetX = (target.center.x - fighter.center.x) * 0.25 * pulse;
        offsetY = (target.center.y - fighter.center.y) * 0.25 * pulse;
      }
    }
    const centerX = fighter.center.x + offsetX;
    const centerY = fighter.center.y + offsetY;
    const spriteX = centerX - TILE_SIZE / 2;
    const spriteY = centerY - TILE_SIZE / 2;
    const down = !fighterState.alive || !fighterState.conscious;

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
        -TILE_SIZE / 2,
        -TILE_SIZE / 2,
        SCALE,
      );
    } else {
      drawSprite(ctx, sheets.chars, fighter.sprite[0], fighter.sprite[1], spriteX, spriteY, SCALE);
    }
    ctx.restore();

    const iconX = fighter.order === 0 ? spriteX - 24 : spriteX + TILE_SIZE - 8;
    drawSprite(ctx, sheets.chars, fighter.weapon[0], fighter.weapon[1], iconX, spriteY, 2);

    if (active !== null && active.type === "damage" && active.target === fighter.id) {
      ctx.fillStyle = `rgba(255, 255, 255, ${0.75 * (1 - tween)})`;
      ctx.fillRect(spriteX, spriteY, TILE_SIZE, TILE_SIZE);
    }
  }

  function drawFloating(active, tween) {
    if (active === null) {
      return;
    }
    let text = null;
    let color = "#fff7e6";
    let anchor = null;
    if (active.type === "damage") {
      anchor = byId.get(active.target ?? active.actor);
      if (active.data.pool === "ep") {
        text = `-${active.data.ep_loss} Ép`;
        color = "#ff6b5e";
      } else if (active.data.pool === "fp") {
        text = `-${active.data.final} Fp`;
      } else {
        text = "0 Fp";
      }
    } else if (active.type === "attack" && active.data.result === "overstrike") {
      anchor = byId.get(active.actor);
      text = "Túlütés!";
      color = "#ff6b5e";
    }
    if (text === null || anchor === undefined) {
      return;
    }
    const rise = 30 * tween;
    const alpha = 1 - tween;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = "700 22px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.lineWidth = 4;
    ctx.strokeStyle = "rgba(24, 16, 10, 0.9)";
    ctx.fillStyle = color;
    const x = anchor.center.x;
    const y = anchor.center.y - TILE_SIZE / 2 - 10 - rise;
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
        drawFighter(fighter, fighterState, state.lastEvent, tween);
      }
    }
    drawFloating(state.lastEvent, tween);
  }

  return { draw };
}
