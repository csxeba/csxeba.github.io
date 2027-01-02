import * as THREE from "three";
import { cellToWorld } from "./camera-model.js";

const MARKER_Y = 0.05;
const PATH_MAX_POINTS = 48;
const PATH_DISC_COUNT = 48;
const PATH_DISC_COLOR = 0xb8730a;
const PATH_END_COLOR = 0xffc21a;
const PATH_HAZARD_DISC_COLOR = 0xff5236;
const PATH_HAZARD_END_COLOR = 0xff2e1a;

export function createPathMarkers(threeScene, disposables) {
  const cellScratch = { x: 0, z: 0 };
  const pathDiscGeometry = new THREE.CircleGeometry(0.16, 20);
  const pathDiscMaterial = new THREE.MeshBasicMaterial({
    color: PATH_DISC_COLOR,
    transparent: true,
    opacity: 0.55,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const pathHazardDiscMaterial = new THREE.MeshBasicMaterial({
    color: PATH_HAZARD_DISC_COLOR,
    transparent: true,
    opacity: 0.85,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const pathEndGeometry = new THREE.CircleGeometry(0.24, 24);
  const pathEndMaterial = new THREE.MeshBasicMaterial({
    color: PATH_END_COLOR,
    transparent: true,
    opacity: 0.85,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const pathHazardEndMaterial = new THREE.MeshBasicMaterial({
    color: PATH_HAZARD_END_COLOR,
    transparent: true,
    opacity: 0.95,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const pathDiscs = [];
  for (let index = 0; index < PATH_DISC_COUNT; index += 1) {
    const disc = new THREE.Mesh(pathDiscGeometry, pathDiscMaterial);
    disc.rotation.x = -Math.PI / 2;
    disc.visible = false;
    threeScene.add(disc);
    pathDiscs.push(disc);
  }
  const pathEnd = new THREE.Mesh(pathEndGeometry, pathEndMaterial);
  pathEnd.rotation.x = -Math.PI / 2;
  pathEnd.visible = false;
  threeScene.add(pathEnd);
  const pathPositions = new Float32Array(PATH_MAX_POINTS * 3);
  const pathGeometry = new THREE.BufferGeometry();
  pathGeometry.setAttribute("position", new THREE.BufferAttribute(pathPositions, 3));
  pathGeometry.setDrawRange(0, 0);
  const pathLineMaterial = new THREE.LineBasicMaterial({
    color: PATH_DISC_COLOR,
    transparent: true,
    opacity: 0.75,
    depthWrite: false,
  });
  const pathLine = new THREE.Line(pathGeometry, pathLineMaterial);
  pathLine.frustumCulled = false;
  pathLine.visible = false;
  threeScene.add(pathLine);
  disposables.push(
    pathDiscGeometry,
    pathDiscMaterial,
    pathHazardDiscMaterial,
    pathEndGeometry,
    pathEndMaterial,
    pathHazardEndMaterial,
    pathGeometry,
    pathLineMaterial,
  );

  function update(path, hazardCells) {
    const cells = Array.isArray(path) ? path : [];
    const hazardKeys = new Set(
      (Array.isArray(hazardCells) ? hazardCells : [])
        .filter((cell) => Array.isArray(cell) && cell.length === 2)
        .map((cell) => `${cell[0]},${cell[1]}`),
    );
    const count = Math.min(cells.length, PATH_MAX_POINTS);
    for (let index = 0; index < count; index += 1) {
      const world = cellToWorld(cells[index], cellScratch);
      pathPositions[index * 3] = world.x;
      pathPositions[index * 3 + 1] = MARKER_Y;
      pathPositions[index * 3 + 2] = world.z;
    }
    pathGeometry.attributes.position.needsUpdate = true;
    pathGeometry.setDrawRange(0, count);
    pathLine.visible = count >= 2;
    for (let index = 0; index < pathDiscs.length; index += 1) {
      const disc = pathDiscs[index];
      const show = index < count;
      disc.visible = show;
      if (!show) {
        continue;
      }
      const cell = cells[index];
      const hazard = hazardKeys.has(`${cell[0]},${cell[1]}`);
      disc.material = hazard ? pathHazardDiscMaterial : pathDiscMaterial;
      const world = cellToWorld(cell, cellScratch);
      disc.position.set(world.x, MARKER_Y, world.z);
    }
    const endCell = count > 0 ? cells[count - 1] : null;
    pathEnd.visible = endCell !== null;
    if (endCell !== null) {
      const hazard = hazardKeys.has(`${endCell[0]},${endCell[1]}`);
      pathEnd.material = hazard ? pathHazardEndMaterial : pathEndMaterial;
      const world = cellToWorld(endCell, cellScratch);
      pathEnd.position.set(world.x, MARKER_Y + 0.002, world.z);
    }
  }

  return { update };
}
