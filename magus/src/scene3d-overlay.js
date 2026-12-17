import * as THREE from "three";
import { cellToWorld } from "./camera-model.js";
import { drawExitLabel, drawOverhead, drawPopups, drawPreviewLabel } from "./overlay.js";
import { popupsFor } from "./popups.js";

const EXIT_TINT = "rgba(96, 196, 118, 0.24)";
const REACH_FILL = "rgba(246, 206, 72, 0.14)";
const REACH_GLOW = "rgba(250, 212, 74, 0.35)";
const REACH_LINE = "rgba(255, 224, 102, 0.85)";

export function createOverlayLayer({ overlayCanvas, camera, fighterViews, width, height }) {
  const ctx = overlayCanvas.getContext?.("2d") ?? null;
  const projectScratch = new THREE.Vector3();
  const previewAnchor = { x: 0, y: 0 };
  const previewWorld = { x: 0, z: 0 };
  const exitAnchor = { x: 0, y: 0 };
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
    fillCells(unseen, "rgba(3, 5, 9, 0.68)");
    fillCells(dimmed, "rgba(3, 5, 9, 0.44)");
    const coneCells = [];
    for (const cone of extras.cones ?? []) {
      for (const cell of cone.cells ?? []) {
        coneCells.push(cell);
      }
    }
    fillCells(coneCells, "rgba(214, 74, 38, 0.24)");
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

  function draw(state, showPopups, tween, extras) {
    if (ctx === null) {
      return;
    }
    ctx.clearRect(0, 0, overlayCanvas.width, overlayCanvas.height);
    drawVision(extras);
    drawExitCells(extras);
    drawReachArea(extras);
    const tileSize = projectedTileSize();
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
      drawOverhead(ctx, fighterView.anchor, fighterView.overhead, tileSize);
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
    drawExitLabels(extras, tileSize);
  }

  return { draw };
}
