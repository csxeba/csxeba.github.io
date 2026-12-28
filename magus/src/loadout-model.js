export const LOADOUT_TEXTS = {
  title: "A csapat felszerelése",
  partyNext: "Tovább a felszereléshez",
  back: "Vissza",
  start: "Indulás",
  rightHand: "Jobb kéz",
  leftHand: "Bal kéz",
  rightHandAction: "Jobb kézbe",
  leftHandAction: "Bal kézbe",
  noArmor: "Nincs vért",
  emptyHand: "Üres",
  armorLabel: "Páncél",
  weaponsLabel: "Fegyverek",
  more: "Növelés",
  fewer: "Csökkentés",
};

export const LOADOUT_ERRORS = {
  unknownWeapon: "A fegyver nem szerepel a felszerelésben.",
  weaponCount: "A fegyverből legfeljebb {max} darabot vihetsz.",
  weaponBase: "A hős ezt a fegyvert nem választhatja.",
  missingMelee: "Legalább egy közelharci fegyvert el kell vinned.",
  offHandUnknown: "A másik kézbe választott fegyver nincs a felszerelésben.",
  offHandCount: "Ugyanabból a fegyverből legalább két darab kell a két kézbe.",
  offHandPair: "A két kézbe választott fegyverek nem használhatók együtt.",
  armor: "A választott páncél nem szerepel a felszerelésben.",
};

export const BODY_PART_LABELS = {
  head: "Fej",
  torso: "Törzs",
  weapon_arm: "Fegyverforgató kar",
  off_arm: "Másik kar",
  right_leg: "Jobb láb",
  left_leg: "Bal láb",
};

function heroIdOf(hero) {
  return typeof hero === "string" ? hero : (hero?.id ?? "");
}

function rosterHero(rules, hero) {
  if (hero !== null && typeof hero === "object" && Array.isArray(hero.weapons)) {
    return hero;
  }
  const heroId = heroIdOf(hero);
  const roster = Array.isArray(rules?.roster) ? rules.roster : [];
  return roster.find((entry) => entry?.id === heroId) ?? null;
}

export function heroWeaponIds(rules, hero) {
  const entry = rosterHero(rules, hero);
  if (entry === null) {
    return null;
  }
  const ids = new Set();
  for (const weapon of entry.weapons) {
    if (typeof weapon?.id === "string" && weapon.id !== "") {
      ids.add(weapon.id);
    }
  }
  return ids;
}

export function weaponById(rules, weaponId) {
  const weapons = Array.isArray(rules?.weapons) ? rules.weapons : [];
  return weapons.find((weapon) => weapon?.id === weaponId) ?? null;
}

export function armorById(rules, armorId) {
  if (armorId === null || armorId === undefined) {
    return null;
  }
  const armors = Array.isArray(rules?.armors) ? rules.armors : [];
  return armors.find((armor) => armor !== null && armor?.id === armorId) ?? null;
}

export function cloneHeroLoadout(loadout) {
  const source = loadout && typeof loadout === "object" ? loadout : {};
  const weapons = {};
  if (source.weapons && typeof source.weapons === "object") {
    for (const [weaponId, count] of Object.entries(source.weapons)) {
      if (Number.isFinite(count) && count > 0) {
        weapons[weaponId] = Math.trunc(count);
      }
    }
  }
  return {
    weapons,
    armor: typeof source.armor === "string" ? source.armor : null,
    main_hand: typeof source.main_hand === "string" ? source.main_hand : null,
    off_hand: typeof source.off_hand === "string" ? source.off_hand : null,
  };
}

export function cloneLoadoutState(state) {
  const next = {};
  if (state && typeof state === "object") {
    for (const [heroId, loadout] of Object.entries(state)) {
      next[heroId] = cloneHeroLoadout(loadout);
    }
  }
  return next;
}

export function createLoadoutState(rules, party) {
  const state = {};
  const heroes = Array.isArray(party) ? party : [];
  for (const hero of heroes) {
    const heroId = heroIdOf(hero);
    if (heroId === "") {
      continue;
    }
    state[heroId] = cloneHeroLoadout(rules?.defaults?.[heroId]);
  }
  return state;
}

export function changeWeaponCount(state, rules, heroId, weaponId, delta) {
  const next = cloneLoadoutState(state);
  const hero = next[heroId];
  if (!hero) {
    return next;
  }
  const weapon = weaponById(rules, weaponId);
  if (!weapon) {
    return next;
  }
  const maximum = Number.isFinite(weapon.max) ? Math.max(0, weapon.max) : 0;
  const current = Number.isFinite(hero.weapons[weaponId]) ? hero.weapons[weaponId] : 0;
  const amount = Number.isFinite(delta) ? Math.trunc(delta) : 0;
  const count = Math.max(0, Math.min(maximum, current + amount));
  if (count === 0) {
    delete hero.weapons[weaponId];
    if (hero.main_hand === weaponId) {
      hero.main_hand = null;
    }
    if (hero.off_hand === weaponId) {
      hero.off_hand = null;
    }
  } else {
    hero.weapons[weaponId] = count;
  }
  return next;
}

export function addWeapon(state, rules, heroId, weaponId) {
  return changeWeaponCount(state, rules, heroId, weaponId, 1);
}

export function removeWeapon(state, rules, heroId, weaponId) {
  return changeWeaponCount(state, rules, heroId, weaponId, -1);
}

export function setHand(state, rules, heroId, hand, weaponId) {
  const next = cloneLoadoutState(state);
  const hero = next[heroId];
  if (!hero) {
    return next;
  }
  const value = typeof weaponId === "string" && weaponId !== "" ? weaponId : null;
  if (hand === "off") {
    hero.off_hand = value;
  } else {
    hero.main_hand = value;
  }
  return next;
}

export function setArmor(state, rules, heroId, armorId) {
  const next = cloneLoadoutState(state);
  const hero = next[heroId];
  if (!hero) {
    return next;
  }
  if (armorId === null || armorId === undefined) {
    if (Array.isArray(rules?.armors) && rules.armors.includes(null)) {
      hero.armor = null;
    }
    return next;
  }
  if (typeof armorId === "string" && armorById(rules, armorId) !== null) {
    hero.armor = armorId;
  }
  return next;
}

export function pairAllowed(rules, heroId, mainId, offId) {
  const pairs = rules?.pairs?.[heroId];
  if (!Array.isArray(pairs)) {
    return false;
  }
  return pairs.some(
    (pair) => Array.isArray(pair) && pair[0] === mainId && pair[1] === offId,
  );
}

export function heroLoadoutErrors(rules, heroRef, heroState, heroEntry = null) {
  const errors = [];
  const heroId = heroIdOf(heroRef);
  const ownedWeapons = heroWeaponIds(rules, heroEntry ?? heroRef);
  const loadout = cloneHeroLoadout(heroState);
  const armorList = Array.isArray(rules?.armors) ? rules.armors : [];
  if (loadout.armor === null) {
    if (!armorList.includes(null)) {
      errors.push(LOADOUT_ERRORS.armor);
    }
  } else if (armorById(rules, loadout.armor) === null) {
    errors.push(LOADOUT_ERRORS.armor);
  }
  for (const [weaponId, count] of Object.entries(loadout.weapons)) {
    const weapon = weaponById(rules, weaponId);
    if (!weapon) {
      errors.push(LOADOUT_ERRORS.unknownWeapon);
      continue;
    }
    if (ownedWeapons !== null && !ownedWeapons.has(weaponId)) {
      errors.push(LOADOUT_ERRORS.weaponBase);
      continue;
    }
    const maximum = Number.isFinite(weapon.max) ? weapon.max : 0;
    if (!Number.isInteger(count) || count < 1 || count > maximum) {
      errors.push(LOADOUT_ERRORS.weaponCount.replace("{max}", String(maximum)));
    }
  }
  const mainWeapon = weaponById(rules, loadout.main_hand);
  const mainSelected =
    loadout.main_hand !== null &&
    Number.isInteger(loadout.weapons[loadout.main_hand]) &&
    loadout.weapons[loadout.main_hand] >= 1;
  const mainValid =
    mainWeapon !== null && mainWeapon.kind === "melee" && mainSelected;
  if (!mainValid) {
    errors.push(LOADOUT_ERRORS.missingMelee);
  }
  if (loadout.off_hand !== null && mainValid) {
    const offWeapon = weaponById(rules, loadout.off_hand);
    const offCount = Number.isInteger(loadout.weapons[loadout.off_hand])
      ? loadout.weapons[loadout.off_hand]
      : 0;
    if (offWeapon === null || offCount < 1) {
      errors.push(LOADOUT_ERRORS.offHandUnknown);
    } else if (loadout.off_hand === loadout.main_hand && offCount < 2) {
      errors.push(LOADOUT_ERRORS.offHandCount);
    } else if (offWeapon.kind !== "melee") {
      errors.push(LOADOUT_ERRORS.offHandPair);
    } else if (!pairAllowed(rules, heroId, loadout.main_hand, loadout.off_hand)) {
      errors.push(LOADOUT_ERRORS.offHandPair);
    }
  }
  return [...new Set(errors)];
}

export function loadoutErrors(rules, state, party) {
  const errors = [];
  const heroes = Array.isArray(party) ? party : Object.keys(state ?? {});
  for (const hero of heroes) {
    const heroId = heroIdOf(hero);
    if (heroId === "" || !state || typeof state[heroId] !== "object") {
      continue;
    }
    for (const message of heroLoadoutErrors(rules, hero, state[heroId])) {
      if (!errors.includes(message)) {
        errors.push(message);
      }
    }
  }
  return errors;
}

export function loadoutValid(rules, state, party) {
  return loadoutErrors(rules, state, party).length === 0;
}

export function loadoutPayload(state, party) {
  const payload = {};
  const heroes = Array.isArray(party) ? party : Object.keys(state ?? {});
  for (const hero of heroes) {
    const heroId = heroIdOf(hero);
    if (heroId === "" || !state || typeof state[heroId] !== "object") {
      continue;
    }
    const loadout = cloneHeroLoadout(state[heroId]);
    payload[heroId] = {
      weapons: { ...loadout.weapons },
      armor: loadout.armor,
      main_hand: loadout.main_hand ?? "",
      off_hand: loadout.off_hand,
    };
  }
  return payload;
}

export function weaponStatsText(weapon) {
  if (!weapon) {
    return "";
  }
  if (weapon.kind === "ranged" || weapon.kind === "thrown") {
    return `CÉ ${weapon.ce ?? 0}`;
  }
  return `KÉ ${weapon.ke ?? 0} · TÉ ${weapon.te ?? 0} · VÉ ${weapon.ve ?? 0}`;
}

export function armorCoversText(armor) {
  if (!armor || !Array.isArray(armor.covers)) {
    return "";
  }
  return armor.covers
    .map((part) => BODY_PART_LABELS[part] ?? part)
    .filter((label) => typeof label === "string" && label !== "")
    .join(", ");
}

export function heroLoadoutSummary(rules, heroId, heroState) {
  const loadout = cloneHeroLoadout(heroState);
  const mainWeapon = weaponById(rules, loadout.main_hand);
  const offWeapon = weaponById(rules, loadout.off_hand);
  const armor = armorById(rules, loadout.armor);
  const mainName = mainWeapon?.name ?? LOADOUT_TEXTS.emptyHand;
  const offName = offWeapon?.name ?? LOADOUT_TEXTS.emptyHand;
  const armorName = armor?.name ?? LOADOUT_TEXTS.noArmor;
  return `${LOADOUT_TEXTS.rightHand}: ${mainName} · ${LOADOUT_TEXTS.leftHand}: ${offName} · ${LOADOUT_TEXTS.armorLabel}: ${armorName}`;
}
