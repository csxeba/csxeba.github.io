import {
  attackCinematic,
  damageCinematic,
  feintDamage,
  initiativeCinematic,
} from "./attack-cinematic-model.js";
import { cinematicFor, powerCinematic, powerResistCinematic } from "./dice-cinematic-model.js";

export function descriptorForBeat(beat, live, hidden = new Set()) {
  if (beat.kind === "attack") {
    return attackCinematic({ attack: beat.attack ?? null, fighters: live });
  }
  if (beat.kind === "damage") {
    return damageCinematic({
      attack: beat.attack ?? null,
      location: beat.location ?? null,
      damage: beat.damage ?? null,
      fighters: live,
    });
  }
  if (beat.kind === "feint_bonus") {
    return feintDamage({
      attack: beat.attack ?? null,
      feint: beat.feint ?? null,
      fighters: live,
    });
  }
  if (beat.kind === "initiative") {
    return initiativeCinematic({
      initiative: beat.initiative ?? null,
      fighters: live,
      hidden,
    });
  }
  if (beat.kind === "power") {
    return powerCinematic(beat.power ?? null, live);
  }
  if (beat.kind === "power_resist") {
    return powerResistCinematic(beat.resist ?? null, live);
  }
  return cinematicFor(beat.kind, {
    fighters: live,
    wear: beat.wear ?? null,
    check: beat.check ?? null,
    changes: beat.changes ?? null,
    status: beat.status ?? null,
  });
}
