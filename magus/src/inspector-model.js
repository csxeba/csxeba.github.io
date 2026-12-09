const SOURCES = {
  initiative: "könyv 170",
  attack: "könyv 171, 173",
  hit_location: "könyv 174",
  damage: "könyv 173–174, 177",
  armor_wear: "könyv 211–214",
  state_change: "könyv 173–174, 177",
  attribute_check: "könyv 11, 177",
};

const PART_NAMES = {
  head: "fej",
  torso: "törzs",
  weapon_arm: "fegyverforgató kar",
  off_arm: "másik kar",
  left_leg: "bal láb",
  right_leg: "jobb láb",
};

const STATE_NAMES = {
  unconscious: "eszméletét veszti",
  dead: "meghal",
  paralysed: "megbénult",
  severed: "levágva",
};

const STANCE_NAMES = {
  pinned: "helyhez kötve",
  prone: "fekve",
};

const ATTACK_RESULTS = {
  miss: "nem talál",
  hit: "talál",
  overstrike: "Túlütés",
};

function nameOf(names, id) {
  return names.get(id) ?? id;
}

function partName(part) {
  return PART_NAMES[part] ?? part;
}

function attackDice(data) {
  return `k100=${data.roll}`;
}

function attackCalc(data) {
  const relation = data.total >= data.ve ? "≥" : "<";
  let calc = `${data.roll} + TÉ ${data.te} = ${data.total} ${relation} VÉ ${data.ve}`;
  if (data.result === "overstrike") {
    calc += ` (+${data.total - data.ve} → Túlütés)`;
  }
  if (data.auto === "01") {
    calc += " (01: automatikus kudarc)";
  }
  if (data.auto === "00") {
    calc += " (00: automatikus találat)";
  }
  if (data.attacker_stance === "prone") {
    calc += " (támadó fekve: TÉ −20)";
  }
  if (STANCE_NAMES[data.defender_stance]) {
    calc += ` (védő ${STANCE_NAMES[data.defender_stance]}: VÉ −10)`;
  }
  return calc;
}

function attackBadges(data) {
  const badges = [];
  if (data.auto === "01" || data.auto === "00") {
    badges.push(data.auto);
  }
  if (data.result === "overstrike") {
    badges.push("Túlütés");
  }
  if (data.simultaneous) {
    badges.push("egyszerre");
  }
  if (data.attacker_stance === "prone") {
    badges.push("támadó fekve");
  }
  if (STANCE_NAMES[data.defender_stance]) {
    badges.push(`védő ${STANCE_NAMES[data.defender_stance]}`);
  }
  return badges;
}

function initiativeDice(data, names) {
  return Object.entries(data.rolls)
    .map(([id, roll]) => `${nameOf(names, id)} k10=${roll.roll}`)
    .join(" · ");
}

function initiativeCalc(data) {
  return Object.values(data.rolls)
    .map((roll) => {
      const calc = `${roll.roll} + KÉ ${roll.ke} = ${roll.total}`;
      return roll.stance === "pinned" ? `${calc} (helyhez kötve: KÉ −10)` : calc;
    })
    .join("; ");
}

function initiativeResult(data, names) {
  const first = data.groups[0] ?? [];
  if (first.length > 1) {
    return "egyszerre cselekednek";
  }
  return `${first.map((id) => nameOf(names, id)).join(", ")} kezd`;
}

function initiativeBadges(data) {
  const badges = [];
  const rolls = Object.values(data.rolls);
  if (rolls.some((roll) => roll.forced_last && roll.stance !== "prone")) {
    badges.push("utolsóként (Ép)");
  }
  if (rolls.some((roll) => roll.stance === "prone")) {
    badges.push("utolsóként (fekve)");
  }
  if (rolls.some((roll) => roll.stance === "pinned")) {
    badges.push("helyhez kötve");
  }
  if ((data.groups[0] ?? []).length > 1) {
    badges.push("egyszerre");
  }
  return badges;
}

function damageDice(data) {
  return `${data.dice}: ${data.rolls.join("+")}`;
}

function damageCalc(data) {
  let calc = data.sfe_ignored
    ? `${data.raw} (SFÉ nem számít)`
    : `${data.raw} − SFÉ ${data.sfe}`;
  calc += ` = ${data.final}`;
  if (data.pool === "ep") {
    calc += " Ép";
    if (data.extra_ep > 0) {
      calc += ` +${data.extra_ep} Ép`;
    }
    calc += ` → +${data.fp_loss} Fp`;
  } else if (data.pool === "fp") {
    calc += " Fp";
    if (data.extra_ep > 0) {
      calc += `, +${data.extra_ep} Ép (+${data.fp_loss - data.final} Fp) a 00 miatt`;
    }
  } else {
    calc += " (a páncél felfogja)";
  }
  return calc;
}

function damageResult(data) {
  if (data.pool === "ep") {
    return "Ép-sebzés";
  }
  if (data.pool === "fp") {
    return "Fp-sebzés";
  }
  return "felfogva";
}

function damageBadges(data) {
  return data.ep_loss > 0 ? ["Ép-veszteség"] : [];
}

function armorCalc(data) {
  return `STP −${data.stp_loss} → ${data.stp_after}, SFÉ ${data.sfe_after}`;
}

function armorResult(data) {
  return data.destroyed ? "megsemmisült" : "kopik";
}

function hitLocationResult(data) {
  return partName(data.part);
}

function stateCalc(data) {
  return data.part === null ? "" : partName(data.part);
}

function combatEndResult(data, names) {
  if (data.kind === "win") {
    return `${nameOf(names, data.winner)} győzött (${data.rounds}. kör)`;
  }
  if (data.kind === "draw") {
    return `döntetlen (${data.rounds}. kör)`;
  }
  return `nem dőlt el (${data.rounds}. kör)`;
}

function attributeCheckCalc(data) {
  const relation = data.success ? "≤" : ">";
  return `${data.roll} ${relation} ${data.limit} (${data.value} − 10)`;
}

function describe(event, names) {
  const data = event.data ?? {};
  switch (event.type) {
    case "round_start":
      return { dice: "", calc: "", result: "kör kezdete", badges: [] };
    case "initiative":
      return {
        dice: initiativeDice(data, names),
        calc: initiativeCalc(data),
        result: initiativeResult(data, names),
        badges: initiativeBadges(data),
      };
    case "attack":
      return {
        dice: attackDice(data),
        calc: attackCalc(data),
        result: ATTACK_RESULTS[data.result] ?? data.result,
        badges: attackBadges(data),
      };
    case "hit_location":
      return {
        dice: `k10=${data.roll}`,
        calc: `k10=${data.roll} → ${hitLocationResult(data)}`,
        result: hitLocationResult(data),
        badges: [],
      };
    case "damage":
      return {
        dice: damageDice(data),
        calc: damageCalc(data),
        result: damageResult(data),
        badges: damageBadges(data),
      };
    case "armor_wear":
      return { dice: "", calc: armorCalc(data), result: armorResult(data), badges: [] };
    case "state_change":
      return {
        dice: "",
        calc: stateCalc(data),
        result: STATE_NAMES[data.state] ?? data.state,
        badges: [],
      };
    case "attribute_check":
      return {
        dice: `k10=${data.roll}`,
        calc: attributeCheckCalc(data),
        result: data.success ? "sikerül" : "nem sikerül",
        badges: [],
      };
    case "combat_end":
      return { dice: "", calc: "", result: combatEndResult(data, names), badges: [] };
    default:
      return { dice: "", calc: "", result: "", badges: [] };
  }
}

export function buildRows(response) {
  const events = response.events ?? [];
  const fighters = response.fighters ?? [];
  const names = new Map(fighters.map((fighter) => [fighter.id, fighter.name]));
  const fpAfter = {};
  const epAfter = {};
  for (const fighter of fighters) {
    fpAfter[fighter.id] = fighter.max_fp;
    epAfter[fighter.id] = fighter.max_ep;
  }
  const rows = [];
  events.forEach((event, index) => {
    if (event.type === "damage" && event.target != null && event.data != null) {
      fpAfter[event.target] = event.data.fp_after;
      epAfter[event.target] = event.data.ep_after;
    }
    const description = describe(event, names);
    rows.push({
      index,
      round: event.round,
      segment: event.segment,
      type: event.type,
      actor: event.actor ?? null,
      target: event.target ?? null,
      dice: description.dice,
      calc: description.calc,
      result: description.result,
      fpAfter: { ...fpAfter },
      epAfter: { ...epAfter },
      badges: description.badges,
      source: SOURCES[event.type] ?? "",
      text: event.text ?? null,
      fpLoss: event.type === "damage" ? (event.data?.fp_loss ?? 0) : 0,
      epLoss: event.type === "damage" ? (event.data?.ep_loss ?? 0) : 0,
    });
  });
  return rows;
}

function emptySummary(row) {
  const summary = {};
  for (const id of Object.keys(row.fpAfter ?? {})) {
    summary[id] = { attacks: 0, hits: 0, overstrikes: 0, fpLost: 0, epLost: 0 };
  }
  return summary;
}

export function groupByRound(rows) {
  const groups = [];
  const byRound = new Map();
  for (const row of rows) {
    let group = byRound.get(row.round);
    if (group === undefined) {
      group = { round: row.round, initiative: null, rows: [], summary: emptySummary(row) };
      byRound.set(row.round, group);
      groups.push(group);
    }
    if (row.type === "initiative" && group.initiative === null) {
      group.initiative = row;
    } else {
      group.rows.push(row);
    }
    if (row.type === "attack" && group.summary[row.actor] !== undefined) {
      const stat = group.summary[row.actor];
      stat.attacks += 1;
      if (row.result === "talál") {
        stat.hits += 1;
      }
      if (row.result === "Túlütés") {
        stat.overstrikes += 1;
      }
    }
    if (row.type === "damage" && group.summary[row.target] !== undefined) {
      const stat = group.summary[row.target];
      stat.fpLost += row.fpLoss;
      stat.epLost += row.epLoss;
    }
  }
  return groups;
}

export function filterRows(rows, { actor, types, onlyHits } = {}) {
  const allowedTypes = types && types.length > 0 ? new Set(types) : null;
  return rows.filter((row) => {
    if (allowedTypes !== null && !allowedTypes.has(row.type)) {
      return false;
    }
    if (actor && row.actor !== actor && row.target !== actor) {
      return false;
    }
    if (onlyHits && row.type === "attack" && row.result === "nem talál") {
      return false;
    }
    return true;
  });
}
