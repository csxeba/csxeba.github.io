export const INTERVENER_MS = {
  intervener_warning: 900,
  intervener_gate: 2200,
  intervener_word: 1800,
  intervener_leave: 1600,
};

export const GATE_STEP = { from: 0.34, to: 0.68 };
export const GATE_CLOSES = { from: 0.72, to: 0.98 };
export const LEAVE_STEP = { from: 0.4, to: 0.72 };
export const GATE_BEHIND = 0.46;

const STEP_DISTANCE = 0.42;
const FAR_SCALE = 0.55;

function clamp01(value) {
  return Math.max(0, Math.min(1, value));
}

export function phase({ from, to }, tween) {
  const t = clamp01((tween - from) / (to - from));
  return t * t * (3 - 2 * t);
}

export function arrivesThroughGate(event, fighterId) {
  return (
    event?.type === "intervener_gate" &&
    event.data?.opened === true &&
    Array.isArray(event.data.members) &&
    event.data.members.includes(fighterId)
  );
}

export function leavesScene(event, fighterId) {
  return event?.type === "intervener_leave" && event.data?.npc === fighterId;
}

export function stepsOutOfGate(event, fighterId, tween) {
  return arrivesThroughGate(event, fighterId) && tween < GATE_STEP.to;
}

export function presenceOf(event, fighterId, tween, reducedMotion = false) {
  if (arrivesThroughGate(event, fighterId)) {
    const share = reducedMotion ? 1 : phase(GATE_STEP, tween);
    return {
      visible: reducedMotion || tween > GATE_STEP.from,
      back: STEP_DISTANCE * (1 - share),
      scale: FAR_SCALE + (1 - FAR_SCALE) * Math.min(1, share * 1.6),
    };
  }
  if (leavesScene(event, fighterId)) {
    const share = reducedMotion ? 0 : phase(LEAVE_STEP, tween);
    return {
      visible: tween < (reducedMotion ? 1 : LEAVE_STEP.to),
      back: STEP_DISTANCE * 0.5 * share,
      scale: 1 - share * 0.9,
    };
  }
  return null;
}

export function applyPresence(view, event, tween, reducedMotion) {
  const presence = presenceOf(event, view.fighter.id, tween, reducedMotion);
  const model = view.model;
  if (model !== null && model !== undefined) {
    const scale = view.rig.scale * (presence?.scale ?? 1);
    if (model.scale.x !== scale) {
      model.scale.setScalar(scale);
    }
    model.position.z = -(presence?.back ?? 0);
  }
  return presence === null ? null : presence.visible;
}
