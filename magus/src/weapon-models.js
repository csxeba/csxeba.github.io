function entries(model, grip, ids, attack = null, scale = null) {
  return ids.map((id) => [
    id,
    {
      model,
      grip,
      ...(attack === null ? {} : { attack }),
      ...(scale === null ? {} : { scale }),
    },
  ]);
}

export const WEAPON_MODELS = Object.fromEntries([
  ...entries(
    "dagger",
    "1h",
    [
      "kes",
      "tor",
      "leveltor",
      "meregfog",
      "beltepo",
      "dzsambia",
      "haritotor",
      "slan_tor",
      "ramiera",
      "mergezett_tor",
      "langtor",
    ],
    "stab",
  ),
  ...entries("dagger", "thrown", ["dobotor"], "stab"),
  ...entries("rapier", "1h", ["rapir"], "stab"),
  ...entries("sword", "1h", [
    "pugoss",
    "dzsenn_szablya",
    "emrelin_kard",
    "fejvadaszkard",
    "hiequar",
    "hosszu_kard",
    "jatagan",
    "khossas",
    "kigyokard",
    "lagoss",
    "meneth",
    "predoci_egyeneskard",
    "slan_csatakard",
    "szablya",
  ], "slice"),
  ...entries("sword", "1h", ["lovagkard", "langkard", "mesterkard"], "slice", 1.1),
  ...entries("sword", "1h", ["rovid_kard", "slan_kard"], "slice", 0.8),
  ...entries("sword", "2h", ["ketkezes_kard"], null, 1.4),
  ...entries("sequor", "1h", ["sequor"], "slice"),
  ...entries("mara_sequor", "1h", ["mara_sequor"], "slice"),
  ...entries("axe", "1h", ["egykezes_csatabard", "csatacsillag_bard"], "slice"),
  ...entries("mace", "1h", ["egykezes_buzogany", "shadleki_buzogany", "csatacsillag_buzogany"]),
  ...entries("warhammer", "1h", ["harci_kalapacs", "csatacsakany"]),
  ...entries("club", "1h", ["furkosbot"]),
  ...entries("staff", "2h", ["rovid_bot"], null, 0.8),
  ...entries("staff", "2h", ["hosszu_bot", "villamvetes"]),
  ...entries("bow", "bow", ["rovid_ij"], null, 0.85),
  ...entries("bow", "bow", ["hosszu_ij"]),
]);

const WEAPON_ATTACH_ROTATIONS = {
  bow: [0, 0, Math.PI],
};

const ICON_TILT = (35 * Math.PI) / 180;
const WEAPON_ICON_ROTATIONS = {
  bow: [-Math.PI / 2, -ICON_TILT, 0],
  arrow: [-Math.PI / 2, -ICON_TILT, 0],
};
const WEAPON_DEFAULT_ICON_ROTATION = [0, 0.45, ICON_TILT];

export function weaponModel(weaponId) {
  if (!Object.hasOwn(WEAPON_MODELS, weaponId)) {
    return { model: "sword", grip: "1h", known: false, scale: 1 };
  }
  const entry = WEAPON_MODELS[weaponId];
  return { model: entry.model, grip: entry.grip, known: true, scale: entry.scale ?? 1 };
}

export function weaponAttack(weaponId) {
  if (!Object.hasOwn(WEAPON_MODELS, weaponId)) {
    return "chop";
  }
  return WEAPON_MODELS[weaponId].attack ?? "chop";
}

export function weaponAttachRotation(model) {
  return Object.hasOwn(WEAPON_ATTACH_ROTATIONS, model) ? WEAPON_ATTACH_ROTATIONS[model] : [0, 0, 0];
}

export function weaponIconRotation(model) {
  return Object.hasOwn(WEAPON_ICON_ROTATIONS, model)
    ? WEAPON_ICON_ROTATIONS[model]
    : WEAPON_DEFAULT_ICON_ROTATION;
}

export function weaponFallbackSymbol(weapon) {
  if (weapon?.unarmed === true) {
    return "✊";
  }
  if (weapon?.kind === "ranged") {
    return "🏹";
  }
  if (weapon?.kind === "thrown") {
    return "🗡";
  }
  return "⚔";
}
