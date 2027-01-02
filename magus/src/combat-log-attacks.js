import { accusative } from "./hungarian-model.js";
import { ELEMENT_NAMES, actorOf, plain, signed, targetOf } from "./log-context.js";

function diceMax(expression) {
  if (typeof expression !== "string") {
    return null;
  }
  const match = /^(\d+)k(\d+)([+-]\d+)?$/i.exec(expression.trim());
  if (match === null) {
    return null;
  }
  return (
    Number.parseInt(match[1], 10) * Number.parseInt(match[2], 10) +
    (match[3] === undefined ? 0 : Number.parseInt(match[3], 10))
  );
}

function partsFormula(parts, total, prefix) {
  if (!Array.isArray(parts) || parts.length === 0) {
    return { base: `${prefix} ${total}`, modifiers: [] };
  }
  const cleaned = parts
    .filter((part) => part !== null && typeof part === "object")
    .map((part) => ({ label: String(part.label ?? ""), value: Number(part.value) }))
    .filter((part) => part.label !== "" && Number.isFinite(part.value) && part.value !== 0);
  const baseIndex = cleaned.findIndex((part) => part.label.startsWith("Alap"));
  if (baseIndex < 0) {
    return {
      base: `${prefix} ${total}`,
      modifiers: cleaned.map((part) => `${part.label} ${signed(part.value)}`),
    };
  }
  const base = cleaned[baseIndex];
  return {
    base: `${prefix} ${base.value}`,
    modifiers: cleaned
      .filter((_part, index) => index !== baseIndex)
      .map((part) => `${part.label} ${signed(part.value)}`),
  };
}

function defenseFormula(parts, total) {
  if (!Array.isArray(parts) || parts.length === 0) {
    return `VÉ ${total}`;
  }
  const cleaned = parts
    .filter((part) => part !== null && typeof part === "object")
    .map((part) => ({ label: String(part.label ?? ""), value: Number(part.value) }))
    .filter((part) => part.label !== "" && Number.isFinite(part.value) && part.value !== 0);
  if (cleaned.length === 0) {
    return `VÉ ${total}`;
  }
  return `VÉ ${total} (${cleaned
    .map((part) => `${part.label} ${part.label.startsWith("Alap") ? String(part.value) : signed(part.value)}`)
    .join(", ")})`;
}

function relation(total, ve) {
  return total >= ve ? "≥" : "<";
}

function attackNotes(data) {
  const notes = [];
  if (data.auto === "01") {
    notes.push("01: automatikus kudarc");
  }
  if (data.auto === "00") {
    notes.push("00: automatikus találat");
  }
  if (data.result === "overstrike" && Number.isInteger(data.overstrike_margin)) {
    notes.push(`Túlütés (Δ ≥ ${data.overstrike_margin})`);
  }
  if (data.simultaneous === true) {
    notes.push("egyszerre");
  }
  if (data.friendly_fire === true) {
    notes.push("társ ellen");
  }
  if (data.feint === true) {
    notes.push("ismétlő csel");
  }
  if (data?.orvtamadas && typeof data.orvtamadas === "object") {
    const condition = data.orvtamadas.condition === "rear" ? "hátulról" : "meglepetés";
    notes.push(`orvtámadás (${data.orvtamadas.degree}. fok, ${condition}, +${data.orvtamadas.dice})`);
  }
  return notes;
}

export function formatAttack(event, context) {
  const data = event.data ?? {};
  const actor = actorOf(event, context);
  const target = targetOf(event, context);
  if (actor === null || target === null) {
    return null;
  }
  const isRanged = data.kind === "ranged";
  const prefix = isRanged ? "CÉ" : "TÉ";
  const attackValue = isRanged ? data.ce : data.te;
  const attack = partsFormula(data.attack_parts, attackValue, prefix);
  const total = Number.isFinite(data.total) ? data.total : (data.roll ?? 0) + (attackValue ?? 0);
  const result =
    data.result === "overstrike" ? "túlütött" : data.result === "hit" ? "talált" : "nem talált";
  const notes = attackNotes(data);
  const mods = attack.modifiers.length > 0 ? ` + módosítók (${attack.modifiers.join(", ")})` : "";
  const suffix = notes.length > 0 ? ` [${notes.join("; ")}]` : "";
  const tone =
    data.result === "overstrike" || data.auto === "00"
      ? "crit"
      : data.result === "hit"
        ? "hit"
        : "miss";
  return {
    text:
      `${actor} támadja ${accusative(target)}: k100 = ${plain(data.roll)} + ${attack.base}${mods} = ${plain(total)} ` +
      `${relation(total, data.ve ?? 0)} ${defenseFormula(data.defense_parts, data.ve ?? 0)} → ${result}${suffix}`,
    tone,
    actionLabel: "támadás",
  };
}

export function formatPowerAttack(event, context) {
  const data = event.data ?? {};
  const actor = actorOf(event, context);
  const target = targetOf(event, context);
  if (actor === null || target === null) {
    return null;
  }
  const kind = data.kind === "ranged" ? "ranged" : "melee";
  const prefix = kind === "ranged" ? "CÉ" : "TÉ";
  const value = data.value ?? 0;
  const roll = data.roll ?? 0;
  const total = roll + value;
  const result = data.result ?? (data.hit ? "hit" : "miss");
  const verdict = result === "overstrike" ? "túlütött" : result === "hit" ? "talált" : "nem talált";
  const notes = [];
  if (data.distance !== undefined && data.distance !== null) {
    notes.push(`távolság ${data.distance} láb`);
  }
  if (typeof data.target_behavior === "string" && data.target_behavior !== "still") {
    const name = data.target_behavior === "predictable" ? "kiszámítható" : "kiszámíthatatlan";
    const bonus = data.target_behavior === "predictable" ? 10 : 30;
    notes.push(`${name} cél: VÉ ${signed(bonus)}`);
  }
  if (data.cover === true) {
    notes.push("fedezék: VÉ +30");
  }
  if (Number.isInteger(data.light_ce) && data.light_ce !== 0) {
    notes.push(`félhomály: CÉ ${signed(data.light_ce)}`);
  }
  if (result === "overstrike" && Number.isInteger(data.overstrike_margin)) {
    notes.push(`Túlütés (Δ ≥ ${data.overstrike_margin})`);
  }
  const subject = data.faith === true ? `${actor} fohásza` : `${actor} varázslata`;
  const suffix = notes.length > 0 ? ` [${notes.join("; ")}]` : "";
  return {
    text:
      `${subject} támadja ${accusative(target)}: k100 = ${plain(roll)} + ${prefix} ${plain(value)} = ${plain(total)} ` +
      `${relation(total, data.against ?? 0)} VÉ ${plain(data.against)} → ${verdict}${suffix}`,
    tone: result === "overstrike" ? "crit" : result === "hit" ? "hit" : "miss",
    actionLabel: "támadás",
  };
}

function diceText(data) {
  const groups = Array.isArray(data.roll_groups)
    ? data.roll_groups
        .filter((group) => Array.isArray(group) && group.length > 0)
        .map((group) => group.map((value) => plain(value)).join("+"))
    : [];
  if (data.exploding === true && groups.length > 0) {
    return `${groups.join("; ")}; robbanó`;
  }
  const rolls = Array.isArray(data.rolls) ? data.rolls : [];
  return rolls.length === 0 ? null : rolls.map((value) => plain(value)).join("+");
}

function damageFormula(data) {
  const rolls = Array.isArray(data.rolls) ? data.rolls : [];
  const multiplier = Number.isInteger(data.multiplier) && data.multiplier > 1 ? data.multiplier : 1;
  const parts = [];
  if (rolls.length === 0) {
    const maximum = diceMax(data.dice);
    parts.push(maximum === null ? `${data.dice}` : `${data.dice} (maximális: ${maximum})`);
  } else {
    parts.push(`${data.dice} (${diceText(data)})`);
  }
  if (data?.orvtamadas && typeof data.orvtamadas === "object") {
    const sneak = data.orvtamadas;
    const sneakRolls = Array.isArray(sneak.rolls) ? sneak.rolls.map((value) => plain(value)).join("+") : "";
    const sneakBonus = Number.isFinite(sneak.bonus)
      ? sneak.bonus
      : Array.isArray(sneak.rolls)
        ? sneak.rolls.reduce((sum, value) => sum + Number(value), 0)
        : 0;
    const detail = sneakRolls === "" ? `${sneak.dice}` : `${sneak.dice}: ${sneakRolls}`;
    parts.push(`+ orvtámadás ${signed(sneakBonus)} (${detail})`);
  }
  parts.push(multiplier !== 1 ? `× ${multiplier} = ${plain(data.raw)}` : `= ${plain(data.raw)}`);
  return parts.join(" ");
}

function damageExtraNote(data) {
  const extra = Number(data.extra_ep ?? 0);
  if (!Number.isFinite(extra) || extra <= 0) {
    return "";
  }
  const destruction = Number(data.destruction_ep ?? 0);
  const zero = extra - destruction;
  const reasons = [];
  if (zero > 0) {
    reasons.push("00");
  }
  if (destruction > 0) {
    reasons.push("Pusztítás");
  }
  return reasons.length > 0 ? ` (+${plain(extra)} Ép: ${reasons.join(", ")})` : ` (+${plain(extra)} Ép)`;
}

export function formatDamage(event, context) {
  const data = event.data ?? {};
  const actor = actorOf(event, context);
  const target = targetOf(event, context);
  if (actor === null || target === null) {
    return null;
  }
  const formula = damageFormula(data);
  let reduction = "";
  if (data.sfe_ignored === true) {
    reduction = "(SFÉ nem számít)";
  } else if (Number(data.sfe) > 0) {
    reduction = `− SFÉ ${plain(data.sfe)}`;
    if (Number.isInteger(data.sfe_reduction) && data.sfe_reduction > 0) {
      reduction += ` (Harcművészet −${data.sfe_reduction})`;
    }
  }
  const final = Number.isFinite(data.final) ? data.final : 0;
  const epLoss = Number.isFinite(data.ep_loss) ? data.ep_loss : 0;
  const fpLoss = Number.isFinite(data.fp_loss) ? data.fp_loss : 0;
  const losses = [];
  if (epLoss > 0) {
    losses.push(`Ép −${plain(epLoss)}`);
  }
  if (fpLoss > 0) {
    losses.push(`Fp −${plain(fpLoss)}`);
  }
  const pools = `[Ép → ${plain(data.ep_after)}, Fp → ${plain(data.fp_after)}]`;
  const lossText =
    losses.length > 0
      ? `${losses.join(", ")}${damageExtraNote(data)} ${pools}`
      : `a páncél felfogja ${pools}`;
  let finalPart = "";
  if (reduction !== "") {
    finalPart = ` ${reduction} = ${plain(final)}`;
  } else if (Number.isFinite(data.raw) && final !== data.raw) {
    finalPart = ` = ${plain(final)}`;
  }
  return {
    text: `${actor} megsebzi ${accusative(target)}: ${formula}${finalPart} → ${lossText}`,
    tone: epLoss > 0 ? "crit" : fpLoss > 0 ? "hit" : "miss",
    actionLabel: null,
  };
}

export function formatMagicDamage(event, context, { hazard = false } = {}) {
  const data = event.data ?? {};
  const actor = actorOf(event, context);
  const target = targetOf(event, context);
  if (target === null) {
    return null;
  }
  const rolls = Array.isArray(data.rolls) ? data.rolls.map((value) => plain(value)) : [];
  const rolled = Number.isFinite(data.rolled) ? data.rolled : 0;
  const parts = [rolls.length > 0 ? `dobás [${rolls.join("+")}] = ${plain(rolled)}` : `dobás = ${plain(rolled)}`];
  if (Number.isInteger(data.absorbed) && data.absorbed > 0) {
    parts.push(`− elnyelés ${data.absorbed}`);
  }
  if (Number.isInteger(data.sfe) && data.sfe > 0) {
    parts.push(`− SFÉ ${data.sfe}`);
  }
  if (data.critical === true) {
    parts.push("× 2 (túlütés)");
  }
  const epLoss = Number.isFinite(data.ep_loss) ? data.ep_loss : 0;
  const fpLoss = Number.isFinite(data.fp_loss) ? data.fp_loss : 0;
  if (
    data.critical === true ||
    (Number.isInteger(data.absorbed) && data.absorbed > 0) ||
    (Number.isInteger(data.sfe) && data.sfe > 0) ||
    epLoss + fpLoss !== rolled
  ) {
    parts.push(`= ${plain(epLoss + fpLoss)}`);
  }
  const losses = [];
  if (epLoss > 0) {
    losses.push(`Ép −${plain(epLoss)}`);
  }
  if (fpLoss > 0) {
    losses.push(`Fp −${plain(fpLoss)}`);
  }
  if (Number.isInteger(data.action_loss) && data.action_loss > 0) {
    losses.push(`${plain(data.action_loss)} cselekedet elvész`);
  }
  if (Number.isInteger(data.healed) && data.healed > 0) {
    losses.push(`gyógyít +${data.healed} Fp`);
  }
  if (Number.isInteger(data.mana_gained) && data.mana_gained > 0) {
    losses.push(`Mp +${data.mana_gained}`);
  }
  const element = ELEMENT_NAMES[data.element] ?? "mágikus";
  let subject;
  if (hazard) {
    subject = `${target} ${element} sebzést szenved`;
  } else if (typeof data.source === "string" && data.source !== "") {
    subject = `${data.source} megsebzi ${accusative(target)}`;
  } else if (data.faith === true) {
    subject = `${actor ?? "Valaki"} szakrális varázslata megsebzi ${accusative(target)}`;
  } else {
    subject = `${actor ?? "Valaki"} varázslata megsebzi ${accusative(target)}`;
  }
  const tail = losses.length > 0 ? ` → ${losses.join(", ")}` : "";
  const poolParts = [];
  if (Number.isFinite(data.ep_after)) {
    poolParts.push(`Ép → ${plain(data.ep_after)}`);
  }
  if (Number.isFinite(data.fp_after)) {
    poolParts.push(`Fp → ${plain(data.fp_after)}`);
  }
  if (Number.isFinite(data.mana_after)) {
    poolParts.push(`Mp → ${plain(data.mana_after)}`);
  }
  const pools = poolParts.length > 0 ? ` [${poolParts.join(", ")}]` : "";
  return {
    text: `${subject}: ${parts.join(" ")}${tail}${pools}`,
    tone: epLoss > 0 ? "crit" : fpLoss > 0 ? "hit" : "magic",
    actionLabel: null,
  };
}

export function formatShieldBash(event, context) {
  const data = event.data ?? {};
  const actor = actorOf(event, context);
  const target = targetOf(event, context);
  if (actor === null || target === null) {
    return null;
  }
  const steps = Array.isArray(data.path) ? Math.max(0, data.path.length - 1) : 0;
  let outcome = data.success ? "sikerül" : "nem sikerül";
  if (data.success === true && data.wall_hit === true) {
    outcome = "sikerül, a falnak csapódik";
  } else if (data.success === true && steps > 0) {
    outcome = `sikerül, ${steps} mezőt repül`;
  }
  const lost =
    data.lost_action === "next_round"
      ? ", a következő körben 1 cselekvést veszít"
      : data.lost_action === "now"
        ? ", 1 cselekvést veszít"
        : "";
  return {
    text:
      `${actor} pajzslökése ${target} ellen: k10 = ${plain(data.attacker_roll)} + Erő ${plain(data.attacker_strength)} = ` +
      `${plain(data.attacker_total)} szemben k10 = ${plain(data.defender_roll)} + Erő ${plain(data.defender_strength)} = ` +
      `${plain(data.defender_total)} → ${outcome}${data.success ? lost : ""}`,
    tone: data.success ? "hit" : "miss",
    actionLabel: "pajzslökés",
  };
}

export function formatDisarm(event, context) {
  const data = event.data ?? {};
  const actor = actorOf(event, context);
  const target = targetOf(event, context);
  if (actor === null || target === null) {
    return null;
  }
  const total = (data.roll ?? 0) + (data.te ?? 0);
  return {
    text:
      `${actor} lefegyverzi ${accusative(target)}: k100 = ${plain(data.roll)} + TÉ ${plain(data.te)} = ${plain(total)} ` +
      `${relation(total, data.ve ?? 0)} VÉ ${plain(data.ve)} → ${data.success ? "sikerül" : "nem sikerül"}`,
    tone: data.success ? "hit" : "miss",
    actionLabel: "lefegyverzés",
  };
}

