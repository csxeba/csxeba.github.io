const SUBTITLE_MS = 4000;
const EDGE_MARGIN = 8;
const ANCHOR_GAP = 12;
const MAX_WIDTH = 520;
const MIN_WIDTH = 160;
const OBSTACLE_SELECTORS = ["#ability-panel", "#log-card", ".camera-dock", ".scene-topbar"];

function nameOf(names, id) {
  if (names instanceof Map) {
    const value = names.get(id);
    return typeof value === "string" && value !== "" ? value : null;
  }
  if (names !== null && typeof names === "object") {
    const value = names[id];
    return typeof value === "string" && value !== "" ? value : null;
  }
  return null;
}

export function conversationSubtitleText(event, names = null) {
  const data = event?.data ?? {};
  const raw = typeof data.text === "string" ? data.text : "";
  const actor = typeof event?.actor === "string" && event.actor !== "" ? event.actor : null;
  const visible = data.visible !== false && actor !== null;
  const name = visible ? nameOf(names, actor) : null;
  if (name !== null) {
    return `${name}: „${raw}”`;
  }
  if (
    visible &&
    typeof event?.text === "string" &&
    event.text !== "" &&
    event.text !== `Egy hang: „${raw}”`
  ) {
    return event.text;
  }
  return `Egy hang: „${raw}”`;
}

export function formatConversationLine(event, context) {
  const data = event?.data ?? {};
  const raw = typeof data.text === "string" && data.text !== "" ? data.text : null;
  if (raw === null) {
    const fallback = typeof event?.text === "string" && event.text !== "" ? event.text : null;
    return fallback === null ? null : { text: fallback, tone: "neutral", actionLabel: null };
  }
  const actor = typeof event?.actor === "string" && event.actor !== "" ? event.actor : null;
  const hidden =
    actor !== null &&
    typeof context?.isHidden === "function" &&
    context.isHidden(actor) === true;
  const name =
    actor === null || data.visible === false || hidden
      ? null
      : typeof context?.nameOf === "function"
        ? context.nameOf(actor, null)
        : nameOf(context?.names, actor);
  if (
    name === null &&
    actor !== null &&
    !hidden &&
    data.visible !== false &&
    typeof event?.text === "string" &&
    event.text !== "" &&
    event.text !== `Egy hang: „${raw}”`
  ) {
    return { text: event.text, tone: "neutral", actionLabel: null };
  }
  const label = name ?? "Egy hang";
  return { text: `${label}: „${raw}”`, tone: "neutral", actionLabel: null };
}

function normalizeRect(rect) {
  if (rect === null || rect === undefined || typeof rect !== "object") {
    return null;
  }
  const left = Number(rect.left);
  const top = Number(rect.top);
  const right = Number.isFinite(Number(rect.right))
    ? Number(rect.right)
    : left + Number(rect.width);
  const bottom = Number.isFinite(Number(rect.bottom))
    ? Number(rect.bottom)
    : top + Number(rect.height);
  if (![left, top, right, bottom].every(Number.isFinite)) {
    return null;
  }
  if (right <= left || bottom <= top) {
    return null;
  }
  return { left, top, right, bottom };
}

function intersects(a, b, padding = 0) {
  return (
    a.left < b.right + padding &&
    a.right > b.left - padding &&
    a.top < b.bottom + padding &&
    a.bottom > b.top - padding
  );
}

function clamp(value, minimum, maximum) {
  if (maximum < minimum) {
    return minimum;
  }
  return Math.max(minimum, Math.min(maximum, value));
}

export function placeSubtitle({
  anchor,
  viewport,
  size,
  obstacles = [],
  margin = EDGE_MARGIN,
  gap = ANCHOR_GAP,
}) {
  const viewWidth = Math.max(1, Number(viewport?.width) || 0);
  const viewHeight = Math.max(1, Number(viewport?.height) || 0);
  const width = Math.max(1, Math.min(size?.width ?? 320, viewWidth - margin * 2));
  const height = Math.max(1, Math.min(size?.height ?? 40, viewHeight - margin * 2));
  const maxLeft = Math.max(margin, viewWidth - margin - width);
  const maxTop = Math.max(margin, viewHeight - margin - height);
  const rawX = Number.isFinite(anchor?.x) ? anchor.x : viewWidth / 2;
  const rawY = Number.isFinite(anchor?.y) ? anchor.y : viewHeight / 3;
  const desiredLeft = clamp(rawX - width / 2, margin, maxLeft);
  const desiredTop = clamp(rawY - gap - height, margin, maxTop);
  const rects = obstacles.map(normalizeRect).filter((rect) => rect !== null);
  const xCandidates = [
    desiredLeft,
    margin,
    clamp(viewWidth / 2 - width / 2, margin, maxLeft),
    maxLeft,
  ];
  const yCandidates = [
    desiredTop,
    clamp(rawY + gap, margin, maxTop),
    margin,
    maxTop,
    clamp(rawY - height / 2, margin, maxTop),
  ];
  for (const rect of rects) {
    xCandidates.push(clamp(rect.left - gap - width, margin, maxLeft));
    xCandidates.push(clamp(rect.right + gap, margin, maxLeft));
    yCandidates.push(clamp(rect.top - gap - height, margin, maxTop));
    yCandidates.push(clamp(rect.bottom + gap, margin, maxTop));
  }
  let best = null;
  for (const left of xCandidates) {
    for (const top of yCandidates) {
      const rect = { left, top, right: left + width, bottom: top + height };
      const overlaps = rects.some((obstacle) => intersects(rect, obstacle, 2));
      const distance =
        Math.abs(left - desiredLeft) + Math.abs(top - desiredTop) * 1.5;
      const score = (overlaps ? 1_000_000 : 0) + distance;
      if (best === null || score < best.score) {
        best = { left, top, score, overlaps };
      }
    }
  }
  const left = Math.round(best?.left ?? desiredLeft);
  const top = Math.round(best?.top ?? desiredTop);
  const result = { left, top, width: Math.round(width), height: Math.round(height) };
  const rendered = { left, top, right: left + width, bottom: top + height };
  return {
    ...result,
    overlaps: rects.some((obstacle) => intersects(rendered, obstacle, 0)),
  };
}

export function estimateSubtitleSize(text, viewport) {
  const viewWidth = Math.max(1, Number(viewport?.width) || 0);
  const viewHeight = Math.max(1, Number(viewport?.height) || 0);
  const width = Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, viewWidth - EDGE_MARGIN * 2));
  const small = viewHeight <= 480;
  const fontSize = small ? 12 : 14;
  const charWidth = fontSize * 0.58;
  const maxChars = Math.max(10, Math.floor((width - 22) / charWidth));
  const lineHeight = small ? 16 : 19;
  const lines = Math.max(1, Math.ceil(String(text ?? "").length / maxChars));
  const height = lines * lineHeight + (small ? 12 : 16);
  return { width, height };
}

function rectOf(node) {
  if (node === null || node === undefined || typeof node.getBoundingClientRect !== "function") {
    return null;
  }
  const rect = node.getBoundingClientRect();
  if (!rect || !(rect.width > 0) || !(rect.height > 0)) {
    return null;
  }
  return { left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom };
}

function collectObstacles(container) {
  const result = [];
  const query =
    typeof container?.querySelector === "function"
      ? (selector) => container.querySelector(selector)
      : () => null;
  for (const selector of OBSTACLE_SELECTORS) {
    const rect = rectOf(query(selector));
    if (rect !== null) {
      result.push(rect);
    }
  }
  return result;
}

export function createConversationSubtitle(
  container,
  {
    anchorFor = () => null,
    viewport = () => ({
      width: typeof window !== "undefined" ? window.innerWidth : 1280,
      height: typeof window !== "undefined" ? window.innerHeight : 720,
    }),
    obstacles = () => collectObstacles(container),
    duration = SUBTITLE_MS,
    schedule = (fn, ms) => setTimeout(fn, ms),
    cancel = (id) => clearTimeout(id),
  } = {},
) {
  const node = document.createElement("div");
  node.className = "conversation-subtitle";
  node.setAttribute("role", "status");
  node.setAttribute("aria-live", "polite");
  node.hidden = true;
  container.append(node);
  let timer = null;
  let current = null;
  let currentText = "";

  function clearTimer() {
    if (timer !== null) {
      cancel(timer);
      timer = null;
    }
  }

  function hide() {
    clearTimer();
    current = null;
    currentText = "";
    node.hidden = true;
  }

  function position() {
    if (current === null || node.hidden) {
      return;
    }
    const view = viewport();
    const maxWidth = Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, view.width - EDGE_MARGIN * 2));
    node.style.maxWidth = `${Math.round(maxWidth)}px`;
    const measuredWidth = Number(node.offsetWidth) || 0;
    const measuredHeight = Number(node.offsetHeight) || 0;
    const estimated = estimateSubtitleSize(currentText, view);
    const size =
      measuredWidth > 0 && measuredHeight > 0
        ? { width: measuredWidth, height: measuredHeight }
        : estimated;
    const anchor = anchorFor(current);
    const placement = placeSubtitle({
      anchor,
      viewport: view,
      size,
      obstacles: obstacles(),
    });
    node.style.left = `${placement.left}px`;
    node.style.top = `${placement.top}px`;
  }

  function show(event, names = null) {
    if (event === null || event === undefined || event.type !== "conversation_line") {
      return;
    }
    currentText = conversationSubtitleText(event, names);
    current = event;
    clearTimer();
    node.textContent = currentText;
    node.hidden = false;
    position();
    timer = schedule(() => {
      timer = null;
      current = null;
      currentText = "";
      node.hidden = true;
    }, duration);
  }

  return {
    element: node,
    show,
    hide,
    render() {
      position();
    },
  };
}
