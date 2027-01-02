import { formatAid, formatAidWarning } from "./combat-log-aid.js";
import {
  formatAttack,
  formatDamage,
  formatDisarm,
  formatMagicDamage,
  formatPowerAttack,
  formatShieldBash,
} from "./combat-log-attacks.js";
import {
  formatAttributeCheck,
  formatInitiative,
  formatPerceptionCheck,
  formatPowerResist,
  formatPowerUse,
  formatSkillCheck,
} from "./combat-log-rolls.js";
import {
  formatAction,
  formatAim,
  formatArmorWear,
  formatBlocked,
  formatCastBroken,
  formatCastStart,
  formatChargeBroken,
  formatChargeStart,
  formatCombatEnd,
  formatDefend,
  formatDelay,
  formatDoorOpen,
  formatForceOpen,
  formatGatherFire,
  formatGuardAlert,
  formatHazardEnd,
  formatHazardStart,
  formatHitLocation,
  formatInteract,
  formatLockpick,
  formatMeditate,
  formatMove,
  formatNotice,
  formatPickpocket,
  formatPotion,
  formatPray,
  formatPsiShield,
  formatRage,
  formatRepeatFeint,
  formatSearch,
  formatSilentKill,
  formatStalemateWarning,
  formatStance,
  formatStateChange,
  formatStatus,
  formatSurprise,
  formatTrap,
  formatTrapFall,
  formatTurn,
  formatWaveArrival,
  formatWaveWarning,
  formatWeaponDraw,
} from "./combat-log-events.js";
import { formatConversationLine } from "./conversation-subtitle.js";
import { hiddenEvent, unknownActor } from "./log-context.js";
import {
  formatIntervenerGate,
  formatIntervenerLeave,
  formatIntervenerWarning,
  formatIntervenerWord,
} from "./combat-log-intervener.js";

const FORMATTERS = {
  attack: formatAttack,
  power_attack: formatPowerAttack,
  damage: formatDamage,
  magic_damage: (event, context) => formatMagicDamage(event, context),
  hazard_damage: (event, context) => formatMagicDamage(event, context, { hazard: true }),
  initiative: formatInitiative,
  attribute_check: formatAttributeCheck,
  skill_check: formatSkillCheck,
  perception_check: formatPerceptionCheck,
  power_use: formatPowerUse,
  power_resist: formatPowerResist,
  shield_bash: formatShieldBash,
  disarm: formatDisarm,
  status: formatStatus,
  state_change: formatStateChange,
  armor_wear: formatArmorWear,
  potion_drink: formatPotion,
  meditate: formatMeditate,
  pray: formatPray,
  gather_fire: formatGatherFire,
  psi_shield: formatPsiShield,
  move: formatMove,
  turn: formatTurn,
  weapon_draw: formatWeaponDraw,
  stance_change: formatStance,
  rage: formatRage,
  repeat_feint: formatRepeatFeint,
  defend: formatDefend,
  aim: formatAim,
  silent_kill: formatSilentKill,
  hit_location: formatHitLocation,
  delay: formatDelay,
  charge_start: formatChargeStart,
  charge_broken: formatChargeBroken,
  cast_start: formatCastStart,
  cast_broken: formatCastBroken,
  hazard_start: formatHazardStart,
  hazard_end: formatHazardEnd,
  combat_end: formatCombatEnd,
  lockpick: formatLockpick,
  force_open: formatForceOpen,
  pickpocket: formatPickpocket,
  guard_alert: formatGuardAlert,
  interact: formatInteract,
  door_open: formatDoorOpen,
  trap: formatTrap,
  trap_fall: formatTrapFall,
  stalemate_warning: formatStalemateWarning,
  wave_warning: formatWaveWarning,
  wave_arrival: formatWaveArrival,
  aid_warning: formatAidWarning,
  aid: formatAid,
  intervener_warning: formatIntervenerWarning,
  intervener_gate: formatIntervenerGate,
  intervener_word: formatIntervenerWord,
  intervener_leave: formatIntervenerLeave,
  notice: formatNotice,
  explore_blocked: formatBlocked,
  search: formatSearch,
  action: formatAction,
  surprise: formatSurprise,
  conversation_line: formatConversationLine,
};

export function formatLogEvent(event, context) {
  if (event === null || event === undefined || typeof event !== "object") {
    return null;
  }
  if (event.type === "round_start") {
    return null;
  }
  if (event.type === "conversation_line") {
    const formatted = formatConversationLine(event, context);
    if (formatted === null) {
      return null;
    }
    return {
      kind: "event",
      type: event.type,
      round: Number.isInteger(event.round) ? event.round : null,
      actor: event.actor ?? null,
      target: null,
      text: formatted.text,
      tone: formatted.tone ?? "neutral",
      actionLabel: formatted.actionLabel ?? null,
    };
  }
  if (hiddenEvent(event, context) || unknownActor(event, context)) {
    return null;
  }
  const formatter = FORMATTERS[event.type];
  let formatted = null;
  if (formatter !== undefined) {
    formatted = formatter(event, context);
  } else if (typeof event.text === "string" && event.text !== "") {
    formatted = { text: event.text, tone: "neutral", actionLabel: null };
  }
  if (formatted === null) {
    return null;
  }
  return {
    kind: "event",
    type: event.type,
    round: Number.isInteger(event.round) ? event.round : null,
    actor: event.actor ?? null,
    target: event.target ?? null,
    text: formatted.text,
    tone: formatted.tone ?? "neutral",
    actionLabel: formatted.actionLabel ?? null,
  };
}
