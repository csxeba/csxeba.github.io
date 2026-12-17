import { formatRollCard } from "./roll-feed-model.js";

const MAX_CARDS = 3;
const SCRAMBLE_MS = 380;
const CARD_LIFETIME_MS = 4200;
const LEAVE_MS = 300;
const BATCH_STAGGER_MS = 140;

function prefersReducedMotion() {
  return Boolean(
    typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches,
  );
}

function randomDie(max) {
  const bound = Math.max(1, Number.isFinite(max) ? max : 1);
  return 1 + Math.floor(Math.random() * bound);
}

function formatDieValue(value, card) {
  if (value === null || value === undefined) return "";
  if (card.dieLabel === "k100") {
    return value < 10 ? `0${value}` : String(value);
  }
  return String(value);
}

function cancelCard(state) {
  for (const id of state.timers) clearTimeout(id);
  state.timers.clear();
  for (const id of state.frames) cancelAnimationFrame(id);
  state.frames.clear();
}

function scheduleCardTimer(state, fn, ms) {
  const id = setTimeout(() => {
    state.timers.delete(id);
    fn();
  }, ms);
  state.timers.add(id);
  return id;
}

function startDieAnimation(dieEl, card, state) {
  if (prefersReducedMotion()) {
    dieEl.textContent = formatDieValue(card.dieValue, card);
    dieEl.classList.add("is-settled");
    return;
  }
  dieEl.textContent = formatDieValue(randomDie(card.dieMax), card);
  const startTime = performance.now();
  let frameId = 0;
  const tick = (now) => {
    state.frames.delete(frameId);
    if (now - startTime >= SCRAMBLE_MS) {
      dieEl.textContent = formatDieValue(card.dieValue, card);
      dieEl.classList.add("is-settled");
      return;
    }
    dieEl.textContent = formatDieValue(randomDie(card.dieMax), card);
    frameId = requestAnimationFrame(tick);
    state.frames.add(frameId);
  };
  frameId = requestAnimationFrame(tick);
  state.frames.add(frameId);
}

function buildKeList(card) {
  const list = document.createElement("div");
  list.className = "roll-ke-list";
  for (const entry of card.entries) {
    const row = document.createElement("div");
    row.className = entry.winner ? "roll-ke-row is-winner" : "roll-ke-row";
    row.textContent = `${entry.name}: KÉ ${entry.base} + k10(${entry.roll}) = ${entry.total}`;
    list.appendChild(row);
  }
  return list;
}

function buildCardElement(card) {
  const el = document.createElement("div");
  el.className = `roll-card is-${card.kind} is-${card.tone}`;

  const head = document.createElement("div");
  head.className = "roll-card-head";

  const badge = document.createElement("span");
  badge.className = "roll-badge";
  badge.textContent = card.badge;

  const die = document.createElement("span");
  die.className = "roll-die";

  const title = document.createElement("span");
  title.className = "roll-title";
  title.textContent = card.title;

  head.append(badge, die, title);

  let body;
  if (card.kind === "ke") {
    body = buildKeList(card);
  } else {
    body = document.createElement("div");
    body.className = "roll-formula";
    body.textContent = card.formula;
  }

  const outcome = document.createElement("span");
  outcome.className = "roll-outcome";
  outcome.textContent = card.kind === "ke" ? card.summary : card.outcome;

  el.append(head, body, outcome);

  const state = { el, die, timers: new Set(), frames: new Set() };
  startDieAnimation(die, card, state);
  return state;
}

export function createRollFeed(container) {
  const root = document.createElement("div");
  root.className = "roll-feed";
  root.setAttribute("aria-live", "polite");
  root.setAttribute("aria-label", "Dobások");
  container.appendChild(root);

  const cards = [];
  const batchTimers = new Set();

  function removeCard(state) {
    cancelCard(state);
    const index = cards.indexOf(state);
    if (index >= 0) cards.splice(index, 1);
    state.el.remove();
  }

  function pushCard(card) {
    if (!card) return null;
    const state = buildCardElement(card);
    root.appendChild(state.el);
    cards.push(state);
    while (cards.length > MAX_CARDS) {
      removeCard(cards[0]);
    }
    scheduleCardTimer(state, () => state.el.classList.add("is-leaving"), CARD_LIFETIME_MS - LEAVE_MS);
    scheduleCardTimer(state, () => removeCard(state), CARD_LIFETIME_MS);
    return state.el;
  }

  function push(event, names) {
    return pushCard(formatRollCard(event, names));
  }

  function pushBatch(events, names) {
    if (!Array.isArray(events)) return;
    const batch = events
      .map((event) => formatRollCard(event, names))
      .filter((card) => card !== null);
    if (batch.length === 0) return;
    batch.forEach((card, index) => {
      if (index === 0) {
        pushCard(card);
        return;
      }
      const id = setTimeout(() => {
        batchTimers.delete(id);
        pushCard(card);
      }, index * BATCH_STAGGER_MS);
      batchTimers.add(id);
    });
  }

  function clear() {
    for (const id of batchTimers) clearTimeout(id);
    batchTimers.clear();
    for (const state of [...cards]) removeCard(state);
  }

  function dispose() {
    clear();
    root.remove();
  }

  return { push, pushBatch, clear, dispose };
}
