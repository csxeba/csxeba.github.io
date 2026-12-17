function entries(model, grip, ids) {
  return ids.map((id) => [id, { model, grip }]);
}

export const WEAPON_MODELS = Object.fromEntries([
  ...entries("dagger", "1h", [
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
  ]),
  ...entries("dagger", "thrown", ["dobotor"]),
  ...entries("rapier", "1h", ["rapir"]),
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
    "mesterkard",
    "predoci_egyeneskard",
    "rovid_kard",
    "sequor",
    "slan_kard",
    "szablya",
  ]),
  ...entries("axe", "1h", ["egykezes_csatabard", "csatacsillag_bard"]),
  ...entries("mace", "1h", ["egykezes_buzogany", "shadleki_buzogany", "csatacsillag_buzogany"]),
  ...entries("warhammer", "1h", ["harci_kalapacs", "csatacsakany"]),
  ...entries("club", "1h", ["furkosbot"]),
  ...entries("staff", "2h", ["rovid_bot", "villamvetes"]),
  ...entries("bow", "bow", ["rovid_ij", "hosszu_ij"]),
]);

const WEAPON_ATTACH_ROTATIONS = {
  bow: [0, 0, Math.PI],
};

export function weaponModel(weaponId) {
  if (!Object.hasOwn(WEAPON_MODELS, weaponId)) {
    return { model: "sword", grip: "1h", known: false };
  }
  const entry = WEAPON_MODELS[weaponId];
  return { model: entry.model, grip: entry.grip, known: true };
}

export function weaponAttachRotation(model) {
  return Object.hasOwn(WEAPON_ATTACH_ROTATIONS, model) ? WEAPON_ATTACH_ROTATIONS[model] : [0, 0, 0];
}
