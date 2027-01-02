import { PART_NAMES, splitPercentileRoll } from "./dice-cinematic-model.js";

function eventData(event) {
  if (event === null || event === undefined || typeof event !== "object") {
    return {};
  }
  return event.data !== null && typeof event.data === "object" ? event.data : {};
}

function toCell(raw) {
  if (!Array.isArray(raw) || raw.length < 2) {
    return null;
  }
  const x = Number(raw[0]);
  const y = Number(raw[1]);
  return Number.isFinite(x) && Number.isFinite(y) ? [x, y] : null;
}

function positionOf(fighter) {
  if (fighter === null || fighter === undefined || typeof fighter !== "object") {
    return null;
  }
  return toCell(fighter.position ?? fighter.pos);
}

function fighterById(fighters, id) {
  if (fighters === null || fighters === undefined || id === null || id === undefined) {
    return null;
  }
  if (Array.isArray(fighters)) {
    return fighters.find((fighter) => fighter !== null && fighter.id === id) ?? null;
  }
  if (typeof fighters === "object") {
    return fighters[id] ?? null;
  }
  return null;
}

function eventFocus(event) {
  if (event === null || event === undefined || typeof event !== "object") {
    return null;
  }
  const data = eventData(event);
  return toCell(
    event.pos ?? event.position ?? event.cell ?? data.pos ?? data.position ?? data.cell,
  );
}

function resolveCell(fighters, id, fallback) {
  return positionOf(fighterById(fighters, id)) ?? fallback ?? null;
}

function fighterName(fighters, id) {
  const fighter = fighterById(fighters, id);
  return fighter?.name ?? id ?? "";
}

function finiteNumber(value) {
  return Number.isFinite(value) ? value : null;
}

function cleanRolls(rolls) {
  if (!Array.isArray(rolls)) {
    return [];
  }
  return rolls
    .filter((value) => Number.isFinite(value))
    .map((value) => Math.round(value));
}

function parseDiceExpr(text) {
  if (typeof text !== "string") {
    return null;
  }
  const match = /^\s*(\d*)\s*[kKdD]\s*(\d+)\s*(?:([+-])\s*(\d+))?\s*$/.exec(text);
  if (match === null) {
    return null;
  }
  const count = match[1] === "" ? 1 : Number(match[1]);
  const sides = Number(match[2]);
  const bonus =
    match[3] === undefined ? 0 : (match[3] === "-" ? -1 : 1) * Number(match[4]);
  if (!Number.isInteger(count) || count < 0 || !Number.isInteger(sides) || sides <= 0) {
    return null;
  }
  return { count, sides, bonus };
}

function parseDiceEntries(diceText, rolls) {
  const numbers = cleanRolls(rolls);
  const expr = parseDiceExpr(diceText);
  if (expr === null) {
    return { dice: [], bonus: 0, rolls: numbers };
  }
  const dice = [];
  if (numbers.length <= expr.count) {
    for (let index = 0; index < expr.count && index < numbers.length; index += 1) {
      const value = numbers[index];
      dice.push({
        sides: expr.sides,
        value,
        ignites: value === expr.sides,
        chain: [],
      });
    }
    return { dice, bonus: expr.bonus, rolls: numbers };
  }
  let cursor = 0;
  for (let index = 0; index < expr.count; index += 1) {
    if (cursor >= numbers.length) {
      break;
    }
    const first = numbers[cursor];
    cursor += 1;
    const entry = {
      sides: expr.sides,
      value: first,
      ignites: first === expr.sides,
      chain: [],
    };
    let current = first;
    while (current === expr.sides) {
      if (cursor >= numbers.length) {
        break;
      }
      const next = numbers[cursor];
      cursor += 1;
      entry.chain.push({ value: next, ignites: next === expr.sides });
      current = next;
    }
    dice.push(entry);
  }
  return { dice, bonus: expr.bonus, rolls: numbers };
}

function signedBonus(value) {
  return value >= 0 ? `+${value}` : `−${Math.abs(value)}`;
}

function criticalDamageLabel(prefix, ep, fp) {
  return fp > 0 ? `${prefix} −${ep} Ép −${fp} Fp` : `${prefix} −${ep} Ép`;
}

function attackParts(data, statLabel, statValue) {
  const listed = Array.isArray(data.attack_parts)
    ? data.attack_parts.filter((part) => part !== null && typeof part === "object")
    : [];
  if (listed.length > 0) {
    return listed;
  }
  return [{ label: statLabel, value: finiteNumber(statValue) ?? 0 }];
}

function attackSteps(data, start, statLabel, statValue) {
  let total = Number.isFinite(start) ? start : 0;
  return attackParts(data, statLabel, statValue).map((part) => {
    const value = finiteNumber(part.value) ?? 0;
    total += value;
    return {
      label: part.label === null || part.label === undefined ? "" : String(part.label),
      value,
      total,
    };
  });
}

function defenseSteps(data) {
  const listed = Array.isArray(data.defense_parts)
    ? data.defense_parts.filter((part) => part !== null && typeof part === "object")
    : [];
  const source =
    listed.length > 0
      ? listed
      : [{ label: "VÉ", value: finiteNumber(data.ve ?? data.against) ?? 0 }];
  return source.map((part) => ({
    label: part.label === null || part.label === undefined ? "" : String(part.label),
    value: finiteNumber(part.value) ?? 0,
  }));
}

function isDoubleZero(roll, auto) {
  return roll === 100 || auto === "00";
}

function isAutoOne(roll, auto) {
  return auto === "01" || roll === 1;
}

function isNotable(result, roll, auto) {
  return (
    result === "overstrike" ||
    isDoubleZero(roll, auto) ||
    isAutoOne(roll, auto)
  );
}

function isUndeadFighter(fighters, id) {
  const fighter = fighterById(fighters, id);
  if (fighter === null || typeof fighter !== "object") {
    return false;
  }
  if (fighter.race === "eloholt" || fighter.undead === true) {
    return true;
  }
  return Number.isFinite(fighter.max_fp) && fighter.max_fp === 0;
}

export function attackCinematic({ attack = null, fighters = null } = {}) {
  const data = eventData(attack);
  const actorId = attack?.actor ?? null;
  const targetId = attack?.target ?? null;
  const isPower = attack?.type === "power_attack";
  const isRanged = data.kind === "ranged";
  const statLabel = isRanged ? "CÉ" : "TÉ";
  const statValue = isPower ? data.value : isRanged ? data.ce : data.te;
  const roll = finiteNumber(data.roll);
  const split = splitPercentileRoll(roll);
  const steps = attackSteps(data, roll, statLabel, statValue);
  const ve = finiteNumber(isPower ? data.against : data.ve);
  const total = finiteNumber(
    isPower ? (roll === null ? null : roll + (finiteNumber(data.value) ?? 0)) : data.total,
  );
  const comparison = total > ve ? ">" : total < ve ? "<" : "=";
  const result = isPower ? (data.result ?? (data.hit ? "hit" : "miss")) : data.result;
  const feint = data.feint === true;
  const overstrike = result === "overstrike";
  const doubleZero = isDoubleZero(roll, data.auto);
  const autoOne = isAutoOne(roll, data.auto);
  const hit = result === "hit" || overstrike;
  let verdict;
  if (overstrike && doubleZero) {
    verdict = "Túlütés! 100!";
  } else if (overstrike) {
    verdict = "Túlütés!";
  } else if (doubleZero) {
    verdict = "100!";
  } else if (hit) {
    verdict = feint ? "Talált! A jobb kéz következik." : "Talált!";
  } else if (autoOne) {
    verdict = "01! Automatikus kudarc";
  } else {
    verdict = "Mellé!";
  }
  const tone = overstrike || doubleZero ? "crit" : hit ? "hit" : "miss";
  return {
    kind: "attack",
    title: feint ? "Ismétlő csel" : isRanged ? "Célzó dobás" : "Támadó dobás",
    attackerName: fighterName(fighters, actorId),
    targetName: fighterName(fighters, targetId),
    attackerIcon: isRanged ? "🏹" : "⚔",
    dice: split,
    statLabel,
    start: roll,
    steps,
    ve,
    defenseSteps: defenseSteps(data),
    comparison,
    verdict,
    tone,
    attackerCell: resolveCell(fighters, actorId, eventFocus(attack)),
    defenderCell: resolveCell(fighters, targetId, null),
    isRanged,
    actorId,
    targetId,
    notable: isNotable(result, roll, data.auto),
    tens: split.tens,
    ones: split.ones,
  };
}

export function damageCinematic({
  attack = null,
  location = null,
  damage = null,
  fighters = null,
} = {}) {
  const attackData = eventData(attack);
  const data = eventData(damage);
  const actorId = attack?.actor ?? damage?.actor ?? null;
  const targetId = attack?.target ?? damage?.target ?? null;
  const isRanged = attackData.kind === "ranged";
  const targetName = fighterName(fighters, targetId);
  const overstrike = attackData.result === "overstrike";
  const roll = finiteNumber(attackData.roll);
  const doubleZero = isDoubleZero(roll, attackData.auto);
  const parsed = parseDiceEntries(data.dice, data.rolls);
  const base = parsed.rolls.reduce((total, value) => total + value, 0);
  const diceBonus = parsed.bonus;
  const sneak =
    data.orvtamadas !== null &&
    typeof data.orvtamadas === "object" &&
    Number.isFinite(data.orvtamadas.bonus)
      ? data.orvtamadas.bonus
      : 0;
  const multiplier = finiteNumber(data.multiplier) ?? 1;
  const sfe = finiteNumber(data.sfe) ?? 0;
  const sfeIgnored = data.sfe_ignored === true;
  const raw = finiteNumber(data.raw) ?? (base + diceBonus + sneak) * multiplier;
  const destructionEp = finiteNumber(data.destruction_ep) ?? 0;
  const extraEp = finiteNumber(data.extra_ep) ?? 0;
  const undead = isUndeadFighter(fighters, targetId);
  const start = overstrike
    ? { ep: base, fp: undead ? 0 : 2 * base }
    : { ep: 0, fp: undead ? 0 : base };
  let ep = start.ep;
  let fp = start.fp;
  const steps = [];

  function pushStep(label, tone, nextEp, nextFp) {
    if (nextEp === ep && nextFp === fp) {
      return;
    }
    steps.push({
      label,
      tone,
      ep: nextEp,
      fp: nextFp,
      delta: { ep: nextEp - ep, fp: nextFp - fp },
    });
    ep = nextEp;
    fp = nextFp;
  }

  function addDamage(amount, label, tone) {
    if (amount === 0) {
      return;
    }
    const nextEp = overstrike ? ep + amount : ep;
    const nextFp = undead ? 0 : overstrike ? fp + 2 * amount : fp + amount;
    pushStep(label, tone, nextEp, nextFp);
  }

  addDamage(diceBonus, `Fegyver ${signedBonus(diceBonus)}`, "bonus");
  addDamage(sneak, `Orvtámadás ${signedBonus(sneak)}`, "bonus");
  if (multiplier !== 1) {
    const nextEp = ep * multiplier;
    const nextFp = undead ? 0 : fp * multiplier;
    pushStep(`Roham ×${multiplier}`, "bonus", nextEp, nextFp);
  }
  if (!sfeIgnored && sfe > 0) {
    const absorbed = Math.min(raw, sfe);
    if (absorbed > 0) {
      const nextEp = overstrike ? ep - absorbed : ep;
      const nextFp = undead ? 0 : overstrike ? fp - 2 * absorbed : fp - absorbed;
      pushStep(
        `${targetName} vértje ${absorbed} sebzést felfog!`,
        "armor",
        nextEp,
        nextFp,
      );
    }
  }
  if (doubleZero) {
    const extra = extraEp - destructionEp;
    if (extra > 0) {
      const nextEp = ep + extra;
      const fpDelta = undead ? 0 : 2 * extra;
      const nextFp = undead ? 0 : fp + fpDelta;
      pushStep(criticalDamageLabel("100!", extra, fpDelta), "critical", nextEp, nextFp);
    }
  }
  if (destructionEp > 0) {
    const nextEp = ep + destructionEp;
    const fpDelta = undead ? 0 : 2 * destructionEp;
    const nextFp = undead ? 0 : fp + fpDelta;
    pushStep(
      criticalDamageLabel("Pusztítás", destructionEp, fpDelta),
      "critical",
      nextEp,
      nextFp,
    );
  }

  let locationView = null;
  if (location !== null && location !== undefined) {
    const locationData =
      location.data !== null && typeof location.data === "object"
        ? location.data
        : location;
    const part = locationData.part ?? null;
    locationView = {
      roll: finiteNumber(locationData.roll),
      partName: part === null ? "" : (PART_NAMES[part] ?? String(part)),
    };
  }

  return {
    kind: "damage",
    title: overstrike ? "Túlütés" : "Sebzés",
    attackerName: fighterName(fighters, actorId),
    targetName,
    attackerIcon: isRanged ? "🏹" : "⚔",
    dice: parsed.dice,
    location: locationView,
    start,
    steps,
    final: {
      ep: finiteNumber(data.ep_loss) ?? 0,
      fp: finiteNumber(data.fp_loss) ?? 0,
    },
    notable: isNotable(attackData.result, roll, attackData.auto),
    attackerCell: resolveCell(fighters, actorId, eventFocus(attack ?? damage)),
    defenderCell: resolveCell(fighters, targetId, null),
    isRanged,
    actorId,
    targetId,
  };
}

export function feintDamage({ attack = null, feint = null, fighters = null } = {}) {
  const feintData = eventData(feint);
  const attackData = eventData(attack);
  const actorId = attack?.actor ?? feint?.actor ?? null;
  const targetId = attack?.target ?? feint?.target ?? null;
  const isRanged = attackData.kind === "ranged";
  const parsed = parseDiceEntries(feintData.dice, feintData.rolls);
  const bonus = finiteNumber(feintData.bonus) ?? 0;
  return {
    kind: "feint_bonus",
    title: "Ismétlő csel",
    attackerName: fighterName(fighters, actorId),
    targetName: fighterName(fighters, targetId),
    attackerIcon: isRanged ? "🏹" : "⚔",
    dice: parsed.dice,
    final: `Bónusz: TÉ +${bonus}`,
    attackerCell: resolveCell(fighters, actorId, eventFocus(attack ?? feint)),
    defenderCell: resolveCell(fighters, targetId, null),
    isRanged,
    actorId,
    targetId,
  };
}

export function initiativeCinematic({
  initiative = null,
  fighters = null,
  hidden = new Set(),
} = {}) {
  const data = eventData(initiative);
  const rolls =
    data.rolls !== null && typeof data.rolls === "object" ? data.rolls : {};
  const groups = Array.isArray(data.groups) ? data.groups : [];
  const hiddenIds = hidden instanceof Set ? hidden : new Set(Array.isArray(hidden) ? hidden : []);
  const entries = [];
  const seen = new Set();
  for (const group of groups) {
    if (!Array.isArray(group)) {
      continue;
    }
    for (const id of group) {
      if (typeof id !== "string" || seen.has(id) || hiddenIds.has(id)) {
        continue;
      }
      seen.add(id);
      const entry = rolls[id] ?? {};
      const fighter = fighterById(fighters, id);
      entries.push({
        id,
        name: fighter?.name ?? id,
        side: fighter?.side ?? null,
        roll: entry.roll ?? null,
        ke: entry.ke ?? null,
        total: entry.total ?? null,
      });
    }
  }
  return {
    kind: "initiative",
    title: `${initiative?.round ?? ""}. harci kör – Kezdeményezés`,
    entries,
  };
}
