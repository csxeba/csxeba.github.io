import { statusBadges } from "./hud.js";
import { karmaAxisModel } from "./karma-model.js";
import { poolTheme } from "./character-sheet-icons.js";
import { weaponSkillBranches } from "./weapon-skill-tree.js";

export const ATTRIBUTE_HINTS = {
  strength: "Erő: TÉ és sebzés",
  endurance: "Állóképesség: Ép-próba",
  speed: "Gyorsaság: KÉ és mozgás",
  dexterity: "Ügyesség: TÉ, VÉ, CÉ",
  health: "Egészség",
  willpower: "Akaraterő",
  perception: "Érzékelés: KÉ, CÉ",
  charisma: "Karizma: társas helyzetek",
  intelligence: "Intelligencia: képzettségpontok",
  astral: "Asztrál: Asztrális ME",
};

export const SKILL_GROUP_ORDER = ["fegyverhasznalat", "harci", "vilagi", "alvilagi"];

export const SKILL_GROUP_LABELS = {
  fegyverhasznalat: "Fegyverhasználat",
  harci: "Harci",
  vilagi: "Világi",
  alvilagi: "Alvilági",
};

export const SKILL_HINTS = {
  ketkezes_harc: "Kétkezes harc állások",
  vertviselet: "Páncél MGT/SFÉ",
  pusztitas: "Túlütés-küszöb és Ép-bónusz",
  harci_laz: "Harci láz állás",
  akrobatika: "VÉ és mozgási sebesség",
  fajdalomtures: "Ép-próba",
  pusztakezes_harc: "Fegyvertelen közelharc",
  harcteri_gyakorlat: "Hátrányos helyzet",
  fegyverhasznalat: "Fegyverhasználat",
  harcmuveszet: "Harcművészet stílus",
  pajzshasznalat: "Pajzs VÉ és MGT",
};

export const BODY_PARTS = [
  ["head", "Fej"],
  ["torso", "Törzs"],
  ["weapon_arm", "Fegyverforgató kar"],
  ["off_arm", "Másik kar"],
  ["right_leg", "Jobb láb"],
  ["left_leg", "Bal láb"],
];

export const STANCE_LABELS = {
  base: "Alapállás",
  repeat: "Ismétlő csel",
  double_defence: "Kettős védelem",
};

export function sheetHeader(sheet) {
  const ep = sheet?.ep ?? sheet?.pools?.ep ?? null;
  const maxEp = sheet?.max_ep ?? sheet?.maxEp ?? sheet?.pools?.max_ep ?? null;
  const fp = sheet?.fp ?? sheet?.pools?.fp ?? null;
  const maxFp = sheet?.max_fp ?? sheet?.maxFp ?? sheet?.pools?.max_fp ?? null;
  return {
    id: sheet?.id ?? null,
    name: sheet?.name ?? null,
    race: sheet?.race ?? null,
    clan: sheet?.clan ?? null,
    className: sheet?.class_name ?? null,
    classId: sheet?.class_id ?? null,
    subclass: sheet?.subclass ?? null,
    level: sheet?.level ?? null,
    ep,
    maxEp,
    fp,
    maxFp,
    tp: sheet?.experience?.tp ?? null,
    nextThreshold: sheet?.experience?.next ?? null,
    experience: sheet?.experience ?? null,
    levelUpAvailable: sheet?.level_up?.available === true,
    levelUpCommitAllowed: sheet?.level_up?.commit_allowed === true,
    levelUpReason: sheet?.level_up?.reason ?? null,
    god: sheet?.god ?? null,
    godName: sheet?.god_name ?? null,
    religion: sheet?.religion ?? sheet?.god_name ?? null,
    homeland: sheet?.homeland ?? null,
    alignmentLabel: karmaAxisModel(sheet?.karma ?? null)?.displayLabel || null,
  };
}

export function attributeRows(sheet) {
  const rows = Array.isArray(sheet?.attributes) ? sheet.attributes : [];
  return rows.map((row) => {
    const base = row.base ?? 0;
    const modified = row.modified ?? base;
    const engineModifier = row.modifier_text ?? row.modifier ?? null;
    let modifierText = "";
    if (engineModifier !== null) {
      modifierText = String(engineModifier);
    } else if (modified !== base) {
      const diff = modified - base;
      modifierText = `${diff > 0 ? "+" : ""}${diff}`;
    }
    return {
      id: row.id,
      name: row.name,
      base,
      modified,
      modifier: modified - base,
      total: modified,
      value: modified,
      changed: modified !== base,
      modifierText,
      modifierDisplay: modifierText !== "" ? modifierText : "0",
      engineModifier,
      hint: ATTRIBUTE_HINTS[row.id] ?? "",
    };
  });
}

function skillLevelText(skill) {
  if (skill.kind === "degree" || skill.kind === "weapon_slot") {
    return `${skill.level}. fok`;
  }
  if (skill.kind === "percent") {
    return `${skill.level}%`;
  }
  return String(skill.level);
}

export function poolPartsText(pool) {
  return `Fokbónusz: ${pool.degree_bonus ?? 0} · Vásárolt: ${pool.bought ?? 0}`;
}

export function skillGroups(sheet) {
  const skills = Array.isArray(sheet?.skills) ? sheet.skills : [];
  const buckets = new Map();
  const weaponRows = [];
  for (const skill of skills) {
    if (skill?.id === "fegyverhasznalat") {
      weaponRows.push(skill);
      continue;
    }
    const group = skill.group;
    if (!buckets.has(group)) {
      buckets.set(group, []);
    }
    buckets.get(group).push({
      id: skill.id,
      name: skill.name,
      displayName: skill.id === "harcmuveszet" && skill.weapon ? `${skill.name}: ${skill.weapon}` : skill.name,
      level: skill.level,
      levelText: skillLevelText(skill),
      weapon: skill.weapon ?? null,
      hint: SKILL_HINTS[skill.id] ?? "",
      attributes: Array.isArray(skill.attributes) ? [...skill.attributes] : [],
    });
  }
  const branches = weaponSkillBranches(weaponRows);
  if (branches.length > 0) {
    const flat = branches.flatMap((branch) =>
      branch.weapons.map((weapon) => ({
        id: weapon.id,
        name: weapon.name,
        displayName: weapon.displayName,
        level: weapon.level,
        levelText: weapon.levelText,
        weapon: weapon.weapon,
        hint: weapon.hint,
        attributes: weapon.attributes,
      })),
    );
    buckets.set("fegyverhasznalat", { branches, flat });
  }
  const known = SKILL_GROUP_ORDER.filter((group) => buckets.has(group));
  const unknown = [...buckets.keys()].filter((group) => !SKILL_GROUP_ORDER.includes(group));
  return [...known, ...unknown].map((group) => {
    const bucket = buckets.get(group);
    if (Array.isArray(bucket)) {
      return {
        group,
        label: SKILL_GROUP_LABELS[group] ?? group,
        skills: bucket,
      };
    }
    return {
      group,
      label: SKILL_GROUP_LABELS[group] ?? group,
      skills: bucket.flat,
      branches: bucket.branches,
    };
  });
}

export function combatBreakdowns(sheet) {
  const values = sheet?.combat_values ?? {};
  return [
    ["ke", "KÉ", "Kezdőérték"],
    ["te", "TÉ", "Támadóérték"],
    ["ve", "VÉ", "Védőérték"],
    ["ce", "CÉ", "Célzóérték"],
  ].map(([id, label, fullName]) => {
    const row = values[id] ?? {};
    const base = row.base ?? 0;
    const total = row.total ?? 0;
    return {
      id,
      label,
      fullName,
      base,
      weapon: row.weapon ?? 0,
      skill: row.skill ?? 0,
      armor_mgt: row.armor_mgt ?? 0,
      status_attributes: row.status_attributes ?? 0,
      status: row.status ?? 0,
      modifiers: row.modifiers ?? 0,
      modifier: total - base,
      total,
    };
  });
}

function percentOf(current, total) {
  if (!(total > 0)) {
    return 0;
  }
  return Math.max(0, Math.min(100, (current / total) * 100));
}

function vitalModel(sheet, key, fallbackCurrent, fallbackTotal) {
  const row = sheet?.vitals?.[key];
  if (row && typeof row === "object") {
    const current = Number.isFinite(row.current) ? row.current : 0;
    const base = Number.isFinite(row.base) ? row.base : 0;
    const modifier = Number.isFinite(row.modifier) ? row.modifier : 0;
    const total = Number.isFinite(row.total) ? row.total : base + modifier;
    return { current, base, modifier, total, percent: percentOf(current, total) };
  }
  const current = Number.isFinite(fallbackCurrent) ? fallbackCurrent : 0;
  const total = Number.isFinite(fallbackTotal) ? fallbackTotal : 0;
  return { current, base: total, modifier: 0, total, percent: percentOf(current, total) };
}

export function vitalModels(sheet) {
  return {
    ep: vitalModel(
      sheet,
      "ep",
      sheet?.ep ?? sheet?.pools?.ep ?? 0,
      sheet?.max_ep ?? sheet?.maxEp ?? sheet?.pools?.max_ep ?? 0,
    ),
    fp: vitalModel(
      sheet,
      "fp",
      sheet?.fp ?? sheet?.pools?.fp ?? 0,
      sheet?.max_fp ?? sheet?.maxFp ?? sheet?.pools?.max_fp ?? 0,
    ),
  };
}

export function magicResistanceRows(sheet) {
  const resistance = sheet?.magic_resistance;
  if (!resistance || typeof resistance !== "object") {
    return null;
  }
  return [
    ["astral", "AME", "Asztrális ME"],
    ["mental", "MME", "Mentális ME"],
  ].map(([id, short, label]) => {
    const row = resistance[id] && typeof resistance[id] === "object" ? resistance[id] : {};
    const base = Number.isFinite(row.base) ? row.base : 0;
    const modifier = Number.isFinite(row.modifier) ? row.modifier : 0;
    const natural = Number.isFinite(row.natural) ? row.natural : base + modifier;
    const staticShield = Number.isFinite(row.static) ? row.static : 0;
    const dynamic = Number.isFinite(row.dynamic) ? row.dynamic : 0;
    const aura = Number.isFinite(row.aura) ? row.aura : 0;
    const total = Number.isFinite(row.total)
      ? row.total
      : natural + Math.max(staticShield + dynamic, aura);
    return {
      id,
      short,
      label,
      base,
      modifier,
      natural,
      static: staticShield,
      dynamic,
      aura,
      total,
    };
  });
}

export function kapModel(sheet) {
  const kap = sheet?.kap;
  if (!kap || typeof kap !== "object") {
    return null;
  }
  return {
    backgrounds: Array.isArray(kap.backgrounds) ? kap.backgrounds : [],
    spentOnBackgrounds: Number.isFinite(kap.spent_on_backgrounds)
      ? kap.spent_on_backgrounds
      : 0,
    classCost: Number.isFinite(kap.class_cost) ? kap.class_cost : 0,
    backgroundCost: Number.isFinite(kap.background_cost) ? kap.background_cost : 0,
    perLevel: Number.isFinite(kap.per_level) ? kap.per_level : 50,
  };
}

const PSI_SCHOOLS = new Set(["pyarroni", "slan", "kyr"]);
const GRACE_SCHOOLS = new Set(["szakralis", "domvik", "darton", "ranagol", "krad"]);

function entryPool(entry, knownById) {
  if (!entry || typeof entry !== "object") {
    return null;
  }
  if (typeof entry.pool === "string" && entry.pool !== "") {
    return entry.pool;
  }
  const known = knownById.get(entry.id);
  return known && typeof known.pool === "string" ? known.pool : null;
}

export function powerSections(sheet) {
  const empty = { psi: null, arcane: null, legacy: null };
  const powers = sheet?.powers;
  if (!powers || typeof powers !== "object") {
    return empty;
  }
  const structured =
    Array.isArray(powers.schools) ||
    Array.isArray(powers.pools) ||
    Array.isArray(powers.known) ||
    Array.isArray(powers.active) ||
    (powers.pending !== undefined && powers.pending !== null);
  if (!structured) {
    return { psi: null, arcane: null, legacy: powers };
  }
  const rawPools = Array.isArray(powers.pools) ? powers.pools : [];
  const schools = Array.isArray(powers.schools) ? powers.schools : [];
  const known = Array.isArray(powers.known) ? powers.known : [];
  const active = Array.isArray(powers.active) ? powers.active : [];
  const pending = powers.pending ?? null;
  const pools = rawPools
    .filter((pool) => pool && typeof pool === "object")
    .map((pool) => {
      const max = Number.isFinite(pool.max) ? pool.max : 0;
      const current = Number.isFinite(pool.current) ? pool.current : 0;
      const result = {
        id: pool.id,
        label: pool.label ?? "",
        current,
        max,
        base: pool.base ?? max,
        modifier: pool.modifier ?? 0,
      };
      if (Number.isFinite(pool.bought)) {
        result.parts = poolPartsText(pool);
      }
      return result;
    });
  const knownById = new Map();
  for (const item of known) {
    if (item && typeof item === "object" && typeof item.id === "string") {
      knownById.set(item.id, item);
    }
  }
  const psiPool = pools.find((pool) => pool.id === "psi") ?? null;
  const gracePool = pools.find((pool) => pool.id === "grace") ?? null;
  const manaPool = pools.find((pool) => pool.id === "mana") ?? null;
  const psiSchools = schools.filter((school) => PSI_SCHOOLS.has(school?.id));
  const arcaneSchools = schools.filter((school) => !PSI_SCHOOLS.has(school?.id));
  const psiKnown = known.filter((power) => power?.pool === "psi");
  const arcaneKnown = known.filter(
    (power) => power?.pool === "grace" || power?.pool === "mana",
  );
  const psiActive = active.filter((entry) => entryPool(entry, knownById) === "psi");
  const arcaneActive = active.filter((entry) => {
    const pool = entryPool(entry, knownById);
    return pool === "grace" || pool === "mana";
  });
  const psiPending = entryPool(pending, knownById) === "psi" ? pending : null;
  const arcanePending =
    entryPool(pending, knownById) === "grace" ||
    entryPool(pending, knownById) === "mana"
      ? pending
      : null;
  const hasPsi =
    psiPool !== null ||
    psiKnown.length > 0 ||
    psiSchools.length > 0 ||
    psiActive.length > 0 ||
    psiPending !== null;
  const gracePresent =
    gracePool !== null ||
    arcaneKnown.some((power) => power?.pool === "grace") ||
    arcaneActive.some((entry) => entryPool(entry, knownById) === "grace") ||
    entryPool(arcanePending, knownById) === "grace" ||
    schools.some((school) => GRACE_SCHOOLS.has(school?.id));
  const manaPresent =
    manaPool !== null ||
    arcaneKnown.some((power) => power?.pool === "mana") ||
    arcaneActive.some((entry) => entryPool(entry, knownById) === "mana") ||
    entryPool(arcanePending, knownById) === "mana" ||
    schools.some(
      (school) => !PSI_SCHOOLS.has(school?.id) && !GRACE_SCHOOLS.has(school?.id),
    );
  const hasArcane =
    arcaneSchools.length > 0 ||
    gracePresent ||
    manaPresent ||
    arcaneKnown.length > 0 ||
    arcaneActive.length > 0 ||
    arcanePending !== null;
  const psi = hasPsi
    ? {
        pool: psiPool,
        schools: psiSchools,
        known: psiKnown,
        active: psiActive,
        pending: psiPending,
        title: "Pszi",
        buttonLabel: "Diszciplínák",
        theme: poolTheme("psi"),
        percent: psiPool ? percentOf(psiPool.current, psiPool.max) : 0,
      }
    : null;
  let arcane = null;
  if (hasArcane) {
    const kind = gracePresent ? "grace" : "mana";
    const pool = kind === "grace" ? gracePool : manaPool;
    arcane = {
      kind,
      pool,
      schools: arcaneSchools,
      known: arcaneKnown,
      active: arcaneActive,
      pending: arcanePending,
      title: kind === "grace" ? "Kegy" : "Mágia",
      buttonLabel: kind === "grace" ? "Fohászok" : "Varázslatok",
      theme: poolTheme(kind, sheet?.god ?? sheet?.god_name ?? null, schools),
      percent: pool ? percentOf(pool.current, pool.max) : 0,
    };
  }
  return { psi, arcane, legacy: null };
}

const CANONICAL_ATTRIBUTES = [
  ["strength", "Erő"],
  ["endurance", "Állóképesség"],
  ["speed", "Gyorsaság"],
  ["dexterity", "Ügyesség"],
  ["health", "Egészség"],
  ["willpower", "Akaraterő"],
  ["perception", "Érzékelés"],
  ["charisma", "Karizma"],
  ["intelligence", "Intelligencia"],
  ["astral", "Asztrál"],
];

export function skillGraphModel(sheet) {
  const source = Array.isArray(sheet?.skill_graph)
    ? sheet.skill_graph
    : Array.isArray(sheet?.skills)
      ? sheet.skills
      : [];
  const attributeRowsData = attributeRows(sheet);
  const attributes =
    attributeRowsData.length > 0
      ? attributeRowsData
      : CANONICAL_ATTRIBUTES.map(([id, name]) => ({ id, name, value: 0 }));
  const seen = new Set();
  const skills = [];
  for (const skill of source) {
    if (!skill || typeof skill !== "object" || seen.has(skill.id)) {
      continue;
    }
    seen.add(skill.id);
    const level = skill.level ?? null;
    const owned = level !== null && level !== undefined;
    skills.push({
      id: skill.id,
      name: skill.name,
      group: skill.group,
      kind: skill.kind,
      level,
      levelText: owned ? skillLevelText({ kind: skill.kind, level }) : "",
      owned,
      attributes: Array.isArray(skill.attributes) ? [...skill.attributes] : [],
    });
  }
  return {
    attributes: attributes.map((attr) => ({
      id: attr.id,
      name: attr.name,
      value: attr.value,
      skills: skills.filter((skill) => skill.attributes.includes(attr.id)),
    })),
    skills,
  };
}

export function disabledMap(fighterState) {
  if (!fighterState) {
    return {};
  }
  const map = {};
  if (
    fighterState.disabledMap &&
    typeof fighterState.disabledMap === "object" &&
    !Array.isArray(fighterState.disabledMap)
  ) {
    Object.assign(map, fighterState.disabledMap);
  }
  if (Array.isArray(fighterState.disabled)) {
    for (const entry of fighterState.disabled) {
      if (entry !== null && typeof entry === "object") {
        if (typeof entry.part === "string" && typeof entry.kind === "string") {
          map[entry.part] = entry.kind;
        }
      } else if (typeof entry === "string") {
        map[entry] = "severed";
      }
    }
  } else if (fighterState.disabled && typeof fighterState.disabled === "object") {
    Object.assign(map, fighterState.disabled);
  }
  if (Array.isArray(fighterState.paralysed)) {
    for (const part of fighterState.paralysed) {
      if (typeof part === "string" && map[part] !== "severed") {
        map[part] = "paralysed";
      }
    }
  }
  return map;
}

export function shieldRow(sheet) {
  const shield = sheet?.hands?.shield ?? null;
  if (shield === null || typeof shield !== "object") {
    return null;
  }
  return {
    id: shield.id ?? "",
    name: shield.name ?? "",
    ve: shield.ve ?? 0,
    mgt: shield.mgt ?? 0,
    text: `${shield.name ?? ""} (VÉ ${shield.ve ?? 0}, MGT ${shield.mgt ?? 0})`,
  };
}

export function martialRow(sheet) {
  const martial = sheet?.martial ?? null;
  if (martial === null || typeof martial !== "object") {
    return null;
  }
  if (typeof martial.style_problem === "string" && martial.style_problem !== "") {
    return { degree: martial.degree ?? 0, text: martial.style_problem };
  }
  const sfe = martial.sfe_reduction ?? 0;
  const size = martial.size_bonus ?? 0;
  const base = `Harcművészet: SFÉ-csökkentés −${sfe}, méretkategória +${size}`;
  return {
    degree: martial.degree ?? 0,
    sfeReduction: sfe,
    sizeBonus: size,
    magical: martial.magical === true,
    text: martial.magical === true ? `${base}, Mágikusnak számít` : base,
  };
}

export function armorRows(sheet, disabled = {}) {
  const armor = sheet?.armor ?? null;
  const covers = new Set(Array.isArray(armor?.covers) ? armor.covers : []);
  return BODY_PARTS.map(([part, label]) => {
    const covered = armor !== null && covers.has(part);
    const sfe = covered ? armor.sfe : 0;
    const baseSfe = covered ? armor.base_sfe : 0;
    const damaged =
      armor !== null && covered && (armor.destroyed === true || armor.sfe < armor.base_sfe);
    return {
      part,
      label,
      covered,
      sfe,
      baseSfe,
      damaged,
      disabled: disabled?.[part] ?? null,
    };
  });
}

export function effectChips(sheet) {
  const effects = sheet?.effects ?? {};
  const chips = [];
  if (effects.rage_active) {
    chips.push(
      effects.rage_rounds_left === null || effects.rage_rounds_left === undefined
        ? "Harci láz (végtelen)"
        : `Harci láz (${effects.rage_rounds_left} kör)`,
    );
  }
  if (Number.isInteger(effects.repeat_bonus) && effects.repeat_bonus > 0) {
    chips.push(`Ismétlő csel +${effects.repeat_bonus} TÉ`);
  }
  if (effects.battlefield_ignored) {
    chips.push("Harctéri gyakorlat");
  }
  chips.push(...statusBadges({ status_effects: effects.status_effects ?? [] }));
  return chips;
}

export function optionalBlocks(sheet) {
  return {
    powers: sheet?.powers ?? null,
    karma: sheet?.karma ?? null,
    experience: sheet?.experience ?? null,
    level_up: sheet?.level_up ?? null,
  };
}

export function karmaBlock(sheet) {
  return karmaAxisModel(sheet?.karma ?? null);
}

export function experienceBarModel(sheet) {
  if (!sheet?.experience) {
    return null;
  }
  const tp = Number.isFinite(sheet.experience.tp) ? sheet.experience.tp : 0;
  const next = Number.isFinite(sheet.experience.next) ? sheet.experience.next : null;
  return {
    tp,
    next,
    text: next === null ? "Max. szint" : `${tp} / ${next} TP`,
    percent:
      next === null
        ? 100
        : Math.max(0, Math.min(100, (tp / Math.max(1, next)) * 100)),
  };
}

export function overlaySheet(sheet, fighterState) {
  if (!sheet) {
    return null;
  }
  if (!fighterState) {
    return { ...sheet, disabled: {} };
  }
  const effects = sheet.effects ?? {};
  const hands = sheet.hands ?? {};
  let off = hands.off ?? null;
  if (fighterState.offHand === null) {
    off = null;
  } else if (typeof fighterState.offHand === "string" && hands.off?.id !== fighterState.offHand) {
    off = { id: fighterState.offHand, name: fighterState.offHand };
  }
  const poolCurrents =
    fighterState.powerPools !== null &&
    fighterState.powerPools !== undefined &&
    typeof fighterState.powerPools === "object"
      ? fighterState.powerPools
      : null;
  const powers = sheet.powers
    ? {
        ...sheet.powers,
        pools: Array.isArray(sheet.powers.pools)
          ? sheet.powers.pools.map((pool) => ({
              ...pool,
              current:
                poolCurrents !== null && Number.isFinite(poolCurrents[pool.id])
                  ? poolCurrents[pool.id]
                  : pool.current,
            }))
          : sheet.powers.pools,
        active: Array.isArray(fighterState.powerActive)
          ? fighterState.powerActive.map((entry) =>
              entry !== null && typeof entry === "object" ? { ...entry } : entry,
            )
          : sheet.powers.active,
        pending:
          fighterState.powerPending !== null && fighterState.powerPending !== undefined
            ? { ...fighterState.powerPending }
            : (sheet.powers.pending ?? null),
      }
    : null;
  const ep = fighterState.ep ?? sheet.ep ?? sheet.vitals?.ep?.current;
  const fp = fighterState.fp ?? sheet.fp ?? sheet.vitals?.fp?.current;
  const vitals =
    sheet.vitals && typeof sheet.vitals === "object"
      ? {
          ...sheet.vitals,
          ep:
            sheet.vitals.ep && typeof sheet.vitals.ep === "object"
              ? { ...sheet.vitals.ep, current: ep ?? sheet.vitals.ep.current }
              : sheet.vitals.ep,
          fp:
            sheet.vitals.fp && typeof sheet.vitals.fp === "object"
              ? { ...sheet.vitals.fp, current: fp ?? sheet.vitals.fp.current }
              : sheet.vitals.fp,
        }
      : null;
  return {
    ...sheet,
    ep,
    fp,
    ...(powers !== null ? { powers } : {}),
    ...(vitals !== null ? { vitals } : {}),
    armor: sheet.armor
      ? {
          ...sheet.armor,
          sfe: fighterState.armorSfe ?? sheet.armor.sfe,
          destroyed: fighterState.armorDestroyed ?? sheet.armor.destroyed,
        }
      : null,
    effects: {
      ...effects,
      rage_active: fighterState.rageActive ?? effects.rage_active ?? false,
      rage_rounds_left:
        fighterState.rageRoundsLeft !== undefined
          ? fighterState.rageRoundsLeft
          : (effects.rage_rounds_left ?? null),
    },
    hands: {
      ...hands,
      stance: fighterState.stance ?? hands.stance,
      defence_weapon:
        fighterState.defenceWeapon !== undefined ? fighterState.defenceWeapon : hands.defence_weapon,
      off,
    },
    disabled: disabledMap(fighterState),
  };
}
