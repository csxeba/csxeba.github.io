import * as THREE from "three";
import { cloneModel } from "./scene3d-objects.js";
import { SHIELD_PLACE, shieldModel, weaponModel } from "./weapon-models.js";

const MAX_TILT = (24 * Math.PI) / 180;
const STANDING = 4;
const REST = new THREE.Quaternion().setFromEuler(new THREE.Euler(...SHIELD_PLACE.rotation));
const spine = new THREE.Vector3();
const top = new THREE.Vector3();
const axis = new THREE.Vector3();
const inverse = new THREE.Quaternion();
const turn = new THREE.Quaternion();
const axisMatrix = new THREE.Matrix4();

function ancestorNamed(object, name) {
  let node = object.parent;
  while (node !== null && node.name !== name) {
    node = node.parent;
  }
  return node;
}

function levelShield(object) {
  const chest = ancestorNamed(object, "chest");
  object.quaternion.copy(REST);
  if (chest === null) {
    return;
  }
  inverse.setFromRotationMatrix(axisMatrix.extractRotation(object.parent.matrixWorld)).invert();
  spine.setFromMatrixColumn(chest.matrixWorld, 1).normalize();
  spine.y += STANDING * Math.max(0, spine.y);
  spine.normalize().applyQuaternion(inverse);
  top.set(0, 1, 0).applyQuaternion(REST);
  const tilt = top.angleTo(spine);
  if (tilt <= MAX_TILT) {
    return;
  }
  axis.crossVectors(top, spine);
  if (axis.lengthSq() < 1e-8) {
    return;
  }
  object.quaternion.premultiply(turn.setFromAxisAngle(axis.normalize(), tilt - MAX_TILT));
}

export function shieldUsable({ inHand = null, offHand = null, shield = null }) {
  const grip = inHand === null ? "1h" : weaponModel(inHand).grip;
  return (
    typeof shield === "string" &&
    shield !== "" &&
    (offHand === null || offHand === "") &&
    grip !== "2h" &&
    grip !== "bow"
  );
}

export function createShield(models, shieldId) {
  const model = shieldModel(shieldId);
  const object = model === null ? null : cloneModel(models.get(model));
  if (object === null) {
    return null;
  }
  object.position.set(...SHIELD_PLACE.position);
  object.rotation.set(...SHIELD_PLACE.rotation);
  const update = object.updateMatrixWorld;
  object.updateMatrixWorld = function updateLevelled(force) {
    if (this.parent !== null) {
      levelShield(this);
    }
    update.call(this, force);
  };
  return object;
}

export function detachShield(fighterView) {
  fighterView.shield.object?.removeFromParent();
  fighterView.shield = { key: null, object: null };
}

export function attachShield(fighterView, fighterState) {
  if (!shieldUsable(fighterState)) {
    detachShield(fighterView);
    return;
  }
  const { shield } = fighterState;
  if (fighterView.shield.key === shield) {
    return;
  }
  detachShield(fighterView);
  const bone = fighterView.bones.l;
  if (bone === null) {
    return;
  }
  const object = createShield(fighterView.rig.models, shield);
  if (object !== null) {
    bone.add(object);
    fighterView.shield = { key: shield, object };
  }
}
