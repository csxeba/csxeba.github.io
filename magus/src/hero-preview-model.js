function phase(phaseName, clip, duration, loop, weaponVisible, drawRevealAt) {
  return { phase: phaseName, clip, duration, loop, weaponVisible, drawRevealAt };
}

export function primaryWeaponOf(hero) {
  return hero?.weapons?.[0] ?? null;
}

export function offWeaponOf(hero) {
  for (const candidate of [hero?.off_weapon, hero?.offWeapon]) {
    if (typeof candidate === "string" && candidate.length > 0) {
      return candidate;
    }
  }
  return null;
}

export function previewSequenceFor(grip) {
  const sequence = [
    phase("idle", "Idle_A", 2.0, true, false, null),
    phase("run", "Running_A", 1.8, true, false, null),
    phase("draw", "Use_Item", 0.9, false, true, 0.35),
  ];
  if (grip === "bow") {
    sequence.push(
      phase("aim", "Ranged_Bow_Draw", 0.85, false, true, 0),
      phase("attack", "Ranged_Bow_Release", 0.95, false, true, 0),
    );
  } else if (grip === "2h") {
    sequence.push(phase("attack", "Melee_2H_Attack_Chop", 1.3, false, true, 0));
  } else if (grip === "thrown") {
    sequence.push(phase("attack", "Throw", 1.15, false, true, 0));
  } else {
    sequence.push(phase("attack", "Melee_1H_Attack_Slice_Diagonal", 1.25, false, true, 0));
  }
  return sequence;
}

export function previewPhaseAt(elapsedSec, grip) {
  const sequence = previewSequenceFor(grip);
  const total = sequence.reduce((sum, entry) => sum + entry.duration, 0);
  const wrapped = ((elapsedSec % total) + total) % total;
  let remaining = wrapped;
  for (let index = 0; index < sequence.length; index += 1) {
    const entry = sequence[index];
    if (remaining < entry.duration || index === sequence.length - 1) {
      const phaseTime = Math.min(remaining, entry.duration);
      const progress = phaseTime / entry.duration;
      const weaponVisible =
        entry.drawRevealAt !== null ? progress >= entry.drawRevealAt : entry.weaponVisible;
      return {
        phase: entry.phase,
        clip: entry.clip,
        loop: entry.loop,
        phaseTime,
        progress,
        weaponVisible,
      };
    }
    remaining -= entry.duration;
  }
  return null;
}
