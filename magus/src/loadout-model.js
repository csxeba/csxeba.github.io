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
  shieldLabel: "Pajzs",
  noShield: "Nincs pajzs",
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
  shield: "A választott pajzs nem szerepel a felszerelésben.",
  shieldTwoHand: "Pajzzsal nem használhatsz kétkezes fegyvert.",
  shieldOffHand: "Pajzzsal nem vihetsz másik fegyvert a másik kézbe.",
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
  const heroId = heroIdOf(hero);
  const allowed = rules?.hero_weapons?.[heroId];
  if (Array.isArray(allowed)) {
    return new Set(allowed.filter((id) => typeof id === "string" && id !== ""));
  }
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

export function shieldById(rules, shieldId) {
  if (shieldId === null || shieldId === undefined) {
    return null;
  }
  const shields = Array.isArray(rules?.shields) ? rules.shields : [];
  return shields.find((shield) => shield !== null && shield?.id === shieldId) ?? null;
}

function effectiveShield(rules, heroId, heroState) {
  if (heroState && Object.hasOwn(heroState, "shield")) {
    return typeof heroState.shield === "string" ? heroState.shield : null;
  }
  const own = rules?.own_shields?.[heroId];
  return typeof own === "string" ? own : null;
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
  const copy = {
    weapons,
    armor: typeof source.armor === "string" ? source.armor : null,
    main_hand: typeof source.main_hand === "string" ? source.main_hand : null,
    off_hand: typeof source.off_hand === "string" ? source.off_hand : null,
  };
  if (Object.hasOwn(source, "shield")) {
    copy.shield = typeof source.shield === "string" ? source.shield : null;
  }
  return copy;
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

function armorAllowedForHero(rules, heroId, armorId) {
  const allowed = rules?.allowed_armors?.[heroId];
  if (Array.isArray(allowed)) {
    return allowed.some((value) => value === armorId);
  }
  if (armorId === null || armorId === undefined) {
    return Array.isArray(rules?.armors) && rules.armors.includes(null);
  }
  return armorById(rules, armorId) !== null;
}

export function setArmor(state, rules, heroId, armorId) {
  const next = cloneLoadoutState(state);
  const hero = next[heroId];
  if (!hero) {
    return next;
  }
  const value = armorId === null || armorId === undefined ? null : armorId;
  if (armorAllowedForHero(rules, heroId, value)) {
    hero.armor = value;
  }
  return next;
}

export function setShield(state, rules, heroId, shieldId) {
  const next = cloneLoadoutState(state);
  const hero = next[heroId];
  if (!hero) {
    return next;
  }
  const value = typeof shieldId === "string" && shieldId !== "" ? shieldId : null;
  const allowed = rules?.allowed_shields?.[heroId];
  if (Array.isArray(allowed)) {
    if (!allowed.some((entry) => entry === value)) {
      return next;
    }
  } else if (value !== null && shieldById(rules, value) === null) {
    return next;
  }
  hero.shield = value;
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
  if (!armorAllowedForHero(rules, heroId, loadout.armor)) {
    errors.push(LOADOUT_ERRORS.armor);
  }
  if (Object.hasOwn(loadout, "shield") && loadout.shield !== null) {
    const allowed = rules?.allowed_shields?.[heroId] ?? rules?.shields ?? [];
    const own = rules?.own_shields?.[heroId];
    if (loadout.shield !== own && !allowed.some((entry) => entry === loadout.shield)) {
      errors.push(LOADOUT_ERRORS.shield);
    }
  }
  const activeShield = effectiveShield(rules, heroId, loadout);
  if (activeShield !== null) {
    for (const [weaponId] of Object.entries(loadout.weapons)) {
      const weapon = weaponById(rules, weaponId);
      if (weapon?.two_handed === true) {
        errors.push(LOADOUT_ERRORS.shieldTwoHand);
      }
    }
    if (loadout.off_hand !== null) {
      errors.push(LOADOUT_ERRORS.shieldOffHand);
    }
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
    if (Object.hasOwn(loadout, "shield")) {
      payload[heroId].shield = loadout.shield;
    }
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
  let summary = `${LOADOUT_TEXTS.rightHand}: ${mainName} · ${LOADOUT_TEXTS.leftHand}: ${offName} · ${LOADOUT_TEXTS.armorLabel}: ${armorName}`;
  if (Array.isArray(rules?.shields)) {
    const shield = shieldById(rules, effectiveShield(rules, heroId, loadout));
    summary += ` · ${LOADOUT_TEXTS.shieldLabel}: ${shield?.name ?? LOADOUT_TEXTS.noShield}`;
  }
  return summary;
}
