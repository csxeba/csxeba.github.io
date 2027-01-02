import { statusBadges } from "./hud.js";
import * as THREE from "three";
import { cellToWorld } from "./camera-model.js";
import {
  drawChanceLabel,
  drawExitLabel,
  drawOverhead,
  drawPopups,
  drawPreviewLabel,
  layoutOverheads,
} from "./overlay.js";
import { popupsFor } from "./popups.js";

const EXIT_TINT = "rgba(96, 196, 118, 0.24)";
const REACH_FILL = "rgba(246, 206, 72, 0.14)";
const REACH_GLOW = "rgba(250, 212, 74, 0.35)";
const REACH_LINE = "rgba(255, 224, 102, 0.85)";
const SENSE_SECTOR_COLORS = {
  front: "214, 74, 38",
  periphery_left: "230, 170, 48",
  periphery_right: "230, 170, 48",
  back: "86, 140, 214",
};
const SENSE_INNER_ALPHA = 0.3;
const SENSE_OUTER_ALPHA = 0.14;
export const UNSEEN_SHADE = "rgba(3, 5, 9, 0.6)";
export const DIM_SHADE = "rgba(3, 5, 9, 0.36)";
export const LOCKED_MARKER_FILL = "rgba(244, 196, 66, 0.16)";
const LOCKED_MARKER_LINE = "rgba(244, 196, 66, 0.72)";
const CAST_CELL_FILL = "rgba(127, 212, 255, 0.14)";
const CAST_CELL_LINE = "rgba(127, 212, 255, 0.8)";
const CAST_AREA_FILL = "rgba(255, 210, 96, 0.24)";
const CAST_AREA_LINE = "rgba(255, 224, 102, 0.95)";
const GOAL_CELL_FILL = "rgba(70, 196, 122, 0.2)";
const GOAL_CELL_LINE = "rgba(120, 238, 166, 0.95)";
const WAVE_CELL_FILL = "rgba(222, 92, 58, 0.2)";
const WAVE_CELL_LINE = "rgba(255, 150, 108, 0.95)";
const GATE_CELL_FILL = "rgba(118, 92, 220, 0.22)";
const GATE_CELL_LINE = "rgba(170, 142, 255, 0.95)";
const WORD_CELL_FILL = "rgba(204, 46, 72, 0.22)";
const WORD_CELL_LINE = "rgba(255, 112, 136, 0.95)";
const HAZARD_FILLS = {
  fire: "rgba(232, 96, 42, 0.3)",
  lightning: "rgba(96, 176, 255, 0.3)",
  none: "rgba(188, 188, 188, 0.24)",
};
const HAZARD_LINES = {
  fire: "rgba(255, 128, 64, 0.85)",
  lightning: "rgba(150, 210, 255, 0.85)",
  none: "rgba(210, 210, 210, 0.75)",
};
const CAST_COLORS = {
  green: "#4ad66d",
  red: "#e04a3a",
};

export function hazardFill(element) {
  return Object.hasOwn(HAZARD_FILLS, element) ? HAZARD_FILLS[element] : HAZARD_FILLS.none;
}

function hazardLine(element) {
  return Object.hasOwn(HAZARD_LINES, element) ? HAZARD_LINES[element] : HAZARD_LINES.none;
}

const STEP_SAMPLES = 48;
const STEP_DASH = [6, 4];
const STEP_OWN_LINE = "rgba(255, 224, 102, 0.9)";
const STEP_ENEMY_LINE = "rgba(255, 224, 102, 0.6)";
const SENSE_MARK_LINE = "rgba(226, 58, 46, 0.95)";
const SENSE_MARK_RADIUS = 0.45;
const SENSE_MARK_WIDTH = 3;
const SENSE_MARK_PULSE_MS = 1400;

function prefersReducedMotion() {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

export function senseRingFill(zone) {
  const rgb = SENSE_SECTOR_COLORS[zone?.sector] ?? "180, 180, 180";
  const alpha = zone?.ring === "inner" ? SENSE_INNER_ALPHA : SENSE_OUTER_ALPHA;
  return `rgba(${rgb}, ${alpha})`;
}

export function createOverlayLayer({ overlayCanvas, camera, fighterViews, width, height }) {
  const ctx = overlayCanvas.getContext?.("2d") ?? null;
  const projectScratch = new THREE.Vector3();
  const previewAnchor = { x: 0, y: 0 };
  const previewWorld = { x: 0, z: 0 };
  const exitAnchor = { x: 0, y: 0 };
  const castAnchor = { x: 0, y: 0 };
  const corners = [
    { x: 0, y: 0 },
    { x: 0, y: 0 },
    { x: 0, y: 0 },
    { x: 0, y: 0 },
  ];
  let popupEvent = null;
  let popupList = [];
  let seenSource = null;
  let seenSet = null;
  let visibleSource = null;
  let visibleSet = null;

  function cellKeys(cells) {
    const keys = new Set();
    for (const cell of cells) {
      keys.add(`${cell[0]},${cell[1]}`);
    }
    return keys;
  }

  function visionSet(source) {
    if (source instanceof Set) {
      return source;
    }
    return Array.isArray(source) ? cellKeys(source) : null;
  }

  function projectToScreen(x, y, z, target) {
    projectScratch.set(x, y, z).project(camera);
    target.x = ((projectScratch.x + 1) * 0.5) * overlayCanvas.width;
    target.y = ((1 - projectScratch.y) * 0.5) * overlayCanvas.height;
    return target;
  }

  function projectedTileSize() {
    const span = camera.right - camera.left;
    return span > 0 ? (overlayCanvas.width * camera.zoom) / span : 1;
  }

  function traceCell(cell) {
    const x = cell[0];
    const z = cell[1];
    projectToScreen(x, 0, z, corners[0]);
    projectToScreen(x + 1, 0, z, corners[1]);
    projectToScreen(x + 1, 0, z + 1, corners[2]);
    projectToScreen(x, 0, z + 1, corners[3]);
    ctx.moveTo(corners[0].x, corners[0].y);
    ctx.lineTo(corners[1].x, corners[1].y);
    ctx.lineTo(corners[2].x, corners[2].y);
    ctx.lineTo(corners[3].x, corners[3].y);
    ctx.closePath();
  }

  function fillCells(cells, color) {
    if (cells.length === 0) {
      return;
    }
    ctx.beginPath();
    for (const cell of cells) {
      traceCell(cell);
    }
    ctx.fillStyle = color;
    ctx.fill();
  }

  function traceEdge(x1, z1, x2, z2) {
    projectToScreen(x1, 0, z1, corners[0]);
    projectToScreen(x2, 0, z2, corners[1]);
    ctx.moveTo(corners[0].x, corners[0].y);
    ctx.lineTo(corners[1].x, corners[1].y);
  }

  function drawMarkedCells(cells, fill, line, dash = null) {
    if (!Array.isArray(cells) || cells.length === 0) {
      return;
    }
    const valid = cells.filter((cell) => Array.isArray(cell) && cell.length === 2);
    if (valid.length === 0) {
      return;
    }
    fillCells(valid, fill);
    const keys = cellKeys(valid);
    ctx.save();
    ctx.setLineDash(dash ?? []);
    ctx.beginPath();
    for (const cell of valid) {
      const x = cell[0];
      const y = cell[1];
      if (!keys.has(`${x},${y - 1}`)) {
        traceEdge(x, y, x + 1, y);
      }
      if (!keys.has(`${x + 1},${y}`)) {
        traceEdge(x + 1, y, x + 1, y + 1);
      }
      if (!keys.has(`${x},${y + 1}`)) {
        traceEdge(x + 1, y + 1, x, y + 1);
      }
      if (!keys.has(`${x - 1},${y}`)) {
        traceEdge(x, y + 1, x, y);
      }
    }
    ctx.strokeStyle = line;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }

  function drawReachArea(extras) {
    const cells = extras?.reachCells;
    if (!Array.isArray(cells) || cells.length === 0) {
      return;
    }
    fillCells(cells, REACH_FILL);
    const keys = cellKeys(cells);
    ctx.beginPath();
    for (const cell of cells) {
      const x = cell[0];
      const y = cell[1];
      if (!keys.has(`${x},${y - 1}`)) {
        traceEdge(x, y, x + 1, y);
      }
      if (!keys.has(`${x + 1},${y}`)) {
        traceEdge(x + 1, y, x + 1, y + 1);
      }
      if (!keys.has(`${x},${y + 1}`)) {
        traceEdge(x + 1, y + 1, x, y + 1);
      }
      if (!keys.has(`${x - 1},${y}`)) {
        traceEdge(x, y + 1, x, y);
      }
    }
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = REACH_GLOW;
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.strokeStyle = REACH_LINE;
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  function traceGroundCircle([x, z], radius) {
    for (let index = 0; index < STEP_SAMPLES; index += 1) {
      const angle = (index / STEP_SAMPLES) * Math.PI * 2;
      projectToScreen(x + Math.cos(angle) * radius, 0, z + Math.sin(angle) * radius, corners[0]);
      if (index === 0) {
        ctx.moveTo(corners[0].x, corners[0].y);
      } else {
        ctx.lineTo(corners[0].x, corners[0].y);
      }
    }
    ctx.closePath();
  }

  function sensedCenter({ cell, id }) {
    const figure = id === null ? undefined : fighterViews.get(id);
    return figure === undefined || !figure.group.visible
      ? [cell[0] + 0.5, cell[1] + 0.5]
      : [figure.group.position.x, figure.group.position.z];
  }

  function drawSensedMarks(extras, now) {
    const marks = Array.isArray(extras?.sensedMarks) ? extras.sensedMarks : [];
    if (marks.length === 0) {
      return;
    }
    const pulse = prefersReducedMotion()
      ? 1
      : (Math.sin((now / SENSE_MARK_PULSE_MS) * Math.PI * 2) + 1) / 2;
    ctx.save();
    ctx.setLineDash([]);
    ctx.globalAlpha = 0.75 + pulse * 0.25;
    ctx.strokeStyle = SENSE_MARK_LINE;
    ctx.lineWidth = SENSE_MARK_WIDTH;
    for (const mark of marks) {
      ctx.beginPath();
      traceGroundCircle(sensedCenter(mark), SENSE_MARK_RADIUS);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawStepCircles(extras) {
    const circles = Array.isArray(extras?.stepCircles) ? extras.stepCircles : [];
    if (circles.length === 0) {
      return;
    }
    ctx.save();
    ctx.setLineDash(STEP_DASH);
    for (const circle of circles) {
      ctx.beginPath();
      traceGroundCircle(circle.center, circle.radius);
      ctx.strokeStyle = circle.own ? STEP_OWN_LINE : STEP_ENEMY_LINE;
      ctx.lineWidth = circle.own ? 2 : 1.5;
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawVision(extras) {
    if (extras === null || extras.seen === null || extras.seen === undefined) {
      return;
    }
    if (extras.seen !== seenSource) {
      seenSource = extras.seen;
      seenSet = visionSet(extras.seen);
    }
    if (extras.visible !== visibleSource) {
      visibleSource = extras.visible;
      visibleSet = visionSet(extras.visible);
    }
    if (seenSet === null) {
      return;
    }
    const unseen = [];
    const dimmed = [];
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const key = `${x},${y}`;
        if (!seenSet.has(key)) {
          unseen.push([x, y]);
        } else if (visibleSet !== null && !visibleSet.has(key)) {
          dimmed.push([x, y]);
        }
      }
    }
    fillCells(unseen, UNSEEN_SHADE);
    fillCells(dimmed, DIM_SHADE);
    for (const ring of extras.senseRings ?? []) {
      for (const zone of ring?.zones ?? []) {
        if (Array.isArray(zone?.cells) && zone.cells.length > 0) {
          fillCells(zone.cells, senseRingFill(zone));
        }
      }
    }
  }

  function strokeCells(cells, color, width) {
    if (cells.length === 0) {
      return;
    }
    ctx.beginPath();
    for (const cell of cells) {
      traceCell(cell);
    }
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  }

  function lockedCellGroups(extras) {
    const groups = [];
    for (const target of extras?.lockedTargets ?? []) {
      if (Array.isArray(target?.cells) && target.cells.length > 0) {
        groups.push(target.cells);
      }
    }
    if (groups.length > 0) {
      return groups;
    }
    for (const target of extras?.targets ?? []) {
      if (
        target?.locked === true &&
        (target.kind === "door" || target.kind === "object") &&
        Array.isArray(target.cells) &&
        target.cells.length > 0
      ) {
        groups.push(target.cells);
      }
    }
    return groups;
  }

  function drawLockedMarkers(extras) {
    for (const cells of lockedCellGroups(extras)) {
      fillCells(cells, LOCKED_MARKER_FILL);
      strokeCells(cells, LOCKED_MARKER_LINE, 2);
    }
  }

  function drawHazards(extras) {
    for (const hazard of extras?.hazards ?? []) {
      const cells = Array.isArray(hazard?.cells) ? hazard.cells : [];
      if (cells.length === 0) {
        continue;
      }
      fillCells(cells, hazardFill(hazard.element));
      strokeCells(cells, hazardLine(hazard.element), 2);
    }
  }

  function drawCastCells(extras) {
    const allowed = Array.isArray(extras?.castCells) ? extras.castCells : [];
    if (allowed.length > 0) {
      fillCells(allowed, CAST_CELL_FILL);
      strokeCells(allowed, CAST_CELL_LINE, 2);
    }
    const area = Array.isArray(extras?.castArea) ? extras.castArea : [];
    if (area.length > 0) {
      fillCells(area, CAST_AREA_FILL);
      strokeCells(area, CAST_AREA_LINE, 3);
    }
  }

  function drawCastTargets(extras, tileSize) {
    const targets = Array.isArray(extras?.castTargets) ? extras.castTargets : [];
    for (const target of targets) {
      if (target === null || typeof target !== "object") {
        continue;
      }
      const fighterView = fighterViews.get(target.id);
      if (fighterView === undefined || !fighterView.group.visible) {
        continue;
      }
      projectToScreen(
        fighterView.group.position.x,
        0,
        fighterView.group.position.z,
        castAnchor,
      );
      const radius = Math.max(10, tileSize * 0.44);
      ctx.beginPath();
      ctx.arc(castAnchor.x, castAnchor.y, radius, 0, Math.PI * 2);
      ctx.strokeStyle = CAST_COLORS[target.color] ?? CAST_COLORS.red;
      ctx.lineWidth = Math.max(2, tileSize * 0.08);
      ctx.stroke();
    }
  }

  function drawExitCells(extras) {
    const cells = [];
    for (const marker of extras?.exits ?? []) {
      for (const cell of marker.cells) {
        cells.push(cell);
      }
    }
    fillCells(cells, EXIT_TINT);
  }

  function drawExitLabels(extras, tileSize) {
    for (const marker of extras?.exits ?? []) {
      const cell = marker.cells[0];
      if (!Array.isArray(cell) || typeof marker.label !== "string" || marker.label === "") {
        continue;
      }
      projectToScreen(cell[0] + 0.5, 0, cell[1] + 0.5, exitAnchor);
      drawExitLabel(ctx, exitAnchor, marker.label, tileSize);
    }
  }

  function chancePoint(pointer) {
    if (pointer === null || pointer === undefined || typeof pointer !== "object") {
      return null;
    }
    if (!Number.isFinite(pointer.x) || !Number.isFinite(pointer.y)) {
      return null;
    }
    const rect = overlayCanvas.getBoundingClientRect?.() ?? null;
    const width = rect?.width || overlayCanvas.width || 1;
    const height = rect?.height || overlayCanvas.height || 1;
    return {
      x: ((pointer.x - (rect?.left ?? 0)) * overlayCanvas.width) / width,
      y: ((pointer.y - (rect?.top ?? 0)) * overlayCanvas.height) / height,
    };
  }

  function draw(state, showPopups, tween, extras, now = 0) {
    if (ctx === null) {
      return;
    }
    ctx.clearRect(0, 0, overlayCanvas.width, overlayCanvas.height);
    drawVision(extras);
    drawHazards(extras);
    drawLockedMarkers(extras);
    drawExitCells(extras);
    drawMarkedCells(extras?.gateCells, GATE_CELL_FILL, GATE_CELL_LINE, [6, 4]);
    drawMarkedCells(extras?.wordCells, WORD_CELL_FILL, WORD_CELL_LINE, [2, 3]);
    drawMarkedCells(extras?.waveCells, WAVE_CELL_FILL, WAVE_CELL_LINE, [7, 5]);
    drawMarkedCells(extras?.goalCells, GOAL_CELL_FILL, GOAL_CELL_LINE);
    drawReachArea(extras);
    drawStepCircles(extras);
    drawSensedMarks(extras, now);
    const tileSize = projectedTileSize();
    drawCastCells(extras);
    drawCastTargets(extras, tileSize);
    const overheads = [];
    for (const fighterView of fighterViews.values()) {
      const fighterState = state.fighters[fighterView.fighter.id];
      if (fighterState === undefined || !fighterView.group.visible) {
        continue;
      }
      if (fighterState.alive === false || fighterState.conscious === false) {
        continue;
      }
      projectToScreen(
        fighterView.group.position.x,
        fighterView.overheadTop,
        fighterView.group.position.z,
        fighterView.anchor,
      );
      fighterView.overhead.ep = fighterState.ep;
      fighterView.overhead.maxEp = fighterState.maxEp;
      fighterView.overhead.fp = fighterState.fp;
      fighterView.overhead.maxFp = fighterState.maxFp;
      if (fighterState.intervener === true) {
        fighterView.overhead.badges = [];
      } else if (Array.isArray(fighterState.status_effects)) {
        fighterView.overhead.badges = statusBadges(fighterState);
      }
      fighterView.overhead.charging = fighterState.pendingCharge === true;
      overheads.push({ anchor: fighterView.anchor, fighter: fighterView.overhead });
    }
    const lifts = layoutOverheads(overheads, tileSize, (text) => {
      ctx.font = `700 ${Math.max(10, Math.round(tileSize * 0.24))}px system-ui, sans-serif`;
      return ctx.measureText(text).width;
    });
    for (let index = 0; index < overheads.length; index += 1) {
      const entry = overheads[index];
      drawOverhead(
        ctx,
        { x: entry.anchor.x, y: entry.anchor.y - lifts[index] },
        entry.fighter,
        tileSize,
      );
    }
    if (state.lastEvent !== popupEvent) {
      popupEvent = state.lastEvent;
      popupList = popupsFor(state.lastEvent);
    }
    drawPopups(
      ctx,
      popupList,
      (id) => {
        const fighterView = fighterViews.get(id);
        return fighterView === undefined || !fighterView.group.visible
          ? null
          : fighterView.anchor;
      },
      showPopups ? 0 : tween,
      tileSize,
    );
    if (extras !== null && Array.isArray(extras.hover) && extras.previewText) {
      const world = cellToWorld(extras.hover, previewWorld);
      projectToScreen(world.x, 0, world.z, previewAnchor);
      drawPreviewLabel(ctx, previewAnchor, extras.previewText, tileSize);
    }
    if (extras !== null && typeof extras.chanceLabel === "string" && extras.chanceLabel) {
      const anchor = chancePoint(extras.pointer);
      if (anchor !== null) {
        drawChanceLabel(ctx, anchor, extras.chanceLabel, tileSize);
      }
    }
    drawExitLabels(extras, tileSize);
  }

  return { draw };
}
