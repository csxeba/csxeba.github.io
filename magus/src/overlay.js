import { HEAL_COLOR } from "./potion-model.js";

const EP_COLOR = "#e04a3a";
const FP_COLOR = "#e6b422";
const ZERO_COLOR = "#4b0a6b";
const PAPER = "#f8efdc";
const OUTLINE = "rgba(24, 16, 10, 0.9)";
const SPLAT = [
  [0, -1],
  [0.32, -0.55],
  [0.92, -0.72],
  [0.62, -0.18],
  [1, 0.2],
  [0.44, 0.24],
  [0.52, 0.86],
  [0.08, 0.5],
  [-0.22, 0.92],
  [-0.34, 0.38],
  [-0.92, 0.5],
  [-0.56, -0.02],
  [-0.95, -0.36],
  [-0.38, -0.4],
  [-0.28, -0.95],
];

function clamp(value, low, high) {
  return Math.max(low, Math.min(high, value));
}

function drawBar(ctx, x, y, width, height, ratio, color) {
  ctx.fillStyle = "rgba(20, 14, 10, 0.72)";
  ctx.fillRect(x, y, width, height);
  ctx.fillStyle = color;
  ctx.fillRect(x, y, width * clamp(ratio, 0, 1), height);
  ctx.strokeStyle = "rgba(0, 0, 0, 0.65)";
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, width - 1, height - 1);
}

export function drawOverhead(ctx, anchor, fighter, tileSize) {
  if (anchor === null || fighter === null) {
    return;
  }
  const fontSize = Math.max(10, Math.round(tileSize * 0.24));
  const barHeight = Math.max(3, Math.round(tileSize * 0.09));
  const gap = Math.max(1, Math.round(tileSize * 0.03));
  ctx.save();
  ctx.font = `700 ${fontSize}px system-ui, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  const width = Math.max(tileSize * 1.4, 46, ctx.measureText(fighter.name).width + 10);
  const nameTop = anchor.y - tileSize * 0.52 - (fontSize + barHeight * 2 + gap * 3);
  const nameX = anchor.x;
  ctx.lineWidth = Math.max(2, Math.round(tileSize * 0.06));
  ctx.strokeStyle = OUTLINE;
  ctx.fillStyle = PAPER;
  ctx.strokeText(fighter.name, nameX, nameTop + fontSize);
  ctx.fillText(fighter.name, nameX, nameTop + fontSize);
  if (Array.isArray(fighter.badges) && fighter.badges.length > 0) {
    const badgeText = fighter.badges.join(" · ");
    ctx.fillStyle = "#ffcf6b";
    ctx.strokeText(badgeText, nameX, nameTop - gap);
    ctx.fillText(badgeText, nameX, nameTop - gap);
  }
  const barX = anchor.x - width / 2;
  const epY = nameTop + fontSize + gap;
  const fpY = epY + barHeight + gap;
  drawBar(ctx, barX, epY, width, barHeight, fighter.ep / fighter.maxEp, EP_COLOR);
  if (fighter.maxFp > 0) {
    drawBar(ctx, barX, fpY, width, barHeight, fighter.fp / fighter.maxFp, FP_COLOR);
  }
  ctx.restore();
}

function drawSplat(ctx, x, y, radius) {
  ctx.beginPath();
  SPLAT.forEach(([dx, dy], index) => {
    const pointX = x + dx * radius;
    const pointY = y + dy * radius;
    if (index === 0) {
      ctx.moveTo(pointX, pointY);
    } else {
      ctx.lineTo(pointX, pointY);
    }
  });
  ctx.closePath();
  ctx.fillStyle = PAPER;
  ctx.fill();
  ctx.lineWidth = Math.max(2, radius * 0.16);
  ctx.strokeStyle = "#8f2f1f";
  ctx.stroke();
  ctx.fillStyle = "#8f2f1f";
  ctx.font = `900 ${Math.round(radius * 1.05)}px system-ui, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("!", x, y + radius * 0.04);
}

function drawLoss(ctx, popup, x, y, tileSize) {
  const color = popup.kind === "ep" ? EP_COLOR : FP_COLOR;
  ctx.font = `800 ${Math.round(tileSize * 0.4)}px system-ui, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.lineWidth = Math.max(3, tileSize * 0.07);
  ctx.strokeStyle = OUTLINE;
  ctx.fillStyle = color;
  const text = `−${popup.value}`;
  ctx.strokeText(text, x, y);
  ctx.fillText(text, x, y);
}

function drawDoubleZero(ctx, x, y, tileSize) {
  ctx.font = `900 ${Math.round(tileSize * 0.55)}px system-ui, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.lineWidth = Math.max(3, tileSize * 0.08);
  ctx.strokeStyle = "rgba(246, 233, 255, 0.9)";
  ctx.fillStyle = ZERO_COLOR;
  ctx.strokeText("00", x, y);
  ctx.fillText("00", x, y);
}

function drawGain(ctx, popup, x, y, tileSize) {
  ctx.font = `800 ${Math.round(tileSize * 0.4)}px system-ui, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.lineWidth = Math.max(3, tileSize * 0.07);
  ctx.strokeStyle = OUTLINE;
  ctx.fillStyle = HEAL_COLOR;
  const unit = popup.kind === "ep_gain" ? "Ép" : "Fp";
  const text = `+${popup.value} ${unit}`;
  ctx.strokeText(text, x, y);
  ctx.fillText(text, x, y);
}

function drawCured(ctx, x, y, tileSize) {
  ctx.font = `700 ${Math.round(tileSize * 0.26)}px system-ui, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.lineWidth = Math.max(3, tileSize * 0.06);
  ctx.strokeStyle = OUTLINE;
  ctx.fillStyle = HEAL_COLOR;
  const text = "bénulás gyógyult";
  ctx.strokeText(text, x, y);
  ctx.fillText(text, x, y);
}

export function drawPopups(ctx, popups, anchorFor, tween, tileSize) {
  if (popups.length === 0) {
    return;
  }
  const rise = tileSize * 0.4 * tween;
  ctx.save();
  ctx.globalAlpha = 1 - tween;
  for (const popup of popups) {
    const anchor = anchorFor(popup.fighter);
    if (anchor === null || anchor === undefined) {
      continue;
    }
    const siblings = popups.filter((candidate) => candidate.fighter === popup.fighter);
    const order = siblings.indexOf(popup);
    const offset =
      siblings.length > 1 ? (order - (siblings.length - 1) / 2) * tileSize * 0.45 : 0;
    const x = anchor.x + offset;
    const y = anchor.y - tileSize * 0.5 - 10 - rise;
    if (popup.kind === "double_zero") {
      drawDoubleZero(ctx, x, y, tileSize);
    } else if (popup.kind === "overstrike") {
      drawSplat(ctx, x, y - tileSize * 0.2, tileSize * 0.42);
    } else if (popup.kind === "ep_gain" || popup.kind === "fp_gain") {
      drawGain(ctx, popup, x, y, tileSize);
    } else if (popup.kind === "cured") {
      drawCured(ctx, x, y, tileSize);
    } else {
      drawLoss(ctx, popup, x, y, tileSize);
    }
  }
  ctx.restore();
}

export function drawPath(ctx, path, centerFor, tileSize) {
  const points = path.map(centerFor);
  if (points.length === 0) {
    return;
  }
  ctx.save();
  ctx.lineWidth = Math.max(3, tileSize * 0.16);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.strokeStyle = "rgba(233, 190, 90, 0.6)";
  ctx.beginPath();
  points.forEach((point, index) => {
    if (index === 0) {
      ctx.moveTo(point.x, point.y);
    } else {
      ctx.lineTo(point.x, point.y);
    }
  });
  ctx.stroke();
  const end = points[points.length - 1];
  ctx.beginPath();
  ctx.arc(end.x, end.y, tileSize * 0.22, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(233, 190, 90, 0.4)";
  ctx.fill();
  ctx.restore();
}

export function drawSelection(ctx, center, tileSize) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(center.x, center.y, tileSize * 0.5, 0, Math.PI * 2);
  ctx.strokeStyle = "#ffe08a";
  ctx.lineWidth = Math.max(2, tileSize * 0.09);
  ctx.setLineDash([tileSize * 0.2, tileSize * 0.12]);
  ctx.stroke();
  ctx.restore();
}

export function drawExitLabel(ctx, center, text, tileSize) {
  const fontSize = Math.max(11, Math.round(tileSize * 0.23));
  ctx.save();
  ctx.font = `700 ${fontSize}px system-ui, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const width = ctx.measureText(text).width + fontSize;
  const x = center.x;
  const y = center.y + tileSize * 0.55;
  ctx.fillStyle = "rgba(10, 26, 16, 0.85)";
  ctx.fillRect(x - width / 2, y - fontSize, width, fontSize * 2);
  ctx.strokeStyle = "rgba(124, 210, 138, 0.95)";
  ctx.lineWidth = 1;
  ctx.strokeRect(x - width / 2 + 0.5, y - fontSize + 0.5, width - 1, fontSize * 2 - 1);
  ctx.fillStyle = "#e7f6e9";
  ctx.fillText(text, x, y);
  ctx.restore();
}

export function drawPreviewLabel(ctx, center, text, tileSize) {
  const fontSize = Math.max(11, Math.round(tileSize * 0.26));
  ctx.save();
  ctx.font = `700 ${fontSize}px system-ui, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const width = ctx.measureText(text).width + fontSize;
  const x = center.x;
  const y = center.y - tileSize * 0.8;
  ctx.fillStyle = "rgba(20, 14, 10, 0.82)";
  ctx.fillRect(x - width / 2, y - fontSize, width, fontSize * 2);
  ctx.strokeStyle = "rgba(201, 164, 92, 0.9)";
  ctx.lineWidth = 1;
  ctx.strokeRect(x - width / 2 + 0.5, y - fontSize + 0.5, width - 1, fontSize * 2 - 1);
  ctx.fillStyle = "#f5ecd8";
  ctx.fillText(text, x, y);
  ctx.restore();
}
