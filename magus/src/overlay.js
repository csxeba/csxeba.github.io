import { CHARGE_PENDING_BADGE } from "./charge-model.js";
import { HEAL_COLOR } from "./potion-model.js";

const EP_COLOR = "#e04a3a";
const FP_COLOR = "#e6b422";
const ZERO_COLOR = "#4b0a6b";
const PAPER = "#f8efdc";
const OUTLINE = "rgba(24, 16, 10, 0.9)";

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

function overheadMetrics(tileSize) {
  return {
    fontSize: Math.max(10, Math.round(tileSize * 0.24)),
    barHeight: Math.max(3, Math.round(tileSize * 0.09)),
    gap: Math.max(1, Math.round(tileSize * 0.03)),
  };
}

function overheadNameTop(anchor, tileSize, metrics, lift) {
  return (
    anchor.y - lift - tileSize * 0.25 - (metrics.fontSize + metrics.barHeight * 2 + metrics.gap * 3)
  );
}

function overheadWidth(name, tileSize, measureWidth) {
  return Math.max(tileSize * 1.4, 46, measureWidth(name) + 10);
}

function overheadBadges(fighter) {
  return [
    ...(fighter.intervener === true ? ["Célzhatatlan"] : []),
    ...(fighter.ally === true ? ["Szövetséges"] : []),
    ...(Array.isArray(fighter.badges) ? fighter.badges : []),
    ...(fighter.charging === true ? [CHARGE_PENDING_BADGE] : []),
  ];
}

function overheadBox(anchor, fighter, tileSize, measureWidth, lift) {
  const metrics = overheadMetrics(tileSize);
  const width = overheadWidth(fighter.name, tileSize, measureWidth);
  const nameTop = overheadNameTop(anchor, tileSize, metrics, lift);
  const top = overheadBadges(fighter).length > 0 ? nameTop - metrics.gap - metrics.fontSize : nameTop;
  const bottom = nameTop + metrics.fontSize + metrics.gap * 2 + metrics.barHeight * 2;
  return {
    left: anchor.x - width / 2,
    right: anchor.x + width / 2,
    top,
    bottom,
  };
}

function boxesOverlap(left, right) {
  return (
    left.left < right.right &&
    left.right > right.left &&
    left.top < right.bottom &&
    left.bottom > right.top
  );
}

export function overheadLineHeight(tileSize) {
  const metrics = overheadMetrics(tileSize);
  return metrics.fontSize + metrics.barHeight * 2 + metrics.gap * 3;
}

export function layoutOverheads(entries, tileSize, measureText) {
  const list = Array.isArray(entries) ? entries : [];
  const measureWidth = (name) =>
    typeof measureText === "function" ? measureText(String(name ?? "")) : 0;
  const line = overheadLineHeight(tileSize);
  const order = list
    .map((entry, index) => ({ entry, index }))
    .filter(
      ({ entry }) =>
        entry !== null &&
        entry !== undefined &&
        entry.anchor !== null &&
        entry.anchor !== undefined &&
        entry.fighter !== null &&
        entry.fighter !== undefined,
    );
  order.sort(
    (first, second) =>
      second.entry.anchor.y - first.entry.anchor.y || first.index - second.index,
  );
  const placed = [];
  const lifts = new Array(list.length).fill(0);
  for (const { entry, index } of order) {
    let lift = 0;
    let box = overheadBox(entry.anchor, entry.fighter, tileSize, measureWidth, lift);
    while (placed.some((other) => boxesOverlap(box, other))) {
      lift += line;
      box = overheadBox(entry.anchor, entry.fighter, tileSize, measureWidth, lift);
    }
    lifts[index] = lift;
    placed.push(box);
  }
  return lifts;
}

export function drawOverhead(ctx, anchor, fighter, tileSize) {
  if (anchor === null || fighter === null) {
    return;
  }
  const { fontSize, barHeight, gap } = overheadMetrics(tileSize);
  ctx.save();
  ctx.font = `700 ${fontSize}px system-ui, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  const width = overheadWidth(fighter.name, tileSize, (name) => ctx.measureText(name).width);
  const nameTop = overheadNameTop(anchor, tileSize, { fontSize, barHeight, gap }, 0);
  const nameX = anchor.x;
  ctx.lineWidth = Math.max(2, Math.round(tileSize * 0.06));
  ctx.strokeStyle = OUTLINE;
  ctx.fillStyle = typeof fighter.color === "string" ? fighter.color : PAPER;
  ctx.strokeText(fighter.name, nameX, nameTop + fontSize);
  ctx.fillText(fighter.name, nameX, nameTop + fontSize);
  const badges = overheadBadges(fighter);
  if (badges.length > 0) {
    const badgeText = badges.join(" · ");
    ctx.fillStyle = "#ffcf6b";
    ctx.strokeText(badgeText, nameX, nameTop - gap);
    ctx.fillText(badgeText, nameX, nameTop - gap);
  }
  if (fighter.intervener === true) {
    ctx.restore();
    return;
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

function popupFont(popup, tileSize) {
  if (popup.kind === "double_zero") {
    return `900 ${Math.round(tileSize * 0.55)}px system-ui, sans-serif`;
  }
  if (popup.kind === "cured") {
    return `700 ${Math.round(tileSize * 0.26)}px system-ui, sans-serif`;
  }
  return `800 ${Math.round(tileSize * 0.4)}px system-ui, sans-serif`;
}

function popupText(popup) {
  if (popup.kind === "double_zero") {
    return "00";
  }
  if (popup.kind === "cured") {
    return "lesérülés gyógyult";
  }
  if (popup.kind === "ep_gain" || popup.kind === "fp_gain") {
    const unit = popup.kind === "ep_gain" ? "Ép" : "Fp";
    return `+${popup.value} ${unit}`;
  }
  return `−${popup.value}`;
}

function popupLayout(ctx, popups, centerX, tileSize) {
  const gap = Math.max(tileSize * 0.18, 6);
  const widths = popups.map((popup) => {
    ctx.font = popupFont(popup, tileSize);
    return ctx.measureText(popupText(popup)).width;
  });
  const total =
    widths.reduce((sum, width) => sum + width, 0) + gap * Math.max(0, popups.length - 1);
  let cursor = centerX - total / 2;
  return widths.map((width) => {
    const x = cursor + width / 2;
    cursor += width + gap;
    return x;
  });
}

function drawLoss(ctx, popup, x, y, tileSize) {
  const color = popup.kind === "ep" ? EP_COLOR : FP_COLOR;
  ctx.font = popupFont(popup, tileSize);
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.lineWidth = Math.max(3, tileSize * 0.07);
  ctx.strokeStyle = OUTLINE;
  ctx.fillStyle = color;
  const text = popupText(popup);
  ctx.strokeText(text, x, y);
  ctx.fillText(text, x, y);
}

function drawDoubleZero(ctx, x, y, tileSize, popup) {
  ctx.font = popupFont(popup, tileSize);
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.lineWidth = Math.max(3, tileSize * 0.08);
  ctx.strokeStyle = "rgba(246, 233, 255, 0.9)";
  ctx.fillStyle = ZERO_COLOR;
  const text = popupText(popup);
  ctx.strokeText(text, x, y);
  ctx.fillText(text, x, y);
}

function drawGain(ctx, popup, x, y, tileSize) {
  ctx.font = popupFont(popup, tileSize);
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.lineWidth = Math.max(3, tileSize * 0.07);
  ctx.strokeStyle = OUTLINE;
  ctx.fillStyle = HEAL_COLOR;
  const text = popupText(popup);
  ctx.strokeText(text, x, y);
  ctx.fillText(text, x, y);
}

function drawCured(ctx, x, y, tileSize, popup) {
  ctx.font = popupFont(popup, tileSize);
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.lineWidth = Math.max(3, tileSize * 0.06);
  ctx.strokeStyle = OUTLINE;
  ctx.fillStyle = HEAL_COLOR;
  const text = popupText(popup);
  ctx.strokeText(text, x, y);
  ctx.fillText(text, x, y);
}

function drawPopup(ctx, popup, x, y, tileSize) {
  if (popup.kind === "double_zero") {
    drawDoubleZero(ctx, x, y, tileSize, popup);
  } else if (popup.kind === "ep_gain" || popup.kind === "fp_gain") {
    drawGain(ctx, popup, x, y, tileSize);
  } else if (popup.kind === "cured") {
    drawCured(ctx, x, y, tileSize, popup);
  } else {
    drawLoss(ctx, popup, x, y, tileSize);
  }
}

export function drawPopups(ctx, popups, anchorFor, tween, tileSize) {
  if (popups.length === 0) {
    return;
  }
  const rise = tileSize * 0.4 * tween;
  const groups = new Map();
  for (const popup of popups) {
    const group = groups.get(popup.fighter);
    if (group === undefined) {
      groups.set(popup.fighter, [popup]);
    } else {
      group.push(popup);
    }
  }
  ctx.save();
  ctx.globalAlpha = 1 - tween;
  for (const group of groups.values()) {
    const anchor = anchorFor(group[0].fighter);
    if (anchor === null || anchor === undefined) {
      continue;
    }
    const y = anchor.y - tileSize * 0.5 - 10 - rise;
    const xs = popupLayout(ctx, group, anchor.x, tileSize);
    group.forEach((popup, index) => {
      drawPopup(ctx, popup, xs[index], y, tileSize);
    });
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

export function drawChanceLabel(ctx, point, text, tileSize) {
  const fontSize = Math.max(11, Math.round(tileSize * 0.26));
  ctx.save();
  ctx.font = `700 ${fontSize}px system-ui, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const width = ctx.measureText(text).width + fontSize;
  const x = point.x;
  const y = point.y + fontSize * 2.1;
  ctx.fillStyle = "rgba(20, 14, 10, 0.86)";
  ctx.fillRect(x - width / 2, y - fontSize, width, fontSize * 2);
  ctx.strokeStyle = "rgba(201, 164, 92, 0.9)";
  ctx.lineWidth = 1;
  ctx.strokeRect(x - width / 2 + 0.5, y - fontSize + 0.5, width - 1, fontSize * 2 - 1);
  ctx.fillStyle = "#f5ecd8";
  ctx.fillText(text, x, y);
  ctx.restore();
}
