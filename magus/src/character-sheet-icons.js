export const POWER_ICON_IDS = new Set([
  "eleterorablas",
  "gyilkos_trefa",
  "isteni_fegyver",
  "kezratetel",
  "acelos_akarat",
  "kivonas",
  "kisajtolas",
  "fajdalomcsillapitas",
  "erzekelesites",
  "hatodik_erzek",
  "kepessegjavitas",
  "roham",
  "koncentracio",
  "energia_felszabaditas",
  "psi_lokes",
  "kos_hite",
  "dobbenet",
  "sarkany_duhe",
  "sarkany_tanca",
  "sarkany_ebredese",
  "aranyharang",
  "kialtas",
  "kiteres",
  "belso_ido",
  "halalos_ujj",
  "zavaras",
  "gyogyitas",
  "aldas",
  "hit_hatalma",
  "csapas",
  "benitas",
  "retteges",
  "szent_tuz",
  "eletero_csapolas",
  "atok",
  "mereg_lassitasa",
  "magia_szetoszlatasa",
  "tuznyil",
  "tuzkard",
  "tuzaura",
  "tuzcsova",
  "tuzkitores",
  "tuzfal",
  "tuzszonyeg",
  "szalamandra_bore",
  "villamvarazs",
  "villamtuk",
  "villamlanc",
  "villampenge",
  "villamvert",
  "villamtagadas",
  "villamkeltes",
]);

export const SKILL_ICON_IDS = new Set([
  "fajdalomtures",
  "harcmuveszet",
  "pajzshasznalat",
  "fegyverhasznalat",
  "harci_laz",
  "harcteri_gyakorlat",
  "ketkezes_harc",
  "pusztakezes_harc",
  "pusztitas",
  "vertviselet",
  "akrobatika",
  "lopodzas",
  "orvtamadas",
  "veszelyerzek",
  "tapasztalati_magia",
  "zarnyitas",
  "zsebmetszes",
]);

export const ALIGNMENT_ICON_IDS = new Set(["kaosz", "rend", "halal", "elet"]);

const DEITY_IDS = [
  "domvik",
  "darton",
  "uwel",
  "ranagol",
  "tharr",
  "sogron",
  "kyr",
  "morgena",
  "krad",
];

const DEITY_THEMES = {
  domvik: { id: "domvik", label: "Domvik", className: "grace-theme-domvik", glowing: true },
  darton: { id: "darton", label: "Darton", className: "grace-theme-darton", glowing: true },
  uwel: { id: "uwel", label: "Uwel", className: "grace-theme-uwel", glowing: true },
  ranagol: { id: "ranagol", label: "Ranagol", className: "grace-theme-ranagol", glowing: true },
  tharr: { id: "tharr", label: "Tharr", className: "grace-theme-tharr", glowing: true },
  sogron: { id: "sogron", label: "Sogron", className: "grace-theme-sogron", glowing: true },
  kyr: { id: "kyr", label: "Kyr", className: "grace-theme-kyr", glowing: true },
  morgena: { id: "kyr", label: "Kyr", className: "grace-theme-kyr", glowing: true },
};

const DEFAULT_GRACE_THEME = {
  id: "pyarroni",
  label: "Pyarroni",
  className: "grace-theme-pyarroni",
  glowing: true,
};

export function powerIconPath(id) {
  return POWER_ICON_IDS.has(id) ? `assets/icons/powers/${id}.webp` : null;
}

export function skillIconPath(id) {
  return SKILL_ICON_IDS.has(id) ? `assets/icons/skills/${id}.webp` : null;
}

export function alignmentIconPath(id) {
  return ALIGNMENT_ICON_IDS.has(id) ? `assets/icons/alignment/${id}.webp` : null;
}

export function ornamentIconPath(corner) {
  return corner === "tr" || corner === "bl"
    ? `assets/icons/ornaments/corner-${corner}.webp`
    : null;
}

export function deityGraceTheme(godId, schools = []) {
  let id = String(godId ?? "").toLowerCase();
  if (id === "") {
    const entries = Array.isArray(schools) ? schools : [];
    for (const entry of entries) {
      const raw =
        typeof entry === "string" ? entry : (entry?.id ?? entry?.name ?? "");
      const candidate = String(raw).toLowerCase();
      if (DEITY_IDS.includes(candidate)) {
        id = candidate;
        break;
      }
    }
  }
  return DEITY_THEMES[id] ?? DEFAULT_GRACE_THEME;
}

export function poolTheme(poolId, godId = null, schools = []) {
  if (poolId === "psi") {
    return { id: "psi", className: "pool-theme-psi", glowing: false };
  }
  if (poolId === "mana") {
    return { id: "mana", className: "pool-theme-mana", glowing: false };
  }
  if (poolId === "grace") {
    return { ...deityGraceTheme(godId, schools), glowing: true };
  }
  return null;
}
