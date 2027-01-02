import { formatLogEvent } from "./combat-log-format.js";
import { createLogContext, namesFromFighters, weaponsFromFighters } from "./log-context.js";

const DIRECT_TYPES = new Set([
  "initiative",
  "surprise",
  "combat_end",
  "hazard_start",
  "hazard_end",
  "notice",
  "guard_alert",
  "search",
  "explore_blocked",
  "conversation_line",
]);

const MOVE_LABELS = new Set(["mozgás", "roham", "rohanás"]);

export function createCombatLog({ names = new Map(), weapons = new Map(), hidden = null, fighters = [] } = {}) {
  const context = createLogContext({
    names: namesFromFighters(fighters, names),
    weapons: weaponsFromFighters(fighters, weapons),
    hidden,
    fighters,
  });
  const blocks = [];
  let currentRound = null;
  let currentAction = null;
  let pendingRoundStart = null;
  let nextId = 1;
  let length = 0;
  let generation = 0;

  function itemId() {
    const id = nextId;
    nextId += 1;
    return id;
  }

  function closeRound() {
    currentRound = null;
    currentAction = null;
    pendingRoundStart = null;
  }

  function ensureRound(number) {
    if (currentRound !== null && currentRound.number === number && blocks.at(-1) === currentRound) {
      return currentRound;
    }
    const block = {
      kind: "round",
      id: itemId(),
      number,
      items: [],
    };
    blocks.push(block);
    currentRound = block;
    currentAction = null;
    return block;
  }

  function appendItem(container, item) {
    item.id = itemId();
    container.push(item);
    length += 1;
  }

  function actionFor(round, actor, actorName) {
    if (currentAction !== null) {
      return currentAction;
    }
    const action = {
      kind: "action",
      id: itemId(),
      actor,
      actorName: actorName ?? "Valaki",
      label: null,
      items: [],
    };
    round.items.push(action);
    currentAction = action;
    length += 1;
    return action;
  }

  function updateActionLabel(action, label) {
    if (typeof label !== "string" || label === "") {
      return false;
    }
    if (action.label === null) {
      action.label = label;
      return true;
    }
    if (MOVE_LABELS.has(action.label) && !MOVE_LABELS.has(label) && action.label !== label) {
      action.label = label;
      return true;
    }
    return false;
  }

  function appendLine(text, { tone = "neutral", kind = "narrative", withinRound = false } = {}) {
    if (typeof text !== "string" || text === "") {
      return false;
    }
    if (withinRound && currentRound !== null) {
      currentAction = null;
      appendItem(currentRound.items, {
        kind: "line",
        text,
        tone,
        type: null,
        actionLabel: null,
      });
      return true;
    }
    closeRound();
    blocks.push({ kind: "line", id: itemId(), text, tone, lineKind: kind });
    length += 1;
    return true;
  }

  function appendEvent(event, { hidden: hiddenIds } = {}) {
    if (event === null || event === undefined || typeof event !== "object") {
      return false;
    }
    if (hiddenIds !== undefined) {
      context.hidden = hiddenIds instanceof Set ? hiddenIds : new Set(hiddenIds ?? []);
    }
    if (event.type === "round_start") {
      currentAction = null;
      currentRound = null;
      pendingRoundStart = Number.isInteger(event.round) && event.round > 0 ? event.round : null;
      return false;
    }
    if (event.type === "action") {
      const formattedAction = formatLogEvent(event, context);
      if (formattedAction === null) {
        return false;
      }
      const roundNumber = Number.isInteger(event.round) && event.round > 0 ? event.round : pendingRoundStart;
      if (roundNumber === null || roundNumber === undefined) {
        return appendLine(formattedAction.text, { tone: formattedAction.tone, kind: "action" });
      }
      pendingRoundStart = null;
      const round = ensureRound(roundNumber);
      const action = {
        kind: "action",
        id: itemId(),
        actor: event.actor ?? null,
        actorName: context.nameOf(event.actor, "Valaki"),
        label: null,
        items: [],
      };
      round.items.push(action);
      currentAction = action;
      length += 1;
      return true;
    }
    const formatted = formatLogEvent(event, context);
    if (formatted === null) {
      return false;
    }
    const roundNumber =
      formatted.round !== null && formatted.round > 0
        ? formatted.round
        : pendingRoundStart !== null && pendingRoundStart > 0
          ? pendingRoundStart
          : null;
    if (roundNumber === null) {
      closeRound();
      blocks.push({ kind: "line", id: itemId(), text: formatted.text, tone: formatted.tone, lineKind: "narrative" });
      length += 1;
      return true;
    }
    pendingRoundStart = null;
    const round = ensureRound(roundNumber);
    const item = {
      kind: "line",
      text: formatted.text,
      tone: formatted.tone,
      type: formatted.type,
      actionLabel: formatted.actionLabel,
    };
    if (DIRECT_TYPES.has(event.type)) {
      currentAction = null;
      appendItem(round.items, item);
      return true;
    }
    if (currentAction === null) {
      const actorName =
        event.actor === null || event.actor === undefined
          ? null
          : context.nameOf(event.actor, null);
      if (actorName === null) {
        appendItem(round.items, item);
        return true;
      }
      const action = actionFor(round, event.actor ?? null, actorName);
      updateActionLabel(action, formatted.actionLabel);
      appendItem(action.items, item);
      return true;
    }
    updateActionLabel(currentAction, formatted.actionLabel);
    appendItem(currentAction.items, item);
    return true;
  }

  function appendEvents(events, options = {}) {
    let changed = false;
    for (const event of Array.isArray(events) ? events : []) {
      if (appendEvent(event, options)) {
        changed = true;
      }
    }
    return changed;
  }

  function appendLines(lines) {
    let changed = false;
    for (const line of Array.isArray(lines) ? lines : []) {
      const text = typeof line === "string" ? line : line?.text;
      if (appendLine(text, { tone: "neutral", kind: "saved" })) {
        changed = true;
      }
    }
    return changed;
  }

  function setContext({ names: newNames, weapons: newWeapons, hidden: newHidden, fighters: newFighters } = {}) {
    if (newNames instanceof Map) {
      for (const [id, name] of newNames) {
        if (typeof id === "string" && typeof name === "string") {
          context.names.set(id, name);
        }
      }
    } else if (newNames && typeof newNames === "object") {
      for (const [id, name] of Object.entries(newNames)) {
        if (typeof name === "string") {
          context.names.set(id, name);
        }
      }
    }
    if (newWeapons instanceof Map) {
      for (const [id, name] of newWeapons) {
        if (typeof id === "string" && typeof name === "string") {
          context.weapons.set(id, name);
        }
      }
    } else if (newWeapons && typeof newWeapons === "object") {
      for (const [id, name] of Object.entries(newWeapons)) {
        if (typeof name === "string") {
          context.weapons.set(id, name);
        }
      }
    }
    if (newHidden !== undefined) {
      context.hidden = newHidden instanceof Set ? newHidden : new Set(newHidden ?? []);
    }
    if (Array.isArray(newFighters)) {
      context.fighters = newFighters;
    }
  }

  function clear() {
    blocks.length = 0;
    closeRound();
    length = 0;
    generation += 1;
  }

  return {
    blocks,
    get length() {
      return length;
    },
    get generation() {
      return generation;
    },
    get currentRoundNumber() {
      return pendingRoundStart ?? currentRound?.number ?? null;
    },
    get currentRoundBlockId() {
      return currentRound?.id ?? null;
    },
    appendEvent,
    appendEvents,
    appendLine,
    appendLines,
    setContext,
    clear,
  };
}
