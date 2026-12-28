const TENS_LABELS = ["00", "10", "20", "30", "40", "50", "60", "70", "80", "90"];
const ONES_LABELS = ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9"];
const D6_LABELS = ["1", "2", "3", "4", "5", "6"];
const D10_LABELS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "10"];

const ROLL_NORMAL = 900;
const SETTLE_NORMAL = 460;
const STEP_NORMAL = 750;
const DEFENSE_NORMAL = 750;
const VERDICT_NORMAL = 700;
const FINAL_NORMAL = 700;
const FLARE_NORMAL = 320;
const BONUS_ROLL_NORMAL = 480;
const BONUS_SETTLE_NORMAL = 200;
const INITIATIVE_HOLD_NORMAL = 700;

const ROLL_REDUCED = 160;
const SETTLE_REDUCED = 40;
const STEP_REDUCED = 90;
const DEFENSE_REDUCED = 120;
const VERDICT_REDUCED = 240;
const FINAL_REDUCED = 260;
const FLARE_REDUCED = 40;
const BONUS_ROLL_REDUCED = 90;
const BONUS_SETTLE_REDUCED = 40;
const INITIATIVE_HOLD_REDUCED = 260;

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className !== undefined) {
    node.className = className;
  }
  if (text !== undefined) {
    node.textContent = text;
  }
  return node;
}

function formatSigned(value) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) {
    return "+0";
  }
  return numeric >= 0 ? `+${numeric}` : `−${Math.abs(numeric)}`;
}

function bump(node) {
  if (node === null || node === undefined) {
    return;
  }
  node.classList.remove("is-bump");
  void node.offsetWidth;
  node.classList.add("is-bump");
}

function namesLine(descriptor) {
  const attacker = typeof descriptor.attackerName === "string" ? descriptor.attackerName : "";
  const target = typeof descriptor.targetName === "string" ? descriptor.targetName : "";
  if (attacker === "" && target === "") {
    return null;
  }
  const icon =
    typeof descriptor.attackerIcon === "string" && descriptor.attackerIcon !== ""
      ? descriptor.attackerIcon
      : "⚔";
  return element("div", "dice-names", `${attacker} ${icon} ${target}`);
}

function makePause(waitMs, isAlive) {
  return async (ms) => {
    if (!isAlive()) {
      return false;
    }
    const ok = await waitMs(ms);
    return ok && isAlive();
  };
}

function mountDamageDice(dice, row, descriptor, seedBase) {
  const entries = Array.isArray(descriptor.dice) ? descriptor.dice : [];
  const slots = [];
  entries.forEach((entry, index) => {
    const sides = Number(entry?.sides) === 6 ? 6 : 10;
    const labels = sides === 6 ? D6_LABELS : D10_LABELS;
    const shape = sides === 6 ? "d6" : "d10";
    const group = element("div", "dice-die-group");
    const slot = element("div", "dice-slot");
    const target = dice.create({ labels, shape });
    if (typeof entry?.tag === "string" && entry.tag !== "") {
      slot.append(target.canvas, element("span", "dice-die-label", entry.tag));
    } else {
      slot.append(target.canvas);
    }
    group.append(slot);
    row.append(group);
    const value = entry?.label ?? entry?.value ?? labels[0];
    dice.roll(target, value, seedBase + index * 31);
    slots.push({
      entry,
      labels,
      shape,
      group,
      slot,
      target,
      canvas: target.canvas,
    });
  });
  return slots;
}

async function runAttack({ card, descriptor, dice, waitMs, isAlive, reduced }) {
  const pause = makePause(waitMs, isAlive);
  const title = element("div", "dice-title", typeof descriptor.title === "string" ? descriptor.title : "");
  const names = namesLine(descriptor);
  const row = element("div", "dice-row");
  card.replaceChildren(title);
  if (names !== null) {
    card.append(names);
  }
  card.append(row);
  const split = descriptor.dice;
  let dieCount = 0;
  if (
    split !== null &&
    split !== undefined &&
    typeof split === "object" &&
    split.tens !== null &&
    split.tens !== undefined &&
    split.ones !== null &&
    split.ones !== undefined
  ) {
    const tensSlot = element("div", "dice-slot");
    const tensDie = dice.create({ labels: TENS_LABELS, shape: "d10" });
    tensSlot.append(tensDie.canvas, element("span", "dice-die-label", "TÍZES"));
    const onesSlot = element("div", "dice-slot");
    const onesDie = dice.create({ labels: ONES_LABELS, shape: "d10" });
    onesSlot.append(onesDie.canvas, element("span", "dice-die-label", "EGYES"));
    row.append(tensSlot, onesSlot);
    row.hidden = false;
    const seedBase = Number.isFinite(split.total) ? split.total : 1;
    dice.roll(tensDie, split.tens, seedBase * 31 + 1);
    dice.roll(onesDie, split.ones, seedBase * 31 + 17);
    dieCount = 2;
  } else {
    row.hidden = true;
  }

  const statLabel = typeof descriptor.statLabel === "string" ? descriptor.statLabel : null;
  const start = Number.isFinite(descriptor.start) ? descriptor.start : null;
  const steps = Array.isArray(descriptor.steps)
    ? descriptor.steps.filter((step) => step !== null && typeof step === "object")
    : [];
  const hasScore = statLabel !== null && (start !== null || steps.length > 0);
  let scoreRow = null;
  let totalNode = null;
  let vsNode = null;
  let compareNode = null;
  let defenseNode = null;
  let flurryNode = null;
  if (hasScore) {
    scoreRow = element("div", "dice-score-row");
    totalNode = element("span", "dice-score-total", `${statLabel}: ${start ?? 0}`);
    totalNode.hidden = true;
    compareNode = element(
      "span",
      "dice-score-compare",
      typeof descriptor.comparison === "string" ? descriptor.comparison : ">",
    );
    defenseNode = element("span", "dice-score-defense", "VÉ: 0");
    flurryNode = element("span", "dice-defense-flurry", "");
    vsNode = element("span", "dice-score-vs");
    vsNode.append(compareNode, defenseNode, flurryNode);
    vsNode.hidden = true;
    scoreRow.append(totalNode, vsNode);
    card.append(scoreRow);
  }
  const modifierLine = element("div", "dice-modifier-line");
  card.append(modifierLine);

  if (dieCount > 0) {
    dice.startLoop();
    if (!(await pause(reduced ? ROLL_REDUCED : ROLL_NORMAL))) {
      return false;
    }
    dice.landAll();
    if (!(await pause(reduced ? SETTLE_REDUCED : SETTLE_NORMAL))) {
      return false;
    }
  }

  let currentTotal = start ?? 0;
  if (hasScore) {
    totalNode.textContent = `${statLabel}: ${currentTotal}`;
    totalNode.hidden = false;
  }
  const stepMs = reduced ? STEP_REDUCED : STEP_NORMAL;
  for (const step of steps) {
    const value = Number.isFinite(step.value) ? step.value : 0;
    const label = step.label === null || step.label === undefined ? "" : String(step.label);
    const chip = element(
      "span",
      `dice-chip${value < 0 ? " is-negative" : ""}${reduced ? "" : " is-flying"}`,
      `${label} ${formatSigned(value)}`.trim(),
    );
    modifierLine.replaceChildren(chip);
    if (!(await pause(stepMs))) {
      return false;
    }
    currentTotal = Number.isFinite(step.total) ? step.total : currentTotal + value;
    if (hasScore) {
      totalNode.textContent = `${statLabel}: ${currentTotal}`;
      bump(totalNode);
    }
  }

  if (hasScore) {
    const defenseSteps = Array.isArray(descriptor.defenseSteps)
      ? descriptor.defenseSteps.filter((part) => part !== null && typeof part === "object")
      : [];
    const finalVe = Number.isFinite(descriptor.ve)
      ? descriptor.ve
      : defenseSteps.reduce(
          (sum, part) => sum + (Number.isFinite(part.value) ? part.value : 0),
          0,
        );
    scoreRow.classList.add("is-versus");
    vsNode.hidden = false;
    defenseNode.textContent = "VÉ: 0";
    modifierLine.replaceChildren();
    const defenseMs = reduced ? DEFENSE_REDUCED : DEFENSE_NORMAL;
    let defenseTotal = 0;
    for (const part of defenseSteps) {
      const label = part.label === null || part.label === undefined ? "" : String(part.label);
      const value = Number.isFinite(part.value) ? part.value : 0;
      flurryNode.textContent = `${label} ${formatSigned(value)}`.trim();
      if (!(await pause(defenseMs))) {
        return false;
      }
      defenseTotal += value;
      defenseNode.textContent = `VÉ: ${defenseTotal}`;
      bump(defenseNode);
    }
    defenseNode.textContent = `VÉ: ${finalVe}`;
    flurryNode.textContent = "";
  }

  const verdictText = typeof descriptor.verdict === "string" ? descriptor.verdict : "";
  if (verdictText !== "") {
    const tone = typeof descriptor.tone === "string" && descriptor.tone !== "" ? descriptor.tone : "hit";
    const overstrike = verdictText.includes("Túlütés");
    const verdict = element(
      "span",
      `dice-verdict is-${tone}${overstrike ? " is-overstrike" : ""}`,
      verdictText,
    );
    modifierLine.replaceChildren(verdict);
    if (!(await pause(reduced ? VERDICT_REDUCED : VERDICT_NORMAL))) {
      return false;
    }
  }
  return true;
}

async function runDamage({ card, descriptor, dice, waitMs, isAlive, reduced }) {
  const pause = makePause(waitMs, isAlive);
  const title = element("div", "dice-title", typeof descriptor.title === "string" ? descriptor.title : "");
  const names = namesLine(descriptor);
  const row = element("div", "dice-row");
  card.replaceChildren(title);
  if (names !== null) {
    card.append(names);
  }
  card.append(row);
  const overstrike = descriptor.title === "Túlütés";
  const seedBase = Number.isFinite(descriptor.start?.fp)
    ? Math.abs(descriptor.start.fp) + 1
    : 1;
  const groups = mountDamageDice(dice, row, descriptor, seedBase);
  if (groups.length === 4) {
    row.classList.add("is-dense");
  } else if (groups.length > 4) {
    row.classList.add("is-packed");
  }

  let locationTarget = null;
  const location =
    descriptor.location !== null &&
    descriptor.location !== undefined &&
    typeof descriptor.location === "object"
      ? descriptor.location
      : null;
  if (location !== null) {
    const locationRow = element("div", "dice-location");
    const partName = typeof location.partName === "string" ? location.partName : "";
    locationRow.append(element("span", "dice-location-part", partName));
    locationTarget = dice.create({
      labels: D10_LABELS,
      shape: "d10",
      options: { size: 54 },
      className: "dice-canvas is-small",
    });
    locationRow.append(locationTarget.canvas);
    card.append(locationRow);
    const locationRoll = Number.isFinite(location.roll) ? location.roll : 1;
    dice.roll(locationTarget, locationRoll, seedBase + 211);
  }

  const numberRow = element("div", "dice-damage-row");
  if (overstrike) {
    numberRow.classList.add("is-overstrike");
  }
  numberRow.hidden = true;
  card.append(numberRow);
  const modifierLine = element("div", "dice-modifier-line");
  card.append(modifierLine);

  let epNode = null;
  let fpNode = null;
  let currentEp = 0;
  let currentFp = 0;

  function updateNumbers(ep, fp, withBump) {
    const epValue = Number.isFinite(ep) ? ep : 0;
    const fpValue = Number.isFinite(fp) ? fp : 0;
    const showEp = overstrike || epValue > 0;
    const showFp = overstrike || fpValue > 0 || !showEp;
    if (showEp) {
      if (epNode === null) {
        epNode = element("span", "dice-damage-number is-ep", "");
      }
      epNode.textContent = `Ép −${epValue}`;
    }
    if (showFp) {
      if (fpNode === null) {
        fpNode = element("span", "dice-damage-number is-fp", "");
      }
      fpNode.textContent = `Fp −${fpValue}`;
    }
    const visible = [];
    if (showEp) {
      visible.push(epNode);
    }
    if (showFp) {
      visible.push(fpNode);
    }
    numberRow.replaceChildren(...visible);
    if (withBump) {
      for (const node of visible) {
        bump(node);
      }
    }
  }

  if (groups.length > 0 || locationTarget !== null) {
    dice.startLoop();
    if (!(await pause(reduced ? ROLL_REDUCED : ROLL_NORMAL))) {
      return false;
    }
    dice.landAll();
    if (!(await pause(reduced ? SETTLE_REDUCED : SETTLE_NORMAL))) {
      return false;
    }
  }

  let seedCounter = seedBase + 300;
  for (const group of groups) {
    if (group.entry?.ignites !== true) {
      continue;
    }
    const chain = Array.isArray(group.entry.chain)
      ? group.entry.chain.filter((link) => link !== null && typeof link === "object")
      : [];
    if (chain.length === 0) {
      continue;
    }
    if (!reduced) {
      group.canvas.classList.add("is-flaring");
    }
    if (!(await pause(reduced ? FLARE_REDUCED : FLARE_NORMAL))) {
      return false;
    }
    const bonusTarget = dice.create({
      labels: group.labels,
      shape: group.shape,
      options: {
        hue: 30,
        saturation: 86,
        glow: "rgba(255, 170, 64, 0.95)",
      },
      className: "dice-canvas is-bonus",
    });
    const bonusSlot = element("div", "dice-slot is-bonus-slot");
    bonusSlot.append(bonusTarget.canvas);
    group.group.append(bonusSlot);
    for (const link of chain) {
      seedCounter += 37;
      dice.roll(bonusTarget, link?.value ?? group.labels[0], seedCounter);
      dice.startLoop();
      if (!(await pause(reduced ? BONUS_ROLL_REDUCED : BONUS_ROLL_NORMAL))) {
        return false;
      }
      bonusTarget.die.land();
      dice.startLoop();
      if (!(await pause(reduced ? BONUS_SETTLE_REDUCED : BONUS_SETTLE_NORMAL))) {
        return false;
      }
      if (link?.ignites === true) {
        if (!reduced) {
          bonusTarget.canvas.classList.remove("is-flaring");
          void bonusTarget.canvas.offsetWidth;
          bonusTarget.canvas.classList.add("is-flaring");
        }
        if (!(await pause(reduced ? FLARE_REDUCED : FLARE_NORMAL))) {
          return false;
        }
      }
    }
  }

  const startData =
    descriptor.start !== null && descriptor.start !== undefined && typeof descriptor.start === "object"
      ? descriptor.start
      : {};
  currentEp = Number.isFinite(startData.ep) ? startData.ep : 0;
  currentFp = Number.isFinite(startData.fp) ? startData.fp : 0;
  numberRow.hidden = false;
  updateNumbers(currentEp, currentFp, false);

  const steps = Array.isArray(descriptor.steps)
    ? descriptor.steps.filter((step) => step !== null && typeof step === "object")
    : [];
  const stepMs = reduced ? STEP_REDUCED : STEP_NORMAL;
  for (const step of steps) {
    const label = step.label === null || step.label === undefined ? "" : String(step.label);
    const tone = typeof step.tone === "string" && step.tone !== "" ? step.tone : "bonus";
    const chip = element(
      "span",
      `dice-chip is-${tone}${reduced ? "" : " is-flying"}`,
      label,
    );
    modifierLine.replaceChildren(chip);
    if (!(await pause(stepMs))) {
      return false;
    }
    currentEp = Number.isFinite(step.ep) ? step.ep : currentEp;
    currentFp = Number.isFinite(step.fp) ? step.fp : currentFp;
    updateNumbers(currentEp, currentFp, true);
  }
  const finalData =
    descriptor.final !== null && descriptor.final !== undefined && typeof descriptor.final === "object"
      ? descriptor.final
      : {};
  const finalEp = Number.isFinite(finalData.ep) ? finalData.ep : currentEp;
  const finalFp = Number.isFinite(finalData.fp) ? finalData.fp : currentFp;
  if (finalEp !== currentEp || finalFp !== currentFp) {
    currentEp = finalEp;
    currentFp = finalFp;
    updateNumbers(currentEp, currentFp, true);
  }
  if (!(await pause(reduced ? FINAL_REDUCED : FINAL_NORMAL))) {
    return false;
  }
  return true;
}

async function runFeint({ card, descriptor, dice, waitMs, isAlive, reduced }) {
  const pause = makePause(waitMs, isAlive);
  const title = element("div", "dice-title", typeof descriptor.title === "string" ? descriptor.title : "");
  const names = namesLine(descriptor);
  const row = element("div", "dice-row");
  card.replaceChildren(title);
  if (names !== null) {
    card.append(names);
  }
  card.append(row);
  const groups = mountDamageDice(dice, row, descriptor, 1);
  if (groups.length > 0) {
    dice.startLoop();
    if (!(await pause(reduced ? ROLL_REDUCED : ROLL_NORMAL))) {
      return false;
    }
    dice.landAll();
    if (!(await pause(reduced ? SETTLE_REDUCED : SETTLE_NORMAL))) {
      return false;
    }
  }
  const modifierLine = element("div", "dice-modifier-line");
  const bonus = element(
    "span",
    "dice-feint-bonus",
    typeof descriptor.final === "string" ? descriptor.final : "",
  );
  modifierLine.append(bonus);
  card.append(modifierLine);
  if (!(await pause(reduced ? VERDICT_REDUCED : VERDICT_NORMAL))) {
    return false;
  }
  return true;
}

async function runInitiative({
  card,
  descriptor,
  dice,
  waitMs,
  isAlive,
  reduced,
  portraitIcon,
  hidden,
}) {
  const pause = makePause(waitMs, isAlive);
  const title = element("div", "dice-title", typeof descriptor.title === "string" ? descriptor.title : "");
  const row = element("div", "dice-initiative-row");
  card.replaceChildren(title, row);
  const hiddenSet =
    hidden instanceof Set ? hidden : Array.isArray(hidden) ? new Set(hidden) : null;
  const entries = (Array.isArray(descriptor.entries) ? descriptor.entries : []).filter(
    (entry) =>
      entry !== null &&
      typeof entry === "object" &&
      (hiddenSet === null || !hiddenSet.has(entry.id)),
  );
  const nodes = [];
  entries.forEach((entry, index) => {
    const item = element("div", "dice-initiative-entry");
    const portraitWrap = element("div", "dice-initiative-portrait-wrap");
    let iconUrl = null;
    if (typeof portraitIcon === "function") {
      try {
        iconUrl = portraitIcon(entry);
      } catch {
        iconUrl = null;
      }
    }
    const nameText =
      typeof entry.name === "string" ? entry.name : String(entry.id ?? "");
    if (typeof iconUrl === "string" && iconUrl !== "") {
      const portrait = element("img", "dice-initiative-portrait");
      portrait.src = iconUrl;
      portrait.alt = nameText;
      portraitWrap.append(portrait);
    } else {
      const initial = nameText.slice(0, 1).toUpperCase();
      portraitWrap.append(element("span", "dice-initiative-fallback", initial));
    }
    const nameNode = element("span", "dice-initiative-name", nameText);
    const target = dice.create({
      labels: D10_LABELS,
      shape: "d10",
      options: { size: 48 },
      className: "dice-canvas dice-initiative-die",
    });
    item.append(portraitWrap, nameNode, target.canvas);
    row.append(item);
    const rollValue = Number.isFinite(entry.roll) ? entry.roll : 1;
    dice.roll(target, rollValue, rollValue * 31 + index * 17);
    nodes.push({ entry, portraitWrap, target });
  });

  if (nodes.length > 0) {
    dice.startLoop();
    if (!(await pause(reduced ? ROLL_REDUCED : ROLL_NORMAL))) {
      return false;
    }
    dice.landAll();
    if (!(await pause(reduced ? SETTLE_REDUCED : SETTLE_NORMAL))) {
      return false;
    }
  }
  for (const node of nodes) {
    if (Number.isFinite(node.entry.total)) {
      node.portraitWrap.append(
        element("span", "dice-initiative-ke", `KÉ: ${node.entry.total}`),
      );
    }
  }
  if (!(await pause(reduced ? INITIATIVE_HOLD_REDUCED : INITIATIVE_HOLD_NORMAL))) {
    return false;
  }
  return true;
}

export function isAttackViewKind(kind) {
  return (
    kind === "attack" ||
    kind === "damage" ||
    kind === "feint_bonus" ||
    kind === "initiative"
  );
}

export async function runAttackCinematicView(context) {
  if (context.descriptor.kind === "attack") {
    return runAttack(context);
  }
  if (context.descriptor.kind === "damage") {
    return runDamage(context);
  }
  if (context.descriptor.kind === "feint_bonus") {
    return runFeint(context);
  }
  if (context.descriptor.kind === "initiative") {
    return runInitiative(context);
  }
  return true;
}
