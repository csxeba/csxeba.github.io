const FEMALE_CHARACTERS = new Set(["rogue", "scout", "princess", "shieldmaiden", "sorceress"]);
const WITHOUT_ARMOR = new Set([
  "aquir",
  "skeleton_mage",
  "skeleton_minion",
  "skeleton_rogue",
  "skeleton_warrior",
]);
const UNARMORED = { looks: ["cloth"] };
const BULKY = { cloak: ["robe", "fur"], sash: ["clan"] };

export const ARMOR_MODELS = {
  fegyverkabat: { looks: ["cloth"] },
  borpancel: { looks: ["leather"] },
  kemenyitett_borvertezet: { looks: ["leather"] },
  lancing: { looks: ["mail"] },
  sodronying: { looks: ["mail"] },
  pikkelyvert: { looks: ["scale", "mail"] },
  gyurus_vertezet: { piece: "gyurus_vertezet" },
  brigandin: { piece: "brigandin" },
  lemezvertezet: { piece: "lemezvertezet" },
  rakozott_pancel: { piece: "rakozott_pancel" },
  mellvert: { piece: "mellvert" },
  felvertezet: { piece: "felvertezet" },
  teljes_vertezet: { piece: "teljes_vertezet" },
  gladiatorvert: { piece: "gladiatorvert" },
  krani_vert: { piece: "krani_vert" },
  kardmuvesz_vert: { piece: "kardmuvesz_vert" },
};

export function armorFit(modelKey) {
  if (WITHOUT_ARMOR.has(modelKey)) {
    return null;
  }
  return FEMALE_CHARACTERS.has(modelKey) ? "female" : "male";
}

export function wornArmorId(fighter) {
  if (fighter?.armor_id !== undefined) {
    return fighter.armor_id;
  }
  const armor = fighter?.armor;
  if (armor === null) {
    return null;
  }
  return typeof armor?.id === "string" ? armor.id : undefined;
}

function modelOf(armorId) {
  if (armorId === null) {
    return UNARMORED;
  }
  return typeof armorId === "string" && Object.hasOwn(ARMOR_MODELS, armorId) ? ARMOR_MODELS[armorId] : null;
}

function options(spec, part) {
  return spec?.parts?.[part]?.options ?? {};
}

function withParts(look, parts) {
  return { ...(look ?? {}), parts: { ...parts, ...(look?.parts ?? {}) } };
}

export function dressOf(spec, modelKey, fighter) {
  const look = fighter?.appearance?.look ?? null;
  const plain = { look, piece: null };
  const model = modelOf(wornArmorId(fighter));
  if (model === null || armorFit(modelKey) === null || spec === null || spec === undefined) {
    return plain;
  }
  const armors = options(spec, "armor");
  const chosen = look?.parts?.armor;
  if (typeof chosen === "string" && Object.hasOwn(armors, chosen)) {
    return plain;
  }
  if (model.piece === undefined) {
    const option = model.looks.find((name) => Object.hasOwn(armors, name));
    return option === undefined ? plain : { look: withParts(look, { armor: option }), piece: null };
  }
  const bare = {};
  for (const [part, bulky] of Object.entries(BULKY)) {
    if (bulky.includes(spec.parts?.[part]?.default)) {
      bare[part] = "none";
    }
  }
  return { look: withParts(look, bare), piece: { id: model.piece, fit: armorFit(modelKey) } };
}
