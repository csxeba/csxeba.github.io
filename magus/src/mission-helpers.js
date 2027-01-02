import { eventDuration } from "./anim-model.js";

const HERO_SIDE = "hosok";

export function screenPositionOf(event) {
  if (
    event !== null &&
    typeof event === "object" &&
    Number.isFinite(event.clientX) &&
    Number.isFinite(event.clientY)
  ) {
    return { x: event.clientX, y: event.clientY };
  }
  return null;
}

export function hasClassToken(node, name) {
  if (node === null || node === undefined) {
    return false;
  }
  if (node.classList !== undefined && typeof node.classList.contains === "function") {
    return node.classList.contains(name);
  }
  return typeof node.className === "string" && node.className.split(/\s+/).includes(name);
}

export function insertBeforeMissionBack(panel, node) {
  const back = Array.from(panel.children ?? []).find((child) => hasClassToken(child, "mission-back"));
  if (back !== undefined && typeof panel.insertBefore === "function") {
    panel.insertBefore(node, back);
    return;
  }
  panel.append(node);
}

export function debriefExperienceText(experience) {
  return `Tapasztalat: ${experience?.tp ?? 0} TP (${experience?.level ?? 1}. szint)`;
}

export function editableTarget(node) {
  const tag =
    typeof node?.tagName === "string"
      ? node.tagName.toUpperCase()
      : typeof node?.tag === "string"
        ? node.tag.toUpperCase()
        : "";
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") {
    return true;
  }
  if (node?.isContentEditable === true) {
    return true;
  }
  const editable = node?.contentEditable ?? node?.contenteditable;
  if (editable === true || editable === "" || editable === "true") {
    return true;
  }
  if (typeof node?.getAttribute === "function") {
    const attr = node.getAttribute("contenteditable");
    return attr !== null && attr !== undefined && attr !== "false";
  }
  return false;
}

export function explorationEventDuration(event) {
  if (event?.type === "move") {
    return event?.data?.reason === "step_in" ? eventDuration(event) : 0;
  }
  return eventDuration(event);
}

export function targetCellSignature(state) {
  const parts = [];
  for (const fighter of state?.fighters ?? []) {
    if (fighter?.plan === null || fighter?.plan === undefined) {
      continue;
    }
    const position = fighter.position;
    if (!Array.isArray(position) || position.length !== 2) {
      continue;
    }
    parts.push(`${fighter.id}:${Math.round(position[0])},${Math.round(position[1])}`);
  }
  return parts.join("|");
}

export function sceneSignature(scene) {
  return JSON.stringify([scene?.rows ?? [], scene?.doors ?? []]);
}

export function heroAtCell(state, cell) {
  return (
    (state?.fighters ?? []).find((fighter) => {
      if (fighter?.side !== HERO_SIDE) {
        return false;
      }
      const hasOutReason = typeof fighter.out_reason === "string" && fighter.out_reason !== "";
      const active = fighter.alive !== false && fighter.conscious !== false;
      return (
        (hasOutReason || active) &&
        Array.isArray(fighter.position) &&
        Math.round(fighter.position[0]) === cell[0] &&
        Math.round(fighter.position[1]) === cell[1]
      );
    }) ?? null
  );
}

export function fighterSignature(fighters) {
  return fighters
    .map((fighter) => fighter.id)
    .sort()
    .join("|");
}
