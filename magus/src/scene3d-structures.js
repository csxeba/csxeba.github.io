import * as THREE from "three";
import {
  WALL_THICKNESS,
  doorLeafMirrored,
  doorOpenYaw,
  doorYaw,
  enclosedWall,
  floorKind,
  wallSegments,
} from "./scene3d-model.js";
import { addStatic } from "./scene3d-objects.js";
import { doorFrameBody, doorHinge, doorLeafBody } from "./scene3d-walls.js";

const PIECE_SCALE = 0.5;
const PORTCULLIS_TOP = 1.2;
const PORTCULLIS_RAISED = 0.14;
const PORTCULLIS_INSET = 0.24;
const DUNGEON_BARS_SCALE = new THREE.Vector3(0.25, 0.25, 1);

const DUNGEON = {
  floor: null,
  wall: { piece: "wall", scale: [0.25, 0.25, WALL_THICKNESS] },
  core: null,
  gate: false,
};
const CASTLE = {
  floor: null,
  wall: { piece: "castle_wall", corner: "castle_wall_corner", scale: [PIECE_SCALE, PIECE_SCALE, PIECE_SCALE] },
  core: "castle_wall_core",
  gate: true,
};
const BATTLEMENT = {
  piece: "castle_battlement",
  corner: "castle_battlement_corner",
  scale: [PIECE_SCALE, PIECE_SCALE, PIECE_SCALE],
};

const ARCHITECTURES = {
  castle: CASTLE,
  castle_yard: { ...CASTLE, floor: "floor_dirt" },
};
const TURNED_FLOORS = new Set(["floor_dirt"]);

const GATE_PIECES = ["castle_gate_post", "castle_gate_lintel", "castle_gate_leaf", "castle_portcullis"];
const OPENINGS = new Set(["d", "o", "g"]);

export function architectureOf(scene, pieces) {
  const style = Object.hasOwn(ARCHITECTURES, scene?.architecture)
    ? ARCHITECTURES[scene.architecture]
    : DUNGEON;
  return {
    floor: pieces.has(style.floor) ? style.floor : floorKind(scene),
    wall: pieces.has(style.wall.piece) ? style.wall : DUNGEON.wall,
    core: pieces.has(style.core) ? style.core : null,
    gate: style.gate && GATE_PIECES.every((piece) => pieces.has(piece)),
  };
}

export function gatePostSides(scene, x, y) {
  const yaw = doorYaw(scene, x, y);
  const dx = Math.round(Math.cos(yaw));
  const dy = -Math.round(Math.sin(yaw));
  return [-1, 1].filter((side) => !OPENINGS.has(scene.rows?.[y + side * dy]?.[x + side * dx]));
}

export function raisePortcullis(portcullis, openness) {
  if (portcullis !== null) {
    portcullis.scale.y = PIECE_SCALE * (1 - (1 - PORTCULLIS_RAISED) * openness);
  }
}

export function createStructures(board, scene, assets, walls, disposables) {
  const pieces = assets.dungeon;
  const style = architectureOf(scene, pieces);
  const doorLeaves = new Map();
  let plainDoor = null;

  function plainDoorParts() {
    if (plainDoor === null) {
      plainDoor = { leaf: doorLeafBody(), frame: doorFrameBody() };
      const parts = new Set();
      for (const root of [plainDoor.leaf, plainDoor.frame]) {
        root.traverse((node) => {
          if (node.isMesh) {
            parts.add(node.geometry);
            parts.add(node.material);
          }
        });
      }
      disposables.push(...parts);
    }
    return plainDoor;
  }

  function addFloor(tile, position) {
    const turns = TURNED_FLOORS.has(style.floor) ? (tile.x * 7 + tile.y * 5 + tile.x * tile.y) % 4 : 0;
    addStatic(board, pieces.get(style.floor), position, PIECE_SCALE, false, (turns * Math.PI) / 2);
  }

  function addRun({ piece, corner, scale }, tile, position) {
    const segments = wallSegments(scene, tile.x, tile.y);
    if (segments.length > 1 && pieces.has(corner)) {
      walls.add(pieces.get(corner), position, [tile.x, tile.y], 0, PIECE_SCALE);
      return;
    }
    for (const segment of segments) {
      const along = segment.yaw === 0;
      const place = new THREE.Vector3(
        position.x + (along ? segment.offset : 0),
        0,
        position.z + (along ? 0 : segment.offset),
      );
      const size = new THREE.Vector3(segment.length * scale[0], scale[1], scale[2]);
      walls.add(pieces.get(piece), place, [tile.x, tile.y], segment.yaw, size);
    }
  }

  function addWall(tile, position) {
    if (style.core !== null && enclosedWall(scene, tile.x, tile.y)) {
      walls.add(pieces.get(style.core), position, [tile.x, tile.y], 0, PIECE_SCALE);
      return;
    }
    addRun(style.wall, tile, position);
  }

  function addBattlement(tile, position) {
    addRun(BATTLEMENT, tile, position);
  }

  function shifted(position, yaw, along, across, height = 0) {
    return new THREE.Vector3(
      position.x + along * Math.cos(yaw) + across * Math.sin(yaw),
      height,
      position.z - along * Math.sin(yaw) + across * Math.cos(yaw),
    );
  }

  function addGateFrame(tile, position, yaw) {
    const cell = [tile.x, tile.y];
    walls.add(pieces.get("castle_gate_lintel"), position, cell, yaw, PIECE_SCALE);
    for (const side of gatePostSides(scene, tile.x, tile.y)) {
      const place = shifted(position, yaw, side * 0.5, 0);
      walls.add(pieces.get("castle_gate_post"), place, cell, yaw, PIECE_SCALE);
    }
  }

  function addPortcullis(tile, position, yaw, inset) {
    const place = shifted(position, yaw, 0, inset, PORTCULLIS_TOP);
    return walls.add(pieces.get("castle_portcullis"), place, [tile.x, tile.y], yaw, PIECE_SCALE);
  }

  function addBars(tile, position) {
    const yaw = doorYaw(scene, tile.x, tile.y);
    if (style.gate) {
      addGateFrame(tile, position, yaw);
      addPortcullis(tile, position, yaw, 0);
      return;
    }
    addStatic(board, pieces.get("cell_bars"), position, DUNGEON_BARS_SCALE, true, yaw);
  }

  function addDoor(tile, position) {
    const cell = [tile.x, tile.y];
    const frameYaw = doorYaw(scene, tile.x, tile.y);
    const mirrored = doorLeafMirrored(scene, tile.x, tile.y);
    const yaw = mirrored ? frameYaw + Math.PI : frameYaw;
    const swing = doorOpenYaw(scene, tile.x, tile.y) - frameYaw;
    const openYaw = mirrored ? yaw - swing : yaw + swing;
    const open = tile.kind === "door_open";
    let portcullis = null;
    if (style.gate) {
      addGateFrame(tile, position, frameYaw);
      portcullis = addPortcullis(tile, position, frameYaw, PORTCULLIS_INSET);
      raisePortcullis(portcullis, open ? 1 : 0);
    } else {
      walls.add(plainDoorParts().frame, position, cell, frameYaw, 1);
    }
    const leaf = walls.add(
      style.gate ? pieces.get("castle_gate_leaf") : plainDoorParts().leaf,
      doorHinge(tile.x, tile.y, yaw),
      cell,
      open ? openYaw : yaw,
      style.gate ? PIECE_SCALE : 1,
    );
    if (leaf !== null) {
      doorLeaves.set(`${tile.x},${tile.y}`, {
        object: leaf,
        portcullis,
        closedYaw: yaw,
        openYaw,
        open,
        anim: null,
      });
    }
  }

  return { addFloor, addWall, addBattlement, addBars, addDoor, doorLeaves };
}
