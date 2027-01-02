function createElement(tagName, className = "", text = "") {
  const node = document.createElement(tagName);
  if (className !== "") {
    node.className = className;
  }
  if (text !== "") {
    node.textContent = text;
  }
  return node;
}

function lineElement(item) {
  const node = createElement("li", "log-line", item.text ?? "");
  node.setAttribute("data-tone", item.tone ?? "neutral");
  return node;
}

export function createCombatLogView(container) {
  if (container === null || container === undefined) {
    return { render: () => {}, reset: () => {} };
  }
  let model = null;
  let generation = null;
  let renderedBlocks = 0;
  let currentRoundId = null;
  const roundNodes = new Map();
  const userOpened = new Set();
  let pendingScroll = false;

  function reset() {
    container.replaceChildren();
    model = null;
    generation = null;
    renderedBlocks = 0;
    currentRoundId = null;
    roundNodes.clear();
    userOpened.clear();
    pendingScroll = false;
  }

  function setRoundOpen(state, open) {
    state.open = open;
    if (typeof state.element.classList?.toggle === "function") {
      state.element.classList.toggle("is-collapsed", !open);
    }
    state.body.hidden = !open;
    state.toggle.setAttribute("aria-expanded", String(open));
    state.toggle.textContent = open ? `${state.block.number}. kör` : `${state.block.number}. kör (összecsukva)`;
  }

  function toggleRound(state) {
    if (state.block.id === currentRoundId) {
      setRoundOpen(state, true);
      return;
    }
    const next = !state.open;
    if (next) {
      userOpened.add(state.block.id);
    } else {
      userOpened.delete(state.block.id);
    }
    setRoundOpen(state, next);
  }

  function createRound(block) {
    const element = createElement("li", "log-round");
    element.setAttribute("data-round", String(block.number));
    const toggle = createElement("button", "log-round-toggle", `${block.number}. kör`);
    toggle.setAttribute("type", "button");
    toggle.setAttribute("aria-expanded", "true");
    const body = createElement("div", "log-round-body");
    element.append(toggle, body);
    const state = {
      block,
      element,
      toggle,
      body,
      renderedItems: 0,
      actionNodes: new Map(),
      open: true,
    };
    toggle.addEventListener("click", () => toggleRound(state));
    container.append(element);
    roundNodes.set(block.id, state);
    pendingScroll = true;
    return state;
  }

  function createActionNode(action) {
    const element = createElement("div", "log-action");
    const head = createElement("div", "log-action-head");
    const lines = createElement("ol", "log-action-lines");
    element.append(head, lines);
    return {
      action,
      element,
      head,
      lines,
      renderedItems: 0,
      label: null,
    };
  }

  function renderAction(node, action) {
    const label = action.label ?? "cselekszik";
    if (node.label !== label) {
      node.head.textContent = `${action.actorName ?? "Valaki"} · ${label}`;
      node.label = label;
    }
    const items = Array.isArray(action.items) ? action.items : [];
    if (node.renderedItems < items.length) {
      for (let index = node.renderedItems; index < items.length; index += 1) {
        node.lines.append(lineElement(items[index]));
      }
      node.renderedItems = items.length;
      pendingScroll = true;
    }
  }

  function processRound(state) {
    const block = state.block;
    const items = Array.isArray(block.items) ? block.items : [];
    const previous = items[state.renderedItems - 1];
    if (previous?.kind === "action") {
      renderAction(state.actionNodes.get(previous.id), previous);
    }
    for (let index = state.renderedItems; index < items.length; index += 1) {
      const entry = items[index];
      if (entry.kind === "action") {
        const node = createActionNode(entry);
        state.body.append(node.element);
        state.actionNodes.set(entry.id, node);
        renderAction(node, entry);
        continue;
      }
      state.body.append(lineElement(entry));
      pendingScroll = true;
    }
    state.renderedItems = items.length;
  }

  function applyCollapse() {
    for (const [id, state] of roundNodes) {
      if (id === currentRoundId) {
        setRoundOpen(state, true);
      } else {
        setRoundOpen(state, userOpened.has(id));
      }
    }
  }

  function activateRound(block) {
    if (currentRoundId === block.id) {
      return;
    }
    currentRoundId = block.id;
    applyCollapse();
  }

  function render(nextModel) {
    if (nextModel === null || nextModel === undefined) {
      reset();
      return;
    }
    if (nextModel !== model || nextModel.generation !== generation) {
      reset();
      model = nextModel;
      generation = nextModel.generation;
    }
    const blocks = Array.isArray(nextModel.blocks) ? nextModel.blocks : [];
    if (blocks.length < renderedBlocks) {
      reset();
      model = nextModel;
      generation = nextModel.generation;
    }
    pendingScroll = false;
    const openRound = roundNodes.get(currentRoundId);
    if (openRound !== undefined) {
      processRound(openRound);
    }
    for (let index = renderedBlocks; index < blocks.length; index += 1) {
      const block = blocks[index];
      if (block.kind === "round") {
        const state = createRound(block);
        processRound(state);
        activateRound(block);
      } else {
        container.append(lineElement(block));
        pendingScroll = true;
      }
    }
    renderedBlocks = blocks.length;
    if (pendingScroll) {
      container.scrollTop = container.scrollHeight;
    }
  }

  return { render, reset };
}
