import {
  ATTRIBUTE_NAMES,
  POOL_LABELS,
  RAGE_REASON_LABELS,
  RESIST_KIND_LABELS,
  SKILL_REASON_LABELS,
  actorOf,
  plain,
  signed,
  targetOf,
} from "./log-context.js";

function breakdownText(breakdown) {
  if (!Array.isArray(breakdown)) {
    return "";
  }
  const parts = [];
  for (const item of breakdown) {
    if (item === null || typeof item !== "object" || !Number.isFinite(item.value) || item.value === 0) {
      continue;
    }
    const label = item.label === null || item.label === undefined ? "" : String(item.label);
    parts.push(`${label} ${signed(item.value)}`.trim());
  }
  return parts.length > 0 ? ` + ${parts.join(" + ")}` : "";
}

export function formatInitiative(event, context) {
  const data = event.data ?? {};
  const entries = Object.entries(data.rolls ?? {})
    .map(([id, entry]) => ({ id, entry }))
    .filter(({ id }) => context.nameOf(id, null) !== null)
    .sort((left, right) => (right.entry.total ?? 0) - (left.entry.total ?? 0));
  if (entries.length === 0) {
    return null;
  }
  const pieces = entries.map(({ id, entry }) => {
    const notes = [];
    if (entry.stance === "pinned") {
      notes.push("helyhez kötve: KÉ −10");
    }
    if (entry.stance === "prone") {
      notes.push("fekve: utolsóként cselekszik");
    } else if (entry.forced_last === true) {
      notes.push("Ép-t vesztett: utolsóként cselekszik");
    }
    const suffix = notes.length > 0 ? ` (${notes.join("; ")})` : "";
    return `${context.nameOf(id, "Valaki")}: k10 = ${plain(entry.roll)} + KÉ ${plain(entry.ke)} = ${plain(entry.total)}${suffix}`;
  });
  const groups = (Array.isArray(data.groups) ? data.groups : [])
    .map((group) =>
      (Array.isArray(group) ? group : []).filter((id) => context.nameOf(id, null) !== null),
    )
    .filter((group) => group.length > 0);
  const first = groups[0] ?? [entries[0].id];
  const winner =
    first.length > 1
      ? "egyszerre cselekednek"
      : `${first.map((id) => context.nameOf(id, "Valaki")).join(", ")} kezd`;
  return {
    text: `Kezdeményezés: ${pieces.join("; ")} → ${winner}`,
    tone: "neutral",
    actionLabel: null,
  };
}

export function formatAttributeCheck(event, context) {
  const data = event.data ?? {};
  const actor = actorOf(event, context);
  if (actor === null) {
    return null;
  }
  const value = Number.isFinite(data.value) ? data.value : null;
  const limit = Number.isFinite(data.limit) ? data.limit : null;
  let formula = `k10 = ${plain(data.roll)} ${data.success ? "≤" : ">"} ${plain(limit)}`;
  if (value !== null && limit !== null) {
    const base = value - 10;
    const modifier = limit - base;
    formula += modifier === 0 ? ` (${value} − 10)` : ` (${value} − 10 ${signed(modifier)})`;
  }
  if (Number.isFinite(data.chance)) {
    formula += ` · esély ${data.chance}%`;
  }
  const reason = RAGE_REASON_LABELS[data.reason];
  const label =
    reason !== undefined
      ? `${reason}: `
      : data.reason === "force_open"
        ? "erőpróba: "
        : data.reason === "shock"
          ? "sokkpróba: "
          : data.reason === "harcteri_gyakorlat"
            ? "harctéri gyakorlat: "
            : "állóképesség-próba: ";
  const target = targetOf(event, context);
  const subject = target === null ? actor : `${actor} (${target})`;
  const result = data.success ? "sikerül" : "nem sikerül";
  const notes = [];
  if (data.retry === true) {
    notes.push("újradobás");
  }
  if (data.reason === "rage_sparing" && data.success === false) {
    notes.push("irányításvesztés");
  }
  const suffix = notes.length > 0 ? ` [${notes.join("; ")}]` : "";
  return { text: `${subject} ${label}${formula} → ${result}${suffix}`, tone: "neutral", actionLabel: null };
}

export function formatSkillCheck(event, context) {
  const data = event.data ?? {};
  const actor = actorOf(event, context);
  if (actor === null) {
    return null;
  }
  const name =
    typeof data.skill_name === "string" && data.skill_name !== "" ? data.skill_name : "képzettség";
  const target = targetOf(event, context);
  const targetText = target === null ? "" : ` (${target})`;
  let formula;
  if (data.automatic === true) {
    formula = `${name} ${plain(data.skill_percent)}% = 100% (automatikus)`;
  } else {
    formula = `${name} ${plain(data.skill_percent)}%${breakdownText(data.breakdown)} = ${plain(data.chance)}%`;
  }
  const rollText = Number.isInteger(data.roll) ? `k100 = ${plain(data.roll)}` : "k100 nélkül";
  const relation = Number.isInteger(data.roll)
    ? ` ${data.success ? "≤" : ">"} ${plain(data.chance)}%`
    : "";
  const result = data.success ? "sikerül" : "nem sikerül";
  const badges = [];
  const reason = SKILL_REASON_LABELS[data.reason];
  if (reason !== undefined) {
    badges.push(reason);
  }
  if (data.retry_allowed === true) {
    badges.push("újrapróba");
  }
  if (data.automatic === true) {
    badges.push("automatikus");
  }
  const note =
    typeof data.note === "string" && data.note !== "" ? ` · ${data.note}` : "";
  return {
    text:
      `${actor}${targetText} ${formula}: ${rollText}${relation} → ${result}` +
      `${badges.length > 0 ? ` [${badges.join("; ")}]` : ""}${note}`,
    tone: data.success ? "hit" : "miss",
    actionLabel: null,
  };
}

export function formatPerceptionCheck(event, context) {
  const data = event.data ?? {};
  const actor = actorOf(event, context);
  if (actor === null) {
    return null;
  }
  const hasRoll = Number.isInteger(data.roll);
  const limit = Number.isFinite(data.limit) ? data.limit : null;
  let formula = hasRoll ? `k10 = ${plain(data.roll)}` : "";
  if (hasRoll && limit !== null) {
    formula += ` ${data.success ? "≤" : ">"} ${plain(limit)}`;
  }
  if (hasRoll && Number.isFinite(data.chance)) {
    formula += ` · esély ${data.chance}%`;
  }
  let outcome = data.success ? "észlel" : "nem vesz észre senkit";
  if (data.success === true) {
    const target = targetOf(event, context);
    if (target !== null && data.visible === true) {
      outcome = data.hearing === true ? `meghallja és észreveszi: ${target}` : `észreveszi: ${target}`;
    } else if (data.hearing === true) {
      outcome = "hall valakit";
    } else {
      outcome = "észrevesz valakit a sötétben";
    }
  }
  const lead = formula === "" ? "" : `${formula} → `;
  return {
    text: `${actor} érzékelés-próba: ${lead}${data.success ? "sikerül" : "nem sikerül"} (${outcome})`,
    tone: "neutral",
    actionLabel: null,
  };
}

export function formatPowerUse(event, context) {
  const data = event.data ?? {};
  const actor = actorOf(event, context);
  if (actor === null) {
    return null;
  }
  const name = typeof data.name === "string" && data.name !== "" ? data.name : "képesség";
  if (data.hidden === true) {
    if (data.phase === "end") {
      return { text: `${actor} képességének hatása megszűnt.`, tone: "magic", actionLabel: null };
    }
    if (data.phase === "upkeep" && data.active === true) {
      return { text: `${actor}: ${name} fenntartása.`, tone: "magic", actionLabel: null };
    }
    return { text: `${actor}: ${name}.`, tone: "magic", actionLabel: null };
  }
  const pool = POOL_LABELS[data.pool] ?? "Ψp";
  const parts = [];
  if (Number.isInteger(data.cost) && data.cost > 0) {
    const points =
      Number.isInteger(data.points_before) && Number.isInteger(data.points_after)
        ? ` (${data.points_before} → ${data.points_after})`
        : "";
    parts.push(`${pool} −${data.cost}${points}`);
  } else if (
    Number.isInteger(data.points_before) &&
    Number.isInteger(data.points_after) &&
    data.points_before !== data.points_after
  ) {
    parts.push(`${pool} ${data.points_before} → ${data.points_after}`);
  }
  if (Number.isInteger(data.fp_cost) && data.fp_cost > 0) {
    const fpLoss = Number.isInteger(data.fp_loss) ? data.fp_loss : data.fp_cost;
    parts.push(`Fp −${fpLoss}`);
    if (Number.isInteger(data.ep_loss) && data.ep_loss > 0) {
      parts.push(`Ép −${data.ep_loss}`);
    }
  }
  if (Number.isInteger(data.fp_before) && Number.isInteger(data.fp_after)) {
    parts.push(`Fp ${data.fp_before} → ${data.fp_after}`);
  }
  if (Number.isInteger(data.ep_before) && Number.isInteger(data.ep_after)) {
    parts.push(`Ép ${data.ep_before} → ${data.ep_after}`);
  }
  if (Number.isInteger(data.mana_before) && Number.isInteger(data.mana_after)) {
    parts.push(`Mp ${data.mana_before} → ${data.mana_after}`);
  }
  if (Number.isInteger(data.intensity) && data.intensity > 1) {
    parts.push(`erősség ${data.intensity}`);
  }
  if (Number.isInteger(data.attribute_points) && data.attribute_points > 0) {
    const attribute =
      typeof data.attribute === "string" ? (ATTRIBUTE_NAMES[data.attribute] ?? "tulajdonság") : "";
    parts.push(attribute === "" ? `+${data.attribute_points}` : `${attribute} +${data.attribute_points}`);
  }
  if (Number.isInteger(data.te_bonus) && data.te_bonus > 0) {
    parts.push(`+${data.te_bonus} TÉ`);
  }
  if (Number.isInteger(data.rounds_left)) {
    parts.push(`${data.rounds_left} kör`);
  } else if (Number.isInteger(data.seconds_left)) {
    parts.push(`${data.seconds_left} mp`);
  }
  parts.push(name);
  const instant = data.phase === "cast" && data.active === false;
  let result = instant ? null : "aktív";
  if (data.reason === "expired") {
    result = "lejárt";
  } else if (data.reason === "broken") {
    result = "megszakadt";
  } else if (data.reason === "combat_end") {
    result = "harc vége";
  } else if (data.reason === "missed") {
    result = "célt tévesztett";
  } else if (data.reason === "resisted") {
    result = "ellenállt";
  } else if (data.phase === "upkeep" && data.active === true) {
    result = "fenntartás";
  } else if (data.phase === "end" || (data.active === false && !instant)) {
    result = "megszűnt";
  }
  const target =
    typeof data.target === "string" ? context.nameOf(data.target, null) : null;
  const targetText = target === null || target === actor ? "" : ` (${target})`;
  return {
    text: `${actor}${targetText}: ${parts.join(" · ")}${result === null ? "" : ` → ${result}`}`,
    tone: "magic",
    actionLabel: name,
  };
}

export function formatPowerResist(event, context) {
  const data = event.data ?? {};
  const actor = actorOf(event, context);
  const target = targetOf(event, context);
  if (actor === null || target === null) {
    return null;
  }
  const kind = data.kind;
  const success = data.success === true;
  if (kind === "willpower_check" || kind === "strength_check") {
    const attribute = kind === "willpower_check" ? "Akaraterő" : "Erő";
    const relation = success ? ">" : "≤";
    return {
      text:
        `${target} ${attribute}-próbája ${actor} hatása ellen: k10 = ${plain(data.roll)} ` +
        `${relation} ${plain(data.resistance)} → ${success ? "a próba nem sikerül, a hatás áthatol" : "a próba sikerül, ellenáll"}`,
      tone: success ? "hit" : "miss",
      actionLabel: null,
    };
  }
  const label = RESIST_KIND_LABELS[kind] ?? "mágikus";
  const relation = success ? "≤" : ">";
  const chanceText = Number.isFinite(data.chance)
    ? `${plain(data.chance)}%`
    : `ME ${plain(data.resistance)}`;
  return {
    text:
      `${target} ${label} mágiaellenállása: k100 = ${plain(data.roll)} ${relation} ${chanceText} ` +
      `(ME ${plain(data.resistance)}) → ${success ? "áthatol" : "ellenáll"}`,
    tone: success ? "hit" : "miss",
    actionLabel: null,
  };
}
