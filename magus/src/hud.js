import { sideOrder } from "./sides.js";

const PART_LABELS = {
  head: "fej",
  torso: "törzs",
  weapon_arm: "fegyverforgató kar",
  off_arm: "másik kar",
  left_leg: "bal láb",
  right_leg: "jobb láb",
};

const SEGMENTS = 10;
const MAX_SIDES = 3;

export function segmentMarks(upcoming, fighters) {
  const marks = [];
  for (let segment = 1; segment <= SEGMENTS; segment += 1) {
    const attackers = fighters.filter((fighter) =>
      upcoming.some((attack) => attack.segment === segment && attack.actor === fighter.id),
    );
    const sides = sideOrder(attackers);
    const label =
      attackers.length === 0
        ? `${segment}. szegmens`
        : `${segment}. szegmens – támad: ${attackers.map((fighter) => fighter.name).join(", ")}`;
    marks.push({ segment, sides, label });
  }
  return marks;
}

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) {
    node.className = className;
  }
  if (text !== undefined) {
    node.textContent = text;
  }
  return node;
}

function createBar(label, modifier, max) {
  const row = element("div", "hud-stat");
  const head = element("div", "hud-stat-head");
  head.append(element("span", "hud-stat-label", label));
  const value = element("span", "hud-stat-value", `${max} / ${max}`);
  head.append(value);
  const track = element("div", `hud-bar ${modifier}`);
  track.setAttribute("role", "progressbar");
  track.setAttribute("aria-label", label);
  track.setAttribute("aria-valuemin", "0");
  track.setAttribute("aria-valuemax", String(max));
  track.setAttribute("aria-valuenow", String(max));
  const fill = element("div", "hud-bar-fill");
  track.append(fill);
  row.append(head, track);
  return { row, value, track, fill };
}

function updateBar(refs, value, max) {
  const ratio = max === 0 ? 0 : Math.max(0, Math.min(1, value / max));
  refs.fill.style.width = `${ratio * 100}%`;
  refs.track.setAttribute("aria-valuemax", String(max));
  refs.track.setAttribute("aria-valuenow", String(Math.max(0, value)));
  refs.value.textContent = `${value} / ${max}`;
}

function groupBySide(fighters) {
  const sides = sideOrder(fighters);
  const grouped = [];
  for (const side of sides) {
    grouped.push(...fighters.filter((fighter) => fighter.side === side));
  }
  return grouped;
}

export function createHud(elements, response) {
  const cards = new Map();
  const sides = sideOrder(response.fighters);
  elements.fighters.replaceChildren();

  groupBySide(response.fighters).forEach((fighter) => {
    const sideIndex = sides.indexOf(fighter.side);
    const card = element("article", `hud-fighter hud-side-${sideIndex}`);
    const head = element("div", "hud-fighter-head");
    head.append(element("h3", "hud-fighter-name", fighter.name));
    const chip = element("span", "hud-chip", "Harcban");
    head.append(chip);
    const fp = createBar("Fp", "hud-bar-fp", fighter.max_fp);
    const ep = createBar("Ép", "hud-bar-ep", fighter.max_ep);
    const disabled = element("p", "hud-disabled", "");
    card.append(head, fp.row, ep.row, disabled);
    elements.fighters.append(card);
    cards.set(fighter.id, { card, chip, fp, ep, disabled });
  });

  elements.segments.replaceChildren();
  for (let segment = 1; segment <= SEGMENTS; segment += 1) {
    elements.segments.append(element("li", "segment-cell", String(segment)));
  }
  const segmentCells = [...elements.segments.children];

  let lastIndex = -2;

  function renderLog(lines) {
    elements.log.replaceChildren();
    for (const line of lines) {
      elements.log.append(element("li", "log-line", line === "" ? "—" : line));
    }
    elements.log.scrollTop = elements.log.scrollHeight;
  }

  function update(state) {
    for (const [id, refs] of cards) {
      const fighter = state.fighters[id];
      if (fighter === undefined) {
        continue;
      }
      updateBar(refs.fp, fighter.fp, fighter.maxFp);
      updateBar(refs.ep, fighter.ep, fighter.maxEp);
      refs.card.classList.toggle("is-down", !fighter.alive || !fighter.conscious);
      if (!fighter.alive) {
        refs.chip.textContent = "Halott";
        refs.chip.className = "hud-chip hud-chip-dead";
      } else if (!fighter.conscious) {
        refs.chip.textContent = "Cselekvésképtelen";
        refs.chip.className = "hud-chip hud-chip-down";
      } else {
        refs.chip.textContent = "Harcban";
        refs.chip.className = "hud-chip hud-chip-active";
      }
      const parts = fighter.disabled.map((part) => PART_LABELS[part] ?? part);
      const paralysed = fighter.paralysed.map((part) => PART_LABELS[part] ?? part);
      const notes = [];
      if (parts.length > 0) {
        notes.push(`Levágva: ${parts.join(", ")}`);
      }
      if (paralysed.length > 0) {
        notes.push(`Bénult: ${paralysed.join(", ")}`);
      }
      refs.disabled.textContent = notes.join(" · ");
    }

    elements.round.textContent = `${state.round}. kör`;
    const marks = segmentMarks(state.upcoming, response.fighters);
    segmentCells.forEach((cell, index) => {
      const current = state.segment === index + 1;
      const mark = marks[index];
      cell.classList.toggle("is-current", current);
      for (let sideIndex = 0; sideIndex < MAX_SIDES; sideIndex += 1) {
        cell.classList.toggle(
          `attack-side-${sideIndex}`,
          mark.sides.some((side) => sides.indexOf(side) === sideIndex),
        );
      }
      cell.title = mark.label;
      cell.setAttribute("aria-label", mark.label);
      if (current) {
        cell.setAttribute("aria-current", "step");
      } else {
        cell.removeAttribute("aria-current");
      }
    });

    if (state.index !== lastIndex) {
      renderLog(state.log);
      lastIndex = state.index;
    }
  }

  return { update };
}
