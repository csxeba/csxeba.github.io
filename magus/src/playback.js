import { isDowningBeforeDeath, isDowningEvent } from "./anim-model.js";
import { applyCharge, chargeLogText } from "./charge-model.js";
import { createInitiativeTracker } from "./initiative-model.js";
import {
  applyHealing,
  applyLive,
  applyMagicDamage,
  applyPowerActive,
  applyPowerPools,
  cloneActiveList,
  copyDisabled,
  copyMotion,
  copyPosition,
  hazardEntry,
  initialAmmo,
  powerPoolsFrom,
} from "./playback-state.js";
import { applyGatherFire, applyPoolEvent } from "./playback-power.js";
import { applyIntervenerEvent, copyAnnouncements, targetReason } from "./intervener-model.js";

const ARRIVAL_EVENTS = new Set(["wave_arrival", "intervener_gate"]);

export function createPlayback(response) {
  const events = [...response.events];
  const specs = new Map();
  for (const fighter of response.fighters) {
    specs.set(
      fighter.id,
      new Map((fighter.weapons ?? []).map((weapon) => [weapon.id, weapon])),
    );
  }
  let baseFighters = response.fighters;
  let index = -1;
  let pass = 1;
  let actor = null;
  let fighters = {};
  let log = [];
  let hazards = [];
  let pits = [];
  const playedBefore = Array.isArray(response.roundEvents) ? response.roundEvents : [];
  const syncs = new Map();
  const arrivals = new Set();
  let syncRevision = 0;
  const tracker = createInitiativeTracker();
  function nameOf(id) {
    return baseFighters.find((fighter) => fighter.id === id)?.name ?? id ?? "";
  }

  function createFighterState(fighter) {
    return {
      fp: fighter.fp,
      ep: fighter.ep,
      maxFp: fighter.max_fp,
      maxEp: fighter.max_ep,
      disabled: copyDisabled(fighter.disabled),
      conscious: fighter.conscious ?? true,
      alive: fighter.alive ?? true,
      posture: fighter.posture ?? "standing",
      pos: copyPosition(fighter.position),
      facing: fighter.facing ?? null,
      inHand: fighter.in_hand ?? null,
      offHand: fighter.character_sheet?.hands?.off?.id ?? null,
      shield: fighter.character_sheet?.hands?.shield?.id ?? null,
      stance: fighter.character_sheet?.hands?.stance ?? "base",
      defenceWeapon: fighter.character_sheet?.hands?.defence_weapon ?? null,
      armorSfe: fighter.character_sheet?.armor?.sfe ?? 0,
      armorDestroyed: fighter.character_sheet?.armor?.destroyed ?? false,
      rageActive: fighter.character_sheet?.effects?.rage_active ?? false,
      rageRoundsLeft: fighter.character_sheet?.effects?.rage_rounds_left ?? null,
      uncontrolled: fighter.uncontrolled === true,
      defending: null,
      ammo: initialAmmo(fighter),
      pendingCharge: fighter.pending_charge === true,
      potions: { ...(fighter.potions ?? {}) },
      motion: null,
      powerPools: powerPoolsFrom(fighter.character_sheet?.powers),
      powerActive: cloneActiveList(
        fighter.character_sheet?.effects?.active_powers ??
          fighter.character_sheet?.powers?.active,
      ),
      powerPending:
        fighter.character_sheet?.powers?.pending !== null &&
        fighter.character_sheet?.powers?.pending !== undefined &&
        typeof fighter.character_sheet.powers.pending === "object"
          ? { ...fighter.character_sheet.powers.pending }
          : null,
      wasDown: false,
      absent: false,
      bystander: fighter.bystander === true,
      unseen: false,
      status_effects: [...(fighter.status_effects ?? [])],
      intervener: fighter.intervener === true,
      untouchable: targetReason(fighter),
      present: fighter.present !== false,
      announced: copyAnnouncements(fighter.announced),
    };
  }

  function addFighters(added) {
    if (!Array.isArray(added) || added.length === 0) {
      return;
    }
    for (const fighter of added) {
      if (fighter === null || typeof fighter !== "object" || typeof fighter.id !== "string") {
        continue;
      }
      if (Object.hasOwn(fighters, fighter.id)) {
        continue;
      }
      baseFighters = [...baseFighters, fighter];
      specs.set(
        fighter.id,
        new Map((fighter.weapons ?? []).map((weapon) => [weapon.id, weapon])),
      );
      fighters[fighter.id] = createFighterState(fighter);
      fighters[fighter.id].absent = arrivalAhead(fighter.id);
    }
  }

  function arrivalAhead(id) {
    return events
      .slice(index + 1)
      .some((event) => ARRIVAL_EVENTS.has(event?.type) && event.data?.members?.includes(id));
  }

  function reset() {
    fighters = {};
    for (const fighter of baseFighters) {
      fighters[fighter.id] = createFighterState(fighter);
      fighters[fighter.id].absent = arrivals.has(fighter.id);
    }
    log = [];
    hazards = [];
    pits = [];
    pass = 1;
    actor = null;
    index = -1;
    tracker.reset();
    for (const event of playedBefore) {
      tracker.apply(event);
    }
  }

  function applySync() {
    const live = syncs.get(index);
    if (live !== undefined) {
      applyLive(fighters, live);
    }
  }

  function sync(live) {
    if (!Array.isArray(live)) {
      return;
    }
    syncs.set(events.length - 1, live);
    syncRevision += 1;
    if (index === events.length - 1) {
      applySync();
    }
  }

  function clearMotions() {
    for (const fighter of Object.values(fighters)) {
      fighter.motion = null;
      fighter.wasDown = false;
    }
  }

  function consumeAmmo(event) {
    if (event.data.kind !== "ranged") {
      return;
    }
    const attacker = event.actor === null || event.actor === undefined ? undefined : fighters[event.actor];
    if (attacker === undefined || attacker.inHand === null) {
      return;
    }
    const weapon = specs.get(event.actor)?.get(attacker.inHand);
    if (weapon === undefined) {
      return;
    }
    const remaining = attacker.ammo[weapon.id];
    if (typeof remaining !== "number") {
      return;
    }
    const next = Math.max(0, remaining - 1);
    attacker.ammo[weapon.id] = next;
    if (next === 0) {
      attacker.inHand = null;
    }
  }

  function retainedWasDown(event, previousEvent) {
    if (!isDowningBeforeDeath(previousEvent, event)) {
      return undefined;
    }
    const id = transitionTarget(event);
    if (id === null) {
      return undefined;
    }
    return fighters[id]?.wasDown;
  }

  function apply(event, previousEvent = null) {
    const retained = retainedWasDown(event, previousEvent);
    clearMotions();
    tracker.apply(event);
    applyIntervenerEvent(fighters, event);
    if (event.type === "wave_arrival") {
      for (const id of event.data?.members ?? []) {
        const arrived = fighters[id];
        if (arrived !== undefined) {
          arrived.absent = false;
          arrived.pos = copyPosition(event.data.positions?.[id]) ?? arrived.pos;
        }
      }
    } else if (event.type === "round_start") {
      pass = 1;
      for (const fighter of Object.values(fighters)) fighter.uncontrolled = false;
    } else if (event.type === "action") {
      pass = event.data.pass;
      const current = fighters[event.actor];
      if (current !== undefined && pass === 1) {
        current.defending = null;
      }
      actor = event.actor ?? null;
    } else if (event.type === "delay") {
      pass = event.data.reason === "yield" ? event.data.pass : pass;
      const current = fighters[event.actor];
      if (current !== undefined && event.data.pass === 1) {
        current.defending = null;
      }
      actor = event.actor ?? null;
    } else if (event.type === "defend") {
      const defender = fighters[event.actor];
      if (defender !== undefined) {
        defender.defending = event.data.mode;
      }
    } else if (event.type === "silent_kill") {
      const target =
        event.target === null || event.target === undefined ? undefined : fighters[event.target];
      if (target !== undefined) {
        target.wasDown = retained ?? (!target.alive || !target.conscious);
        target.alive = false;
        target.conscious = false;
        target.posture = "lying";
      }
    } else if (event.type === "move" || (event.type === "shield_bash" && Array.isArray(event.data?.to))) {
      const mover = event.type === "move" ? fighters[event.actor] : fighters[event.target];
      if (mover !== undefined) {
        mover.unseen = event.type === "move" ? false : mover.unseen;
        mover.pos = copyPosition(event.data.to);
        mover.facing = event.type === "move" ? event.data.facing : mover.facing;
        mover.motion = {
          from: copyPosition(event.data.from),
          to: copyPosition(event.data.to),
          path: event.data.path.map((cell) => copyPosition(cell)),
        };
      }
    } else if (event.type === "turn") {
      const turner = fighters[event.actor];
      if (turner !== undefined) {
        turner.facing = event.data.to;
      }
    } else if (event.type === "weapon_draw") {
      const drawer = fighters[event.actor];
      if (drawer !== undefined) {
        drawer.inHand = event.data.weapon;
        drawer.offHand = event.data.off_weapon ?? null;
      }
    } else if (event.type === "stance_change") {
      const fighter = fighters[event.actor];
      if (fighter !== undefined) {
        fighter.stance = event.data.stance;
        fighter.defenceWeapon = event.data.defence_weapon ?? fighter.defenceWeapon;
      }
    } else if (event.type === "armor_wear") {
      const fighter = fighters[event.actor];
      if (fighter !== undefined) {
        fighter.armorSfe = event.data.sfe_after;
        fighter.armorDestroyed = event.data.destroyed === true;
      }
    } else if (event.type === "rage") {
      const fighter = fighters[event.actor];
      if (fighter !== undefined) {
        fighter.rageActive = event.data.active === true;
        fighter.rageRoundsLeft = event.data.rounds ?? null;
        if (fighter.rageActive === false) {
          fighter.uncontrolled = false;
        }
      }
    } else if (event.type === "attribute_check") {
      const fighter = fighters[event.actor];
      if (fighter !== undefined) {
        if (event.data.reason === "rage_sparing") {
          fighter.uncontrolled = event.data.success === false;
        } else if (event.data.reason === "rage_end" && event.data.success === true) {
          fighter.uncontrolled = false;
        }
      }
    } else if (event.type === "attack") {
      consumeAmmo(event);
    } else if (event.type === "disarm") {
      const target =
        event.target === null || event.target === undefined ? undefined : fighters[event.target];
      if (target !== undefined && event.data.success === true) {
        target.inHand = null;
        target.stance = "base";
        target.defenceWeapon = null;
      }
    }
    if (event.type === "damage") {
      const id = event.target ?? event.actor;
      const target = id === null || id === undefined ? undefined : fighters[id];
      if (target !== undefined) {
        target.fp = event.data.fp_after;
        target.ep = event.data.ep_after;
      }
    } else if (event.type === "potion_drink") {
      const drinker = fighters[event.actor];
      if (drinker !== undefined) {
        drinker.ep = event.data.ep_after;
        drinker.fp = event.data.fp_after;
        const cured = Array.isArray(event.data.cured) ? event.data.cured : [];
        drinker.disabled = drinker.disabled.filter(
          (entry) => !(entry.kind === "paralysed" && cured.includes(entry.part)),
        );
        if (cured.includes("weapon_arm") || cured.includes("head")) {
          drinker.conscious = true;
        }
        const curedStatuses = Array.isArray(event.data.cured_statuses)
          ? event.data.cured_statuses
          : [];
        if (curedStatuses.length > 0) {
          drinker.status_effects = drinker.status_effects.filter(
            (status) => !curedStatuses.includes(status),
          );
        }
        drinker.potions[event.data.tier] = event.data.remaining;
      }
    } else if (event.type === "aid") {
      for (const entry of Array.isArray(event.data?.heals) ? event.data.heals : []) {
        if (
          entry === null ||
          typeof entry !== "object" ||
          typeof entry.fighter !== "string" ||
          !Number.isInteger(entry.fp_after)
        ) {
          continue;
        }
        const healed = fighters[entry.fighter];
        if (healed !== undefined) {
          healed.fp = entry.fp_after;
        }
      }
    } else if (event.type === "power_use") {
      const user =
        event.actor === null || event.actor === undefined ? undefined : fighters[event.actor];
      if (user !== undefined) {
        applyPowerPools(user, event);
      }
      const data = event.data ?? {};
      let affected;
      if (Object.hasOwn(data, "affected")) {
        affected = Array.isArray(data.affected)
          ? data.affected.filter((id) => typeof id === "string" && id !== "")
          : [];
      } else if (data.phase !== "end") {
        const targetData =
          typeof data.target === "string" && data.target !== "" ? data.target : null;
        const fallback = targetData ?? event.target ?? event.actor;
        affected =
          typeof fallback === "string" && fallback !== "" ? [fallback] : [];
      } else {
        affected = [];
      }
      for (const id of affected) {
        const target = fighters[id];
        if (target !== undefined) {
          applyPowerActive(target, event, event.actor);
        }
      }
      const healed = typeof data.target === "string" ? fighters[data.target] : undefined;
      if (healed !== undefined) {
        applyHealing(healed, data);
      }
    } else if (
      event.type === "meditate" ||
      event.type === "pray" ||
      event.type === "psi_shield"
    ) {
      const user =
        event.actor === null || event.actor === undefined ? undefined : fighters[event.actor];
      if (user !== undefined) {
        applyPoolEvent(user, event);
      }
    } else if (event.type === "gather_fire") {
      const user =
        event.actor === null || event.actor === undefined ? undefined : fighters[event.actor];
      if (user !== undefined) {
        applyGatherFire(user, event);
      }
    } else if (event.type === "cast_start") {
      const user =
        event.actor === null || event.actor === undefined ? undefined : fighters[event.actor];
      const data = event.data ?? {};
      if (user !== undefined && typeof data.power === "string" && data.power !== "") {
        user.powerPending = {
          id: data.power,
          name:
            typeof data.name === "string" && data.name !== "" ? data.name : data.power,
        };
      }
    } else if (event.type === "cast_broken") {
      const user =
        event.actor === null || event.actor === undefined ? undefined : fighters[event.actor];
      if (user !== undefined) {
        user.powerPending = null;
      }
    } else if (event.type === "magic_damage" || event.type === "hazard_damage") {
      const id = event.target ?? event.actor;
      const target = id === null || id === undefined ? undefined : fighters[id];
      if (target !== undefined) {
        applyMagicDamage(target, event.data ?? {});
        if (Number.isInteger(event.data?.mana_after)) {
          target.powerPools.mana = event.data.mana_after;
        }
      }
    } else if (event.type === "hazard_start") {
      const entry = hazardEntry(event.data ?? {});
      if (entry !== null) {
        hazards = [...hazards.filter((hazard) => hazard.id !== entry.id), entry];
      }
    } else if (event.type === "hazard_end") {
      const data = event.data ?? {};
      const id = typeof data.id === "string" ? data.id : null;
      if (id !== null) {
        hazards = hazards.filter((hazard) => hazard.id !== id);
      }
    } else if (event.type === "interact" && Array.isArray(event.data?.cells)) {
      pits = [...pits, ...event.data.cells.map((cell) => [cell[0], cell[1]])];
    } else if (event.type === "trap_fall") {
      const target = fighters[event.actor];
      if (target !== undefined) {
        target.fallen = true;
        target.conscious = false;
      }
    } else if (event.type === "state_change") {
      const id = event.actor ?? event.target;
      const target = id === null || id === undefined ? undefined : fighters[id];
      if (target !== undefined) {
        const state = event.data.state;
        target.wasDown =
          state === "dead" && retained !== undefined
            ? retained
            : !target.alive || !target.conscious;
        if (state === "dead") {
          target.alive = false;
          target.conscious = false;
          target.uncontrolled = false;
        } else if (state === "conscious") {
          target.conscious = true;
          target.wasDown = false;
        } else if (isDowningEvent(event)) {
          target.conscious = false;
          target.uncontrolled = false;
        }
        const part = typeof event.data.part === "string" ? event.data.part : null;
        if (
          state === "severed" &&
          part !== null &&
          !target.disabled.some((entry) => entry.part === part && entry.kind === "severed")
        ) {
          target.disabled = [
            ...target.disabled.filter((entry) => entry.part !== part),
            { part, kind: "severed" },
          ];
        }
        if (
          state === "paralysed" &&
          part !== null &&
          !target.disabled.some(
            (entry) => entry.part === part && (entry.kind === "paralysed" || entry.kind === "severed"),
          )
        ) {
          target.disabled = [...target.disabled, { part, kind: "paralysed" }];
        }
        if (
          (state === "paralysed" || state === "severed") &&
          event.data.part === "off_arm"
        ) {
          target.offHand = null;
          target.stance = "base";
          target.defenceWeapon = null;
        }
      }
    }
    if (event.type === "status") {
      const target = fighters[event.target];
      if (target !== undefined && !target.status_effects.includes(event.data.status)) {
        target.status_effects = [...target.status_effects, event.data.status];
      }
    }
    applyCharge(fighters, event);
    if (event.type === "charge_start" || event.type === "charge_broken") {
      log.push(chargeLogText(event, nameOf));
    } else if (event.text !== "") {
      log.push(event.text ?? "");
    }
  }

  function seek(target) {
    const bounded = Math.max(-1, Math.min(events.length - 1, target));
    reset();
    applySync();
    for (let step = 0; step <= bounded; step += 1) {
      apply(events[step], step > 0 ? events[step - 1] : null);
      index = step;
      applySync();
    }
  }

  function transitionTarget(event) {
    if (event?.type === "silent_kill" && typeof event.target === "string") {
      return event.target;
    }
    if (event?.type !== "state_change") {
      return null;
    }
    const id = event.actor ?? event.target;
    return typeof id === "string" ? id : null;
  }

  function pendingTransitions() {
    const ids = new Set();
    for (let step = index + 1; step < events.length; step += 1) {
      const id = transitionTarget(events[step]);
      if (id !== null) {
        ids.add(id);
      }
    }
    return ids;
  }

  function state() {
    const current = index >= 0 ? events[index] : (playedBefore.at(-1) ?? events[0]);
    const round = current === undefined ? 1 : current.round;
    const snapshot = {};
    for (const [id, fighter] of Object.entries(fighters)) {
      snapshot[id] = {
        ...fighter,
        disabled: fighter.disabled.map((entry) => ({ part: entry.part, kind: entry.kind })),
        pos: copyPosition(fighter.pos),
        ammo: { ...fighter.ammo },
        status_effects: [...fighter.status_effects],
        potions: { ...fighter.potions },
        motion: copyMotion(fighter.motion),
        powerPools: { ...fighter.powerPools },
        powerActive: fighter.powerActive.map((entry) =>
          entry !== null && typeof entry === "object" ? { ...entry } : entry,
        ),
        powerPending:
          fighter.powerPending !== null && typeof fighter.powerPending === "object"
            ? { ...fighter.powerPending }
            : null,
        announced: copyAnnouncements(fighter.announced),
      };
    }
    return {
      index,
      syncRevision,
      round,
      pass,
      actor,
      fighters: snapshot,
      hazards: hazards.map((hazard) => ({
        ...hazard,
        cells: hazard.cells.map((cell) => [cell[0], cell[1]]),
      })),
      pits: pits.map((cell) => [cell[0], cell[1]]),
      initiative: tracker.snapshot(fighters, { pass }),
      log: [...log],
      lastEvent: index >= 0 ? events[index] : null,
      previousEvent: index > 0 ? events[index - 1] : null,
      nextEvent: index >= 0 && index < events.length - 1 ? events[index + 1] : null,
    };
  }

  function step() {
    if (index >= events.length - 1) {
      return false;
    }
    index += 1;
    apply(events[index], index > 0 ? events[index - 1] : null);
    applySync();
    return true;
  }

  function stepBack() {
    if (index < 0) {
      return false;
    }
    seek(index - 1);
    return true;
  }

  function done() {
    return index >= events.length - 1;
  }

  function expectArrivals(batch) {
    for (const event of batch) {
      if (!ARRIVAL_EVENTS.has(event?.type) || !Array.isArray(event.data?.members)) {
        continue;
      }
      for (const id of event.data.members) {
        arrivals.add(id);
        if (fighters[id] !== undefined) {
          fighters[id].absent = true;
        }
      }
    }
  }

  function append(newEvents) {
    events.push(...newEvents);
    expectArrivals(newEvents);
  }

  function rebaseFighters(list) {
    if (!Array.isArray(list)) {
      return;
    }
    const liveById = new Map();
    for (const fighter of list) {
      if (
        fighter !== null &&
        typeof fighter === "object" &&
        typeof fighter.id === "string"
      ) {
        liveById.set(fighter.id, fighter);
      }
    }
    baseFighters = baseFighters.map((fighter) => {
      const live = liveById.get(fighter.id);
      if (live === undefined) {
        return fighter;
      }
      return {
        ...fighter,
        ...(Array.isArray(live.position) ? { position: copyPosition(live.position) } : {}),
        ...(live.facing !== undefined ? { facing: live.facing } : {}),
        ...(live.alive !== undefined ? { alive: live.alive } : {}),
        ...(live.conscious !== undefined ? { conscious: live.conscious } : {}),
        ...(live.posture !== undefined ? { posture: live.posture } : {}),
      };
    });
    for (const [id, live] of liveById) {
      const current = fighters[id];
      if (current === undefined) {
        continue;
      }
      if (Array.isArray(live.position)) {
        current.pos = copyPosition(live.position);
      }
      if (live.facing !== undefined) {
        current.facing = live.facing;
      }
      if (live.alive !== undefined) {
        current.alive = live.alive;
      }
      if (live.conscious !== undefined) {
        current.conscious = live.conscious;
      }
      if (live.posture !== undefined) {
        current.posture = live.posture;
      }
      current.motion = null;
      current.wasDown = current.alive === false || current.conscious === false;
    }
  }

  expectArrivals(events);
  reset();

  function eventAt(index) {
    return Number.isInteger(index) ? (events[index] ?? null) : null;
  }

  return {
    state,
    step,
    eventAt,
    stepBack,
    seek,
    done,
    append,
    sync,
    pendingTransitions,
    rebaseFighters,
    addFighters,
  };
}
