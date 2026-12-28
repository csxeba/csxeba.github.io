export const CHARGE_PENDING_BADGE = "Rohamra készül";

const BREAK_PHRASES = {
  down: "harcképtelenség miatt",
  hurt: "megsebesült",
  psi: "egy diszciplína megakasztotta",
  target_close: "a célpont túl közel lépett",
  target_away: "a célpont elérhetetlen",
  target_down: "a célpont harcképtelen",
};

export function applyCharge(fighters, event) {
  if (event.type === "round_start" || event.type === "combat_end") {
    for (const fighter of Object.values(fighters)) {
      fighter.pendingCharge = false;
    }
    return;
  }
  const actor = fighters[event.actor];
  if (actor === undefined) {
    return;
  }
  if (event.type === "charge_start") {
    actor.pendingCharge = true;
  } else if (
    event.type === "charge_broken" ||
    (event.type === "move" && event.data?.charge === true)
  ) {
    actor.pendingCharge = false;
  }
}

export function chargeLogText(event, nameOf) {
  const untargeted = event.type === "charge_start" && (event.target ?? null) === null;
  if (typeof event.text === "string" && event.text !== "" && !untargeted) {
    return event.text;
  }
  const actor = nameOf(event.actor);
  if (event.type === "charge_broken") {
    return `${actor} rohama megszakad: ${BREAK_PHRASES[event.data?.reason] ?? ""}.`;
  }
  return untargeted
    ? `${actor} rohamra készül.`
    : `${actor} rohamra készül ${nameOf(event.target)} ellen.`;
}
