import * as THREE from "three";
import { cloneModel } from "./scene3d-objects.js";
import { projectilePoint } from "./scene3d-model.js";

const HAND_HEIGHT = 1.1;
const CHEST_HEIGHT = 1.15;
const LIGHTNING_CORE_COLOR = 0xcfeaff;
const LIGHTNING_EMISSIVE = 0x3f8dff;
const LIGHTNING_GLOW_COLOR = 0x3388ff;
const LIGHTNING_CORE_GEOMETRY = new THREE.CylinderGeometry(0.045, 0.045, 1, 6);
const LIGHTNING_GLOW_GEOMETRY = new THREE.CylinderGeometry(0.14, 0.14, 1, 6);
const LIGHTNING_CORE_MATERIAL = new THREE.MeshStandardMaterial({
  color: LIGHTNING_CORE_COLOR,
  emissive: LIGHTNING_EMISSIVE,
  emissiveIntensity: 3,
  roughness: 0.25,
  metalness: 0,
});
const LIGHTNING_GLOW_MATERIAL = new THREE.MeshBasicMaterial({
  color: LIGHTNING_GLOW_COLOR,
  transparent: true,
  opacity: 0.35,
  blending: THREE.AdditiveBlending,
  depthWrite: false,
});

function lightningBolt() {
  const group = new THREE.Group();
  const core = new THREE.Mesh(LIGHTNING_CORE_GEOMETRY, LIGHTNING_CORE_MATERIAL);
  core.rotation.x = Math.PI / 2;
  const glow = new THREE.Mesh(LIGHTNING_GLOW_GEOMETRY, LIGHTNING_GLOW_MATERIAL);
  glow.rotation.x = Math.PI / 2;
  group.add(core, glow);
  group.visible = false;
  return group;
}

export function createProjectiles(board, assets) {
  const views = { bow: null, thrown: null, lightning: null };
  const arrow = cloneModel(assets.models.get("arrow"));
  if (arrow !== null) {
    const group = new THREE.Group();
    group.add(arrow);
    group.visible = false;
    board.add(group);
    views.bow = group;
  }
  const dagger = cloneModel(assets.models.get("dagger"));
  if (dagger !== null) {
    dagger.rotation.x = Math.PI / 2;
    const group = new THREE.Group();
    group.add(dagger);
    group.visible = false;
    board.add(group);
    views.thrown = group;
  }
  const lightning = lightningBolt();
  board.add(lightning);
  views.lightning = lightning;

  const scratchWorld = new THREE.Vector3();

  function boneWorld(bone) {
    if (bone === null) {
      return null;
    }
    bone.getWorldPosition(scratchWorld);
    return { x: scratchWorld.x, y: scratchWorld.y, z: scratchWorld.z };
  }

  function fallbackPoint(fighterView, height) {
    const position = fighterView.group.position;
    return { x: position.x, y: height, z: position.z };
  }

  function hide() {
    for (const group of Object.values(views)) {
      if (group !== null) {
        group.visible = false;
      }
    }
  }

  function update(state, event, tween, fighterViews, kindOf) {
    if (event.type !== "attack" || event.data.kind !== "ranged") {
      hide();
      return;
    }
    const shooterView = fighterViews.get(event.actor);
    const targetView = fighterViews.get(event.target);
    const shooterState = state.fighters[event.actor];
    if (shooterView === undefined || targetView === undefined || shooterState === undefined) {
      hide();
      return;
    }
    const kind = kindOf(shooterState);
    const group = Object.hasOwn(views, kind) ? views[kind] : null;
    if (group === null) {
      hide();
      return;
    }
    const hand = kind === "bow" ? "l" : "r";
    const start =
      boneWorld(shooterView.bones[hand]) ?? fallbackPoint(shooterView, HAND_HEIGHT);
    const end = boneWorld(targetView.chest) ?? fallbackPoint(targetView, CHEST_HEIGHT);
    hide();
    group.visible = true;
    const point = projectilePoint(start, end, tween);
    group.position.set(point.x, point.y, point.z);
    group.rotation.y = Math.atan2(end.x - start.x, end.z - start.z);
  }

  return { update, hide };
}
