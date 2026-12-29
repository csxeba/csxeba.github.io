import * as THREE from "three";

import { seatingFor } from "./seated-model.js";

const SEAT_SCALE = 0.5;
const ROPE_COLOR = 0x9c7a46;
const ROPE_THICKNESS = 0.018;
const ROPE_LOOPS = [
  { height: 0, radius: 0.15 },
  { height: -0.055, radius: 0.145 },
  { height: -0.11, radius: 0.14 },
];
const ROPE_DEPTH = 0.8;

export function createSeatedFx(seatSource) {
  const geometries = ROPE_LOOPS.map(
    (loop) => new THREE.TorusGeometry(loop.radius, ROPE_THICKNESS, 6, 20),
  );
  const material = new THREE.MeshStandardMaterial({ color: ROPE_COLOR, roughness: 1 });
  const chestPosition = new THREE.Vector3();

  function createRopes() {
    const ropes = new THREE.Group();
    ROPE_LOOPS.forEach((loop, index) => {
      const mesh = new THREE.Mesh(geometries[index], material);
      mesh.rotation.x = Math.PI / 2;
      mesh.scale.y = ROPE_DEPTH;
      mesh.position.y = loop.height;
      mesh.castShadow = true;
      ropes.add(mesh);
    });
    return ropes;
  }

  function createSeat() {
    if (seatSource === undefined) {
      return null;
    }
    const seat = seatSource.clone(true);
    seat.scale.setScalar(SEAT_SCALE);
    seat.rotation.y = Math.PI;
    seat.traverse((node) => {
      if (node.isMesh) {
        node.castShadow = true;
        node.receiveShadow = true;
      }
    });
    return seat;
  }

  function sync(view, fighterState) {
    const wanted = seatingFor(fighterState);
    if (wanted.seat && view.seat === undefined) {
      view.seat = createSeat();
      if (view.seat !== null) {
        view.group.add(view.seat);
      }
    }
    if (view.seat) {
      view.seat.visible = wanted.seat;
    }
    if (wanted.ropes && view.ropes === undefined && view.chest) {
      view.ropes = createRopes();
      view.group.add(view.ropes);
    }
    if (view.ropes) {
      view.ropes.visible = wanted.ropes;
      if (wanted.ropes) {
        view.group.updateMatrixWorld(true);
        view.chest.getWorldPosition(chestPosition);
        view.ropes.position.copy(view.group.worldToLocal(chestPosition));
      }
    }
  }

  function dispose() {
    for (const geometry of geometries) {
      geometry.dispose();
    }
    material.dispose();
  }

  return { sync, dispose };
}
