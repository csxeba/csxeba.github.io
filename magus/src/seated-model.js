const LEGS = new Set(["left_leg", "right_leg"]);
const SEATED_POSTURES = new Set(["sitting", "bound"]);

export function seatingFor(fighter) {
  const settled =
    fighter.alive !== false &&
    fighter.conscious !== false &&
    SEATED_POSTURES.has(fighter.posture) &&
    !(typeof fighter.moving === "string" && fighter.moving.length > 0) &&
    !(fighter.disabled ?? []).some((entry) => LEGS.has(entry.part));
  return { seat: settled, ropes: settled && fighter.posture === "bound" };
}
