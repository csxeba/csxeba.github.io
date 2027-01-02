export const COMPASS = { n: "É", ne: "ÉK", e: "K", se: "DK", s: "D", sw: "DNy", w: "Ny", nw: "ÉNy" };

export const PART_NAMES = {
  head: "fej",
  torso: "törzs",
  weapon_arm: "fegyverforgató kar",
  off_arm: "másik kar",
  left_leg: "bal láb",
  right_leg: "jobb láb",
};

export const PART_POSSESSIVES = {
  head: "feje",
  torso: "törzse",
  weapon_arm: "fegyverforgató karja",
  off_arm: "másik karja",
  left_leg: "bal lába",
  right_leg: "jobb lába",
};

export const STATE_NAMES = {
  unconscious: "eszméletét veszti",
  conscious: "magához tér",
  dead: "meghal",
  paralysed: "lesérül",
  severed: "súlyosan lesérül",
};

export const POOL_LABELS = { psi: "Ψp", grace: "Kegy", mana: "Mp" };

export const ATTRIBUTE_NAMES = {
  strength: "Erő",
  endurance: "Állóképesség",
  speed: "Gyorsaság",
  dexterity: "Ügyesség",
  health: "Egészség",
  willpower: "Akaraterő",
  perception: "Érzékelés",
  charisma: "Karizma",
  intelligence: "Intelligencia",
  astral: "Asztrál",
};

export const STATUS_NAMES = {
  kabult: "kábult",
  gyomorrontas: "gyomorrontás",
  spicces: "spicces",
  enyhe_mereg: "enyhe mérgezés",
};

export const ELEMENT_NAMES = {
  fire: "tűz",
  lightning: "villám",
  holy: "szent",
  dark: "sötét",
  mind: "elme",
  none: "semleges",
};

export const RESIST_KIND_LABELS = {
  astral: "asztrál",
  mental: "mentális",
  both: "asztrál és mentális",
  willpower_check: "akaraterő",
  strength_check: "erő",
};

export const SKILL_REASON_LABELS = {
  stealth: "lopakodás",
  lockpick: "zárnyitás",
  pickpocket: "zsebmetszés",
  lockpick_noise: "zajpróba",
};

export const GUARD_STATUS_RESULTS = {
  alert: "riadóztat",
  investigating: "gyanút fog",
  unalert: "nyugalomban",
};

export const TWO_WEAPON_STANCE_LABELS = {
  base: "Alapállás",
  repeat: "Ismétlő csel",
  double_defence: "Kettős védelem",
};

export const POWER_BROKEN_REASONS = {
  damage: "sebzés miatt megszakadt",
  target_lost: "célpont elveszett",
  incapacitated: "cselekvésképtelen lett",
  combat_end: "a harc végével megszűnt",
  suppressed: "Zavarás miatt megszakadt",
};

export const RAGE_REASON_LABELS = {
  rage_sparing: "társak kímélése",
  rage_end: "harci láz megszüntetése",
};

export const CHARGE_BREAK_PHRASES = {
  down: "harcképtelenség miatt",
  hurt: "megsebesült",
  psi: "egy diszciplína megakasztotta",
  target_close: "a célpont túl közel lépett",
  target_away: "a célpont elérhetetlen",
  target_down: "a célpont harcképtelen",
};

function nameLookup(names, id) {
  if (names === null || names === undefined || id === null || id === undefined) {
    return null;
  }
  if (typeof names.get === "function") {
    const value = names.get(id);
    return typeof value === "string" && value !== "" ? value : null;
  }
  const value = names[id];
  return typeof value === "string" && value !== "" ? value : null;
}

export function signed(value) {
  const number = Number(value);
  if (!Number.isFinite(number) || number === 0) {
    return "0";
  }
  return number > 0 ? `+${number}` : `−${Math.abs(number)}`;
}

export function plain(value) {
  if (!Number.isFinite(Number(value))) {
    return "0";
  }
  const number = Number(value);
  return number < 0 ? `−${Math.abs(number)}` : String(number);
}

export function createLogContext({ names = new Map(), weapons = new Map(), hidden = null, fighters = [] } = {}) {
  const hiddenIds = hidden instanceof Set ? hidden : new Set(hidden ?? []);
  const nameMap = names instanceof Map ? names : new Map(Object.entries(names ?? {}));
  const weaponMap = weapons instanceof Map ? weapons : new Map(Object.entries(weapons ?? {}));
  const fighterList = Array.isArray(fighters) ? fighters : [];
  return {
    names: nameMap,
    weapons: weaponMap,
    hidden: hiddenIds,
    fighters: fighterList,
    nameOf(id, fallback = null) {
      if (this.hidden.has(id)) {
        return fallback;
      }
      return nameLookup(this.names, id) ?? fallback;
    },
    weaponName(id) {
      return nameLookup(this.weapons, id);
    },
    isHidden(id) {
      return typeof id === "string" && this.hidden.has(id);
    },
    sideName(side) {
      if (typeof side !== "string") {
        return "valamelyik fél";
      }
      const direct = this.nameOf(side, null);
      if (direct !== null) {
        return direct;
      }
      const found = this.fighters.filter(
        (fighter) =>
          fighter?.side === side &&
          fighter.bystander !== true &&
          !this.hidden.has(fighter?.id),
      );
      if (found.length > 0) {
        return found.map((fighter) => fighter.name ?? "valaki").join(", ");
      }
      if (side === "hosok") {
        return "a hősök";
      }
      if (side === "ellenfel") {
        return "az ellenfél";
      }
      return "valamelyik fél";
    },
  };
}

export function actorOf(event, context, fallback = "Valaki") {
  if (event.actor === null || event.actor === undefined) {
    return fallback;
  }
  return context.nameOf(event.actor, null);
}

export function targetOf(event, context, fallback = null) {
  if (event.target === null || event.target === undefined) {
    return fallback;
  }
  return context.nameOf(event.target, fallback);
}

export function hiddenEvent(event, context) {
  const ids = [event.actor, event.target, event.data?.target];
  return ids.some((id) => typeof id === "string" && context.isHidden(id));
}

export function unknownActor(event, context) {
  return (
    typeof event.actor === "string" &&
    event.actor !== "" &&
    context.nameOf(event.actor, null) === null
  );
}

export function namesFromFighters(fighters, extraNames = null) {
  const names = new Map();
  if (extraNames instanceof Map) {
    for (const [id, name] of extraNames) {
      names.set(id, name);
    }
  } else if (extraNames && typeof extraNames === "object") {
    for (const [id, name] of Object.entries(extraNames)) {
      names.set(id, name);
    }
  }
  for (const fighter of Array.isArray(fighters) ? fighters : []) {
    if (typeof fighter?.id === "string" && typeof fighter.name === "string") {
      names.set(fighter.id, fighter.name);
    }
  }
  return names;
}

export function weaponsFromFighters(fighters, extraWeapons = null) {
  const weapons = new Map();
  if (extraWeapons instanceof Map) {
    for (const [id, name] of extraWeapons) {
      weapons.set(id, name);
    }
  } else if (extraWeapons && typeof extraWeapons === "object") {
    for (const [id, name] of Object.entries(extraWeapons)) {
      weapons.set(id, name);
    }
  }
  for (const fighter of Array.isArray(fighters) ? fighters : []) {
    for (const weapon of fighter?.weapons ?? []) {
      if (typeof weapon?.id === "string" && typeof weapon.name === "string") {
        weapons.set(weapon.id, weapon.name);
      }
    }
  }
  return weapons;
}
