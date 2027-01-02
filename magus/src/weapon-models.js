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

function own(grip, ids, attack = null) {
  return ids.flatMap((id) => entries(id, grip, [id], attack));
}

export const WEAPON_MODELS = Object.fromEntries([
  ...entries("dagger", "1h", ["tor", "mergezett_tor"], "stab"),
  ...own(
    "1h",
    ["kes", "leveltor", "meregfog", "beltepo", "dzsambia", "haritotor", "slan_tor", "ramiera", "langtor"],
    "stab",
  ),
  ...own("thrown", ["dobotor"], "stab"),
  ...entries("rapier", "1h", ["rapir"], "stab"),
  ...entries("sword", "1h", ["hosszu_kard"], "slice"),
  ...entries("sword", "1h", ["rovid_kard"], "slice", 0.8),
  ...own(
    "1h",
    [
      "pugoss",
      "dzsenn_szablya",
      "emrelin_kard",
      "fejvadaszkard",
      "hiequar",
      "jatagan",
      "khossas",
      "kigyokard",
      "lagoss",
      "meneth",
      "predoci_egyeneskard",
      "slan_csatakard",
      "slan_kard",
      "szablya",
      "lovagkard",
      "langkard",
      "mesterkard",
      "sequor",
      "mara_sequor",
    ],
    "slice",
  ),
  ...own("2h", ["ketkezes_kard"]),
  ...entries("axe", "1h", ["egykezes_csatabard"], "slice"),
  ...own("1h", ["csatacsillag_bard"], "slice"),
  ...entries("mace", "1h", ["egykezes_buzogany"]),
  ...own("1h", ["shadleki_buzogany", "csatacsillag_buzogany", "csatacsakany"]),
  ...entries("warhammer", "1h", ["harci_kalapacs"]),
  ...entries("club", "1h", ["furkosbot"]),
  ...entries("staff", "2h", ["rovid_bot"], null, 0.8),
  ...entries("staff", "2h", ["hosszu_bot", "villamvetes"]),
  ...entries("bow", "bow", ["rovid_ij"], null, 0.85),
  ...entries("bow", "bow", ["hosszu_ij"]),
]);

export const SHARED_WEAPON_MODELS = {
  mergezett_tor: "A méreg a játék kamerájából nem látszik, ezért a tőr modelljét kapja.",
  rovid_kard: "A hosszú kard kisebb méretben.",
  rovid_bot: "A hosszú bot kisebb méretben.",
  villamvetes: "A villámvetés bottal történik, ezért a hosszú bot modelljét kapja.",
  rovid_ij: "A hosszú íj kisebb méretben.",
};

export const SHIELD_MODELS = {
  kis_pajzs: "kis_pajzs",
  kozepes_pajzs: "kozepes_pajzs",
  nagy_pajzs: "nagy_pajzs",
};

export const SHIELD_PLACE = {
  position: [0.02, 0.035, 0.055],
  rotation: [-0.596, -0.606, -1.148],
};

export function shieldModel(shieldId) {
  return Object.hasOwn(SHIELD_MODELS, shieldId) ? SHIELD_MODELS[shieldId] : null;
}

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
