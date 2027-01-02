const ROLL_EVENT_TYPES = new Set([
  "initiative",
  "attack",
  "power_attack",
  "damage",
  "shield_bash",
  "disarm",
]);

function lookupName(names, id) {
  if (!names) return String(id);
  if (typeof names.get === "function") {
    const value = names.get(id);
    return value === undefined || value === null ? String(id) : String(value);
  }
  const value = names[id];
  return value === undefined || value === null ? String(id) : String(value);
}

function formatInitiative(event, names) {
  const data = event.data || {};
  const rolls = data.rolls || {};
  const groups = data.groups || [];
  const winners = new Set(groups[0] || []);

  const entries = Object.entries(rolls)
    .map(([id, entry]) => ({
      id,
      name: lookupName(names, id),
      roll: entry.roll,
      base: entry.ke,
      total: entry.total,
      winner: winners.has(id),
    }))
    .sort((a, b) => b.total - a.total);

  const winnerEntries = entries.filter((entry) => entry.winner);
  const summary = winnerEntries.length === 1 ? `${winnerEntries[0].name} kezd` : "Egyszerre";
  const primaryWinner = winnerEntries[0] || entries[0];

  return {
    kind: "ke",
    badge: "KÉ",
    title: "Kezdeményezés",
    tone: "neutral",
    entries,
    dieMax: 10,
    dieValue: primaryWinner ? primaryWinner.roll : 0,
    summary,
  };
}

function formatAttack(event, names) {
  const data = event.data || {};
  const isRanged = data.kind === "ranged";
  const baseLabel = isRanged ? "CÉ" : "TÉ";
  const baseValue = isRanged ? data.ce : data.te;
  const actorName = lookupName(names, event.actor);
  const targetName = lookupName(names, event.target);
  const relation = data.total >= data.ve ? "≥" : "<";

  let outcome;
  if (data.result === "overstrike") {
    outcome = "Túlütés!";
  } else if (data.auto === "00") {
    outcome = "00! Találat";
  } else if (data.auto === "01") {
    outcome = "01! Kudarc";
  } else if (data.result === "hit") {
    outcome = "Találat";
  } else {
    outcome = "Mellé";
  }

  let tone;
  if (data.result === "overstrike" || data.auto === "00") {
    tone = "crit";
  } else if (data.auto === "01") {
    tone = "miss";
  } else if (data.result === "hit") {
    tone = "hit";
  } else {
    tone = "miss";
  }

  return {
    kind: isRanged ? "ce" : "te",
    badge: isRanged ? "CÉ" : "TÉ",
    title: `${actorName} → ${targetName}`,
    dieLabel: "k100",
    dieValue: data.roll,
    dieMax: 100,
    baseLabel,
    baseValue,
    total: data.total,
    targetValue: data.ve,
    relation,
    outcome,
    tone,
    formula: `${baseLabel} ${baseValue} + k100(${data.roll}) = ${data.total} ${relation} VÉ ${data.ve}`,
  };
}

function formatPowerAttack(event, names) {
  const data = event.data || {};
  const isRanged = data.kind === "ranged";
  const baseLabel = isRanged ? "CÉ" : "TÉ";
  const baseValue = data.value;
  const actorName = lookupName(names, event.actor);
  const targetName = lookupName(names, event.target);
  const total = (data.roll ?? 0) + (baseValue ?? 0);
  const relation = total >= (data.against ?? 0) ? "≥" : "<";
  const result = data.result ?? (data.hit ? "hit" : "miss");
  let outcome;
  if (result === "overstrike") {
    outcome = "Túlütés!";
  } else if (result === "hit") {
    outcome = "Találat";
  } else {
    outcome = "Mellé";
  }
  const tone = result === "overstrike" ? "crit" : result === "hit" ? "hit" : "miss";
  return {
    kind: isRanged ? "ce" : "te",
    badge: isRanged ? "CÉ" : "TÉ",
    title: `${actorName} → ${targetName}`,
    dieLabel: "k100",
    dieValue: data.roll,
    dieMax: 100,
    baseLabel,
    baseValue,
    total,
    targetValue: data.against,
    relation,
    outcome,
    tone,
    formula: `${baseLabel} ${baseValue} + k100(${data.roll}) = ${total} ${relation} VÉ ${data.against}`,
  };
}

function formatDamage(event, names) {
  const data = event.data || {};
  const rolls = Array.isArray(data.rolls) ? data.rolls : [];
  const fpLoss = data.fp_loss ?? 0;
  const epLoss = data.ep_loss ?? 0;
  const sfe = data.sfe ?? 0;
  const sfeIgnored = Boolean(data.sfe_ignored);
  const actorName = lookupName(names, event.actor);
  const targetName = lookupName(names, event.target);

  let tone;
  if (epLoss > 0) {
    tone = "crit";
  } else if (fpLoss > 0) {
    tone = "hit";
  } else {
    tone = "miss";
  }

  let outcome;
  if (epLoss > 0 && fpLoss > 0) {
    outcome = `-${epLoss} Ép, -${fpLoss} Fp`;
  } else if (epLoss > 0) {
    outcome = `-${epLoss} Ép`;
  } else if (fpLoss > 0) {
    outcome = `-${fpLoss} Fp`;
  } else {
    outcome = "Páncél felfogta";
  }

  let sfeNote = "";
  if (sfeIgnored) {
    sfeNote = " (SFÉ átütve)";
  } else if (sfe > 0) {
    sfeNote = ` − SFÉ ${sfe}`;
  }

  return {
    kind: "damage",
    badge: "SEBZÉS",
    title: `${actorName} → ${targetName}`,
    dieLabel: data.dice,
    dieValue: data.raw,
    dieMax: Math.max(6, data.raw ?? 0),
    rolls,
    sfe,
    sfeIgnored,
    final: data.final,
    pool: data.pool,
    fpLoss,
    epLoss,
    tone,
    outcome,
    formula: `${data.dice} [${rolls.join("+")}] = ${data.raw}${sfeNote} → ${data.final}`,
  };
}

function formatShieldBash(event, names) {
  const data = event.data || {};
  const actorName = lookupName(names, event.actor);
  const targetName = lookupName(names, event.target);
  const attackerTotal = data.attacker_total ?? 0;
  const defenderTotal = data.defender_total ?? 0;
  const relation = attackerTotal > defenderTotal ? ">" : "≤";
  const path = Array.isArray(data.path) ? data.path : [];
  const steps = Math.max(0, path.length - 1);
  let outcome = data.success ? "Lökés!" : "Nem sikerült";
  if (data.success && data.wall_hit === true) {
    outcome = "Falnak csapódik!";
  } else if (data.success && steps > 0) {
    outcome = `Hátralökve: ${steps} mező`;
  }
  return {
    kind: "shield_bash",
    badge: "LÖKÉS",
    title: `${actorName} → ${targetName}`,
    dieLabel: "k10",
    dieValue: data.attacker_roll ?? 0,
    dieMax: 10,
    outcome,
    tone: data.success ? "hit" : "miss",
    formula:
      `Erő ${data.attacker_roll ?? 0}+${data.attacker_strength ?? 0}=${attackerTotal} ` +
      `${relation} ${defenderTotal}`,
  };
}

function formatDisarm(event, names) {
  const data = event.data || {};
  const actorName = lookupName(names, event.actor);
  const targetName = lookupName(names, event.target);
  const total = (data.roll ?? 0) + (data.te ?? 0);
  const relation = total >= (data.ve ?? 0) ? "≥" : "<";
  return {
    kind: "disarm",
    badge: "LEFEGYVERZÉS",
    title: `${actorName} → ${targetName}`,
    dieLabel: "k100",
    dieValue: data.roll ?? 0,
    dieMax: 100,
    outcome: data.success ? "Lefegyverezve" : "Nem sikerült",
    tone: data.success ? "hit" : "miss",
    formula: `TÉ ${data.te ?? 0} + k100(${data.roll ?? 0}) = ${total} ${relation} VÉ ${data.ve ?? 0}`,
  };
}

export function formatRollCard(event, names) {
  if (!event || !ROLL_EVENT_TYPES.has(event.type)) return null;
  if (event.type === "initiative") return formatInitiative(event, names);
  if (event.type === "attack") return formatAttack(event, names);
  if (event.type === "power_attack") return formatPowerAttack(event, names);
  if (event.type === "shield_bash") return formatShieldBash(event, names);
  if (event.type === "disarm") return formatDisarm(event, names);
  return formatDamage(event, names);
}

export function formatRollCards(events, names) {
  if (!Array.isArray(events)) return [];
  return events.map((event) => formatRollCard(event, names)).filter((card) => card !== null);
}
