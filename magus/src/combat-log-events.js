import { accusative } from "./hungarian-model.js";
import {
  CHARGE_BREAK_PHRASES,
  COMPASS,
  ELEMENT_NAMES,
  GUARD_STATUS_RESULTS,
  PART_NAMES,
  PART_POSSESSIVES,
  POOL_LABELS,
  POWER_BROKEN_REASONS,
  STATE_NAMES,
  STATUS_NAMES,
  TWO_WEAPON_STANCE_LABELS,
  actorOf,
  plain,
  targetOf,
} from "./log-context.js";

const POTION_NAMES = {
  tiny: "apró gyógyital",
  small: "kicsi gyógyital",
  normal: "közepes gyógyital",
};

export function formatStatus(event, context) {
  const data = event.data ?? {};
  const target = targetOf(event, context);
  if (target === null) {
    return null;
  }
  const modifiers = [];
  if (Number.isInteger(data.strength) && data.strength !== 0) {
    modifiers.push(`Erő ${data.strength > 0 ? `+${data.strength}` : `−${Math.abs(data.strength)}`}`);
  }
  if (Number.isInteger(data.te) && data.te !== 0) {
    modifiers.push(`TÉ ${data.te > 0 ? `+${data.te}` : `−${Math.abs(data.te)}`}`);
  }
  const name = typeof data.name === "string" && data.name !== "" ? data.name : "állapot";
  return {
    text: `${target} állapota: ${name}${modifiers.length > 0 ? `: ${modifiers.join(", ")}` : ""}`,
    tone: "magic",
    actionLabel: null,
  };
}

export function formatStateChange(event, context) {
  const data = event.data ?? {};
  const actor = actorOf(event, context);
  if (actor === null) {
    return null;
  }
  if (data.state === "unconscious") {
    const cause =
      data.reason === "shock" ? " a sokktól" : data.reason === "power_cost" ? " a varázslat Fp-árától" : "";
    return { text: `${actor}${cause} eszméletét veszti.`, tone: "miss", actionLabel: null };
  }
  if (data.state === "conscious") {
    return { text: `${actor} magához tér.`, tone: "hit", actionLabel: null };
  }
  if (data.state === "dead") {
    const cause = data.reason === "power_cost" ? " a varázslat Fp-árától" : "";
    return { text: `${actor}${cause} meghal.`, tone: "crit", actionLabel: null };
  }
  const part = PART_POSSESSIVES[data.part] ?? null;
  const state = STATE_NAMES[data.state] ?? "állapota megváltozik";
  return {
    text: part === null ? `${actor} ${state}.` : `${actor} ${part} ${state}.`,
    tone: "miss",
    actionLabel: null,
  };
}

export function formatArmorWear(event, context) {
  const data = event.data ?? {};
  const actor = actorOf(event, context);
  if (actor === null) {
    return null;
  }
  const detail =
    `STP −${plain(data.stp_loss)} → ${plain(data.stp_after)}, ` +
    `SFÉ ${plain(data.sfe_before)} → ${plain(data.sfe_after)}`;
  if (data.destroyed === true) {
    return { text: `${actor} páncélja megsemmisült: ${detail}`, tone: "miss", actionLabel: null };
  }
  return {
    text: `${actor} páncélja kopik: ${detail}`,
    tone: "neutral",
    actionLabel: null,
  };
}

export function formatPotion(event, context) {
  const data = event.data ?? {};
  const actor = actorOf(event, context);
  if (actor === null) {
    return null;
  }
  const named = typeof data.name === "string" && data.name !== "";
  const name = named ? data.name : (POTION_NAMES[data.tier] ?? "gyógyital");
  const gains = [];
  if (Number.isFinite(data.ep_gained) && data.ep_gained > 0) {
    gains.push(`+${data.ep_gained} Ép`);
  }
  if (Number.isFinite(data.fp_gained) && data.fp_gained > 0) {
    gains.push(`+${data.fp_gained} Fp`);
  }
  if (Number.isFinite(data.mp_gained) && data.mp_gained > 0) {
    gains.push(`+${data.mp_gained} Mp`);
  }
  if (Number.isFinite(data.health_drain) && data.health_drain > 0) {
    gains.push(`Egészség −${data.health_drain}`);
  }
  const parts = [gains.length > 0 ? gains.join(", ") : "hatás nélkül"];
  if (Number.isFinite(data.ep_after) && Number.isFinite(data.fp_after)) {
    parts.push(`Ép → ${plain(data.ep_after)}, Fp → ${plain(data.fp_after)}`);
  }
  if (Number.isFinite(data.mp_before) && Number.isFinite(data.mp_after)) {
    parts.push(`Mp ${data.mp_before} → ${data.mp_after}`);
  }
  if (Array.isArray(data.cured) && data.cured.length > 0) {
    parts.push(`gyógyult: ${data.cured.map((part) => PART_NAMES[part] ?? "sérülés").join(", ")}`);
  }
  if (Array.isArray(data.cured_statuses) && data.cured_statuses.length > 0) {
    parts.push(
      `megszűnt: ${data.cured_statuses
        .map((status) => (typeof status === "string" ? (STATUS_NAMES[status] ?? "állapot") : "állapot"))
        .join(", ")}`,
    );
  }
  if (Number.isInteger(data.remaining)) {
    parts.push(`maradt ${data.remaining}`);
  }
  return {
    text: named
      ? `${actor} megissza: ${name} — ${parts.join("; ")}`
      : `${actor} megiszik egy ${name}t: ${parts.join("; ")}`,
    tone: "hit",
    actionLabel: "gyógyital",
  };
}

export function formatMeditate(event, context) {
  const data = event.data ?? {};
  const actor = actorOf(event, context);
  if (actor === null) {
    return null;
  }
  if (!Number.isInteger(data.points_before) || !Number.isInteger(data.points_after)) {
    return null;
  }
  const label = POOL_LABELS[data.pool] ?? "Ψp";
  return {
    text: `${actor} meditál: ${label} ${data.points_before} → ${data.points_after}`,
    tone: "magic",
    actionLabel: "meditáció",
  };
}

export function formatPray(event, context) {
  const data = event.data ?? {};
  const actor = actorOf(event, context);
  if (actor === null) {
    return null;
  }
  if (!Number.isInteger(data.points_before) || !Number.isInteger(data.points_after)) {
    return null;
  }
  return {
    text: `${actor} imádkozik: Kegy ${data.points_before} → ${data.points_after}`,
    tone: "magic",
    actionLabel: "ima",
  };
}

export function formatGatherFire(event, context) {
  const data = event.data ?? {};
  const actor = actorOf(event, context);
  if (actor === null) {
    return null;
  }
  const parts = [];
  if (Number.isInteger(data.psi_before) && Number.isInteger(data.psi_after)) {
    parts.push(`Ψp ${data.psi_before} → ${data.psi_after}`);
  }
  if (Number.isInteger(data.points_before) && Number.isInteger(data.points_after)) {
    parts.push(`Mp ${data.points_before} → ${data.points_after}`);
  }
  if (Number.isInteger(data.intensity)) {
    parts.push(`erősség ${data.intensity}`);
  }
  return {
    text: `${actor} tűzgyűjtést végez: ${parts.join(" · ")}`,
    tone: "magic",
    actionLabel: "tűzgyűjtés",
  };
}

export function formatPsiShield(event, context) {
  const data = event.data ?? {};
  const actor = actorOf(event, context);
  if (actor === null) {
    return null;
  }
  const parts = [];
  if (Number.isInteger(data.protection)) {
    if (data.action === "raise") {
      parts.push(`+${data.protection} védelem`);
    } else if (data.action === "lower") {
      parts.push(`${data.protection} védelem visszavéve`);
    } else if (data.action === "collapse") {
      parts.push(`${data.protection} védelem elveszett`);
    }
  }
  if (Number.isInteger(data.dynamic)) {
    parts.push(`dinamikus ${data.dynamic}`);
  }
  if (Number.isInteger(data.points)) {
    parts.push(`Ψp ${data.points}`);
  }
  return {
    text: `${actor} pszi-pajzsa: ${parts.join(" · ")}`,
    tone: "magic",
    actionLabel: "pszi-pajzs",
  };
}

export function formatMove(event, context) {
  const data = event.data ?? {};
  const actor = actorOf(event, context);
  if (actor === null) {
    return null;
  }
  if (data.reason === "push") {
    return { text: `${actor} hátralökve.`, tone: "neutral", actionLabel: "mozgás" };
  }
  const steps = Array.isArray(data.path) ? Math.max(0, data.path.length - 1) : 0;
  const verb = data.charge === true ? "rohamra indul" : data.mode === "sprint" ? "rohan" : "gyalogol";
  return {
    text: steps > 0 ? `${actor} ${verb} (${steps} mező).` : `${actor} ${verb}.`,
    tone: "neutral",
    actionLabel: data.charge === true ? "roham" : data.mode === "sprint" ? "rohanás" : "mozgás",
  };
}

export function formatTurn(event, context) {
  const data = event.data ?? {};
  const actor = actorOf(event, context);
  if (actor === null) {
    return null;
  }
  return {
    text: `${actor} megfordul: ${COMPASS[data.from] ?? "?"} → ${COMPASS[data.to] ?? "?"}`,
    tone: "neutral",
    actionLabel: "fordulás",
  };
}

export function formatWeaponDraw(event, context) {
  const data = event.data ?? {};
  const actor = actorOf(event, context);
  if (actor === null) {
    return null;
  }
  const weapon = context.weaponName(data.weapon) ?? "fegyvert";
  const off = context.weaponName(data.off_weapon);
  return {
    text: `${actor} előránt: ${weapon}${off === null ? "" : `, másik kézben: ${off}`}`,
    tone: "neutral",
    actionLabel: "fegyverrántás",
  };
}

export function formatStance(event, context) {
  const data = event.data ?? {};
  const actor = actorOf(event, context);
  if (actor === null) {
    return null;
  }
  const weapon = context.weaponName(data.defence_weapon);
  const stance = TWO_WEAPON_STANCE_LABELS[data.stance] ?? "állásváltás";
  return {
    text: `${actor} állást vált: ${stance}${weapon === null ? "" : `, védekező fegyver: ${weapon}`}`,
    tone: "neutral",
    actionLabel: "állásváltás",
  };
}

export function formatRage(event, context) {
  const data = event.data ?? {};
  const actor = actorOf(event, context);
  if (actor === null) {
    return null;
  }
  if (data.active === true) {
    return {
      text: `${actor} tomboló harci lázba esik${Number.isInteger(data.rounds) ? ` (${data.rounds} kör)` : ""}`,
      tone: "crit",
      actionLabel: "harci láz",
    };
  }
  return { text: `${actor} kijózanodik a harci lázból.`, tone: "neutral", actionLabel: "harci láz" };
}

export function formatRepeatFeint(event, context) {
  const data = event.data ?? {};
  const actor = actorOf(event, context);
  if (actor === null) {
    return null;
  }
  const rolls = Array.isArray(data.rolls) ? data.rolls : [];
  const sum = rolls.reduce((total, value) => total + Number(value), 0);
  const formula = rolls.length > 0 ? `${data.dice} (${rolls.map((value) => plain(value)).join("+")}) = ${plain(sum)}` : `${data.dice}`;
  return {
    text: `${actor} ismétlő cselt vet be: ${formula} → +${plain(data.bonus)} TÉ a következő támadásra`,
    tone: "neutral",
    actionLabel: "ismétlő csel",
  };
}

export function formatDefend(event, context) {
  const data = event.data ?? {};
  const actor = actorOf(event, context);
  if (actor === null) {
    return null;
  }
  const pinned = data.mode === "pinned";
  return {
    text: `${actor} ${pinned ? "védekező harc helyhez kötve" : "védekező harc"}: VÉ +${pinned ? 25 : 40}`,
    tone: "neutral",
    actionLabel: "védekező harc",
  };
}

export function formatAim(event, context) {
  const data = event.data ?? {};
  const actor = actorOf(event, context);
  if (actor === null) {
    return null;
  }
  if (data.rounds > 0) {
    const target = targetOf(event, context);
    return {
      text: `${actor} célba veszi${target === null ? "" : `: ${target}`} → CÉ +${plain(data.bonus)} a következő lövésre`,
      tone: "neutral",
      actionLabel: "célzás",
    };
  }
  return { text: `${actor} célzása megszakad.`, tone: "neutral", actionLabel: "célzás" };
}

export function formatSilentKill(event, context) {
  const actor = actorOf(event, context);
  const target = targetOf(event, context);
  if (actor === null || target === null) {
    return null;
  }
  const verb = event.data?.killed === false ? "leteríti" : "leszúrja";
  return {
    text: `${actor} csendesen ${verb}: ${target}.`,
    tone: "crit",
    actionLabel: "csendes leszúrás",
  };
}

export function formatHitLocation(event, context) {
  const data = event.data ?? {};
  const actor = actorOf(event, context);
  const target = targetOf(event, context);
  if (actor === null || target === null) {
    return null;
  }
  const part = PART_NAMES[data.part] ?? "testrész";
  return {
    text: `${actor} találati helye ${target} ellen: k10 = ${plain(data.roll)} → ${part}`,
    tone: "neutral",
    actionLabel: null,
  };
}

export function formatDelay(event, context) {
  const data = event.data ?? {};
  const actor = actorOf(event, context);
  if (actor === null) {
    return null;
  }
  const reason =
    data.reason === "cast"
      ? "varázslás miatt"
      : data.reason === "cast_next_round"
        ? "varázslás miatt a következő körben"
        : data.reason === "charge"
          ? "megszakadt roham miatt"
          : "kivár";
  return {
    text: `${actor} elveszíti a kezdeményezést (${reason}).`,
    tone: "neutral",
    actionLabel: "kivárás",
  };
}

export function formatChargeStart(event, context) {
  const actor = actorOf(event, context);
  const target = targetOf(event, context);
  if (actor === null) {
    return null;
  }
  return {
    text: `${actor} rohamra készül${target === null ? "" : ` ${target} ellen`}.`,
    tone: "neutral",
    actionLabel: "roham",
  };
}

export function formatChargeBroken(event, context) {
  const actor = actorOf(event, context);
  if (actor === null) {
    return null;
  }
  const reason = CHARGE_BREAK_PHRASES[event.data?.reason] ?? "megszakadt";
  return { text: `${actor} rohama megszakad: ${reason}.`, tone: "miss", actionLabel: "roham" };
}

export function formatCastStart(event, context) {
  const data = event.data ?? {};
  const actor = actorOf(event, context);
  if (actor === null) {
    return null;
  }
  if (data.hidden === true) {
    return { text: `${actor} varázslatba kezd.`, tone: "magic", actionLabel: "varázslás" };
  }
  const name = typeof data.name === "string" && data.name !== "" ? data.name : "varázslat";
  return { text: `${actor} varázslatba kezd: ${name}`, tone: "magic", actionLabel: name };
}

export function formatCastBroken(event, context) {
  const data = event.data ?? {};
  const actor = actorOf(event, context);
  if (actor === null) {
    return null;
  }
  const detail =
    data.reason === "refused" && typeof data.detail === "string" && data.detail !== ""
      ? data.detail
      : (POWER_BROKEN_REASONS[data.reason] ?? "megszakadt");
  return { text: `${actor} varázslása: ${detail}`, tone: "miss", actionLabel: "varázslás" };
}

export function formatHazardStart(event, context) {
  const data = event.data ?? {};
  const element = ELEMENT_NAMES[data.element] ?? "semleges";
  const name = typeof data.name === "string" && data.name !== "" ? data.name : `${element} hatás`;
  const cells = Array.isArray(data.cells) ? data.cells.length : 0;
  const rounds = Number.isInteger(data.rounds_left) ? `${data.rounds_left} kör` : "tartós";
  return {
    text: `${name} létrejött (${element}): ${cells} mező, ${rounds}`,
    tone: "magic",
    actionLabel: null,
  };
}

export function formatHazardEnd(event, context) {
  const data = event.data ?? {};
  const element = ELEMENT_NAMES[data.element] ?? "hatás";
  const name = typeof data.name === "string" && data.name !== "" ? data.name : `${element} hatás`;
  return { text: `${name} megszűnt.`, tone: "neutral", actionLabel: null };
}

export function formatCombatEnd(event, context) {
  const data = event.data ?? {};
  const rounds = Number.isInteger(data.rounds) ? `${data.rounds}. kör` : "harc végén";
  if (data.kind === "win") {
    return {
      text:
        typeof data.reason === "string" && data.reason !== ""
          ? data.reason
          : `A harc véget ért: ${context.sideName(data.winner)} győzött (${rounds}).`,
      tone: "crit",
      actionLabel: null,
    };
  }
  if (data.kind === "draw") {
    return { text: `A harc döntetlen (${rounds}).`, tone: "neutral", actionLabel: null };
  }
  if (data.kind === "defeat") {
    return { text: data.reason ?? `A harc vereséggel ért véget (${rounds}).`, tone: "miss", actionLabel: null };
  }
  if (data.kind === "exited") {
    return { text: data.reason ?? "A csapat kilépett a harcból.", tone: "neutral", actionLabel: null };
  }
  if (data.kind === "surrender") {
    return { text: data.reason ?? "Az ellenfél megadta magát.", tone: "hit", actionLabel: null };
  }
  return { text: `A harc nem dőlt el (${rounds}).`, tone: "neutral", actionLabel: null };
}

export function formatLockpick(event, context) {
  const data = event.data ?? {};
  const actor = actorOf(event, context);
  if (actor === null) {
    return null;
  }
  const target = targetOf(event, context);
  const subject = target === null ? "a zárat" : target;
  if (data.jammed === true) {
    return { text: `${actor} nem tudja kinyitni ${accusative(subject)}: a zár elakadt.`, tone: "miss", actionLabel: "zárnyitás" };
  }
  return {
    text: data.success === true ? `${actor} kinyitja ${accusative(subject)}.` : `${actor} nem tudja kinyitni ${accusative(subject)}.`,
    tone: data.success === true ? "hit" : "miss",
    actionLabel: "zárnyitás",
  };
}

export function formatForceOpen(event, context) {
  const data = event.data ?? {};
  const actor = actorOf(event, context);
  if (actor === null) {
    return null;
  }
  const target = targetOf(event, context);
  const subject = target === null ? "az ajtót" : target;
  return {
    text:
      data.success === true
        ? `${actor} felfeszíti ${accusative(subject)}.`
        : `${actor} nem tudja felfeszíteni ${accusative(subject)}.`,
    tone: data.success === true ? "hit" : "miss",
    actionLabel: "felfeszítés",
  };
}

export function formatPickpocket(event, context) {
  const data = event.data ?? {};
  const actor = actorOf(event, context);
  const target = targetOf(event, context);
  if (actor === null || target === null) {
    return null;
  }
  return {
    text:
      data.success === true
        ? `${actor} kizsebeli ${accusative(target)}.`
        : `${actor} nem tudja kizsebelni ${accusative(target)}.`,
    tone: data.success === true ? "hit" : "miss",
    actionLabel: "zsebmetszés",
  };
}

export function formatGuardAlert(event, context) {
  const guard = actorOf(event, context, "Valaki");
  if (guard === null) {
    return null;
  }
  const data = event.data ?? {};
  const target = targetOf(event, context);
  const status = GUARD_STATUS_RESULTS[data.status] ?? "nyugalomban";
  const fallback = `${guard} ${status}${target === null ? "" : `: ${target}`}`;
  return {
    text: typeof event.text === "string" && event.text !== "" ? event.text : fallback,
    tone: data.status === "alert" ? "crit" : "neutral",
    actionLabel: null,
  };
}

export function formatInteract(event, context) {
  const data = event.data ?? {};
  const actor = actorOf(event, context);
  if (actor === null) {
    return null;
  }
  const target = targetOf(event, context);
  const targetText = target ?? (typeof data.name === "string" ? data.name : null);
  const kind = data.kind;
  if (kind === "door") {
    return {
      text: `${actor} az ajtóhoz nyúl${targetText === null ? "" : `: ${targetText}`}.`,
      tone: "neutral",
      actionLabel: "ajtó",
    };
  }
  if (kind === "wake") {
    return {
      text: `${actor} felrázza${targetText === null ? " a társát" : `: ${targetText}`}.`,
      tone: "neutral",
      actionLabel: "ébresztés",
    };
  }
  if (kind === "cure") {
    return {
      text: `${actor} ellátja${targetText === null ? " a társát" : `: ${targetText}`}.`,
      tone: "hit",
      actionLabel: "gyógyítás",
    };
  }
  const progress = data.progress;
  if (
    progress !== null &&
    typeof progress === "object" &&
    Number.isInteger(progress.done) &&
    Number.isInteger(progress.total)
  ) {
    const work = `${actor} dolgozik rajta${targetText === null ? "" : `: ${targetText}`}`;
    return {
      text: `${work} (${progress.done}/${progress.total}).`,
      tone: "neutral",
      actionLabel: "munka",
    };
  }
  if (kind === "trap_lever" || (kind === "lever" && typeof data.name === "string")) {
    const base = `${actor} meghúzza a kart${targetText === null ? "" : `: ${targetText}`}.`;
    return {
      text: typeof data.text === "string" && data.text !== "" ? `${base} ${data.text}` : base,
      tone: "neutral",
      actionLabel: "kar",
    };
  }
  return {
    text: `${actor} használja${targetText === null ? " a tárgyat" : `: ${targetText}`}.`,
    tone: "neutral",
    actionLabel: targetText ?? "használat",
  };
}

export function formatDoorOpen(event, context) {
  const actor = actorOf(event, context);
  if (actor === null) {
    return null;
  }
  const door = context.nameOf(event.data?.door, null);
  return {
    text: `${actor} kinyitja${door === null ? " az ajtót" : `: ${door}`}.`,
    tone: "neutral",
    actionLabel: "ajtónyitás",
  };
}

export function formatTrap(event, context) {
  const data = event.data ?? {};
  const actor = actorOf(event, context);
  if (actor === null) {
    return null;
  }
  const name = typeof data.name === "string" && data.name !== "" ? data.name : "csapda";
  if (typeof data.dice !== "string" || data.dice === "") {
    return {
      text: `${actor} csapdába lépett: ${name} — ${plain(data.total)} sebzés.`,
      tone: "miss",
      actionLabel: "csapda",
    };
  }
  const rolls = Array.isArray(data.rolls) ? data.rolls.map((value) => plain(value)).join("+") : "";
  const formula = rolls === "" ? `${data.dice}` : `${data.dice} (${rolls})`;
  return {
    text:
      `${actor} csapdába lépett: ${name} — ${formula} = ${plain(data.total)} → ` +
      `Ép → ${plain(data.ep_after)}, Fp → ${plain(data.fp_after)}`,
    tone: "miss",
    actionLabel: "csapda",
  };
}

export function formatTrapFall(event, context) {
  const actor = actorOf(event, context);
  if (actor === null) {
    return null;
  }
  return { text: `${actor} lezuhan a verembe.`, tone: "miss", actionLabel: "verem" };
}

export function formatWaveWarning(event, context) {
  const data = event.data ?? {};
  const label = typeof data.label === "string" && data.label !== "" ? data.label : null;
  const names = Array.isArray(data.members)
    ? data.members
        .map((id) => context.nameOf(id, null))
        .filter((name) => typeof name === "string" && name !== "")
    : [];
  const text =
    label ??
    (names.length > 0
      ? `${names.join(", ")} közelednek.`
      : "Hullám közeledik.");
  return { text: label !== null ? `Figyelem: ${label}` : text, tone: "neutral", actionLabel: null };
}

export function formatWaveArrival(event, context) {
  const data = event.data ?? {};
  const label = typeof data.label === "string" && data.label !== "" ? data.label : null;
  const names = Array.isArray(data.members)
    ? data.members
        .map((id) => context.nameOf(id, null))
        .filter((name) => typeof name === "string" && name !== "")
    : [];
  if (names.length > 0) {
    return {
      text: `${names.join(", ")} ${names.length === 1 ? "megérkezett" : "megérkeztek"}.`,
      tone: data.side === "hosok" ? "hit" : "crit",
      actionLabel: null,
    };
  }
  return {
    text: label ?? (data.side === "hosok" ? "Az erősítés megérkezett." : "Az ellenfél megérkezett."),
    tone: data.side === "hosok" ? "hit" : "crit",
    actionLabel: null,
  };
}

export function formatStalemateWarning(event) {
  const rounds = Number(event.data?.rounds_left);
  const suffix = Number.isInteger(rounds) ? ` (${rounds} kör van hátra)` : "";
  return { text: `A harc döntetlen felé közelít${suffix}.`, tone: "neutral", actionLabel: null };
}

export function formatNotice(event, context) {
  const actor = actorOf(event, context);
  if (actor === null) {
    return null;
  }
  const name =
    typeof event.data?.name === "string" && event.data.name !== "" ? event.data.name : "valamit";
  return { text: `${actor} észrevett valamit: ${name}.`, tone: "neutral", actionLabel: null };
}

export function formatBlocked(event, context) {
  const actor = actorOf(event, context);
  if (actor === null) {
    return null;
  }
  const reason = event.data?.reason;
  if (typeof reason === "string" && reason !== "") {
    return { text: `${actor} nem tud továbbmenni: ${reason}`, tone: "miss", actionLabel: null };
  }
  const by = context.nameOf(event.data?.by, null);
  return {
    text: `${actor} nem jut tovább${by === null ? "" : `: ${by} elállja az utat`}.`,
    tone: "miss",
    actionLabel: null,
  };
}

export function formatSearch(event, context) {
  const actor = actorOf(event, context);
  if (actor === null) {
    return null;
  }
  return { text: `${actor} keres: semmi szokatlant nem talál.`, tone: "neutral", actionLabel: "keresés" };
}

export function formatAction(event, context) {
  const actor = actorOf(event, context);
  if (actor === null) {
    return null;
  }
  return {
    text: `${actor} cselekszik (${plain(event.data?.pass)}. menet)`,
    tone: "neutral",
    actionLabel: "cselekszik",
  };
}

export function formatSurprise(event, context) {
  const data = event.data ?? {};
  const te = Number(data.te ?? 0);
  const side = context.sideName(data.side);
  return {
    text: `Meglepetésszerű támadás: ${side} elsőként cselekszik (TÉ ${te > 0 ? `+${te}` : te}).`,
    tone: "crit",
    actionLabel: null,
  };
}
