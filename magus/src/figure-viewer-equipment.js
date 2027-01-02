import { createDressedFigure, loadDress } from "./figure-armor.js";
import { encodeLook } from "./figure-viewer-model.js";
import { createShield } from "./fighter-shield.js";
import { cloneModel } from "./scene3d-objects.js";
import { WEAPON_MODELS, weaponAttachRotation, weaponModel } from "./weapon-models.js";

function weaponInfo(id) {
  return Object.hasOwn(WEAPON_MODELS, id) ? weaponModel(id) : { model: id, scale: 1 };
}

function attachWeapon(bone, id, rig) {
  if (bone === null || bone === undefined) {
    return null;
  }
  const { model, scale } = weaponInfo(id);
  const object = cloneModel(rig.models.get(model));
  if (object === null) {
    return null;
  }
  object.scale.setScalar(scale);
  object.rotation.set(...weaponAttachRotation(model));
  bone.add(object);
  return object;
}

export function equipmentOf(state, spec) {
  return {
    weapon: spec.weapon ?? state.weapon,
    off: spec.off ?? state.off,
    armor: spec.armor ?? state.armor,
    shield: spec.shield ?? state.shield,
  };
}

function withoutArmor(look) {
  const { armor: _armor, ...parts } = look?.parts ?? {};
  return { ...look, parts };
}

function wearer({ armor }, look) {
  return {
    appearance: { look: armor === null ? look : withoutArmor(look) },
    ...(armor === null ? {} : { armor_id: armor }),
  };
}

export function equipmentKey(character, equipment, look) {
  const { weapon, off, armor, shield } = equipment;
  return [character, weapon ?? "", off ?? "", armor ?? "", shield ?? "", encodeLook(look)].join("|");
}

export function loadEquipment(assets, character, equipment, look) {
  return loadDress(assets, character, wearer(equipment, look));
}

export function dressCell(assets, character, equipment, look) {
  return createDressedFigure(
    assets,
    character,
    assets.characters.get(character),
    wearer(equipment, look),
  );
}

export function attachEquipment(slots, { weapon, off, shield }, rig) {
  let bow = null;
  for (const [id, hand] of [[weapon, "r"], [off, "l"]]) {
    if (id === null) {
      continue;
    }
    const isBow = weaponInfo(id).model === "bow";
    const object = attachWeapon(isBow ? slots.l : slots[hand], id, rig);
    bow = isBow ? object : bow;
  }
  const object = shield === null ? null : createShield(rig.models, shield);
  if (object !== null) {
    slots.l?.add(object);
  }
  return bow;
}
