import * as THREE from "three";
import { cloneModel } from "./scene3d-objects.js";
import { projectilePoint } from "./scene3d-model.js";

const HAND_HEIGHT = 1.1;
const CHEST_HEIGHT = 1.15;

export function createProjectiles(board, onLightning) {
  const rigViews = new Map();
  const groups = new Set();
  let struck = null;
  const scratchWorld = new THREE.Vector3();

  function addGroup(model, rotationX) {
    const object = cloneModel(model);
    if (object === null) {
      return null;
    }
    if (rotationX !== 0) {
      object.rotation.x = rotationX;
    }
    const group = new THREE.Group();
    group.add(object);
    group.visible = false;
    board.add(group);
    groups.add(group);
    return group;
  }

  function viewsFor(rig) {
    let entry = rigViews.get(rig.id);
    if (entry === undefined) {
      const scale = rig.scale * 1.5;
      const arrow = addGroup(rig.models?.get("arrow"), 0);
      if (arrow !== null) {
        arrow.scale.setScalar(scale);
      }
      const dagger = addGroup(rig.models?.get("dobotor") ?? rig.models?.get("dagger"), Math.PI / 2);
      if (dagger !== null) {
        dagger.scale.setScalar(scale);
      }
      entry = { bow: arrow, thrown: dagger };
      rigViews.set(rig.id, entry);
    }
    return entry;
  }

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
    for (const group of groups) {
      group.visible = false;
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
    const release = shooterView.rig?.clipInfo?.get(shooterView.pose?.clip)?.release ?? 0;
    if (kind === "lightning") {
      hide();
      if (tween >= release && event !== struck) {
        struck = event;
        onLightning(event);
      }
      return;
    }
    let group = null;
    if (shooterView.rig !== null && shooterView.rig !== undefined) {
      const entry = viewsFor(shooterView.rig);
      group = Object.hasOwn(entry, kind) ? entry[kind] : null;
    }
    if (group === null || group === undefined) {
      hide();
      return;
    }
    if (tween < release) {
      hide();
      return;
    }
    const fly = release >= 1 ? 1 : (tween - release) / (1 - release);
    const hand = kind === "bow" ? "l" : "r";
    const start =
      boneWorld(shooterView.bones[hand]) ?? fallbackPoint(shooterView, HAND_HEIGHT);
    const end = boneWorld(targetView.chest) ?? fallbackPoint(targetView, CHEST_HEIGHT);
    hide();
    group.visible = true;
    const point = projectilePoint(start, end, fly);
    group.position.set(point.x, point.y, point.z);
    group.rotation.y = Math.atan2(end.x - start.x, end.z - start.z);
  }

  return { update, hide };
}
