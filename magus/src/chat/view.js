import { el, button, nextId } from "./dom.js";
import {
  CURRENT_LABEL,
  EFFORTS,
  HISTORY_BUSY,
  HISTORY_EMPTY,
  MODELS,
  STATUS_TEXT,
  applyEvent,
  canUndo,
  conversationItems,
  createChatModel,
  localCommand,
  parseBlocks,
  settleInput,
  turnSummary,
} from "./model.js";

const BOTTOM_MARGIN = 40;
const TOOL_MARKS = { run: "…", ok: "✓", fail: "✕" };
const CONNECT_SUMMARY = "Külső Claude Code csatlakoztatása";

function readStored(key) {
  try {
    return globalThis.localStorage?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

function writeStored(key, value) {
  try {
    globalThis.localStorage?.setItem(key, value);
  } catch {
    return;
  }
}

function appendSpans(parent, spans) {
  for (const span of spans) {
    if (span.kind === "code") {
      parent.append(el("code", {}, span.text));
    } else if (span.kind === "strong") {
      parent.append(el("strong", {}, span.text));
    } else {
      parent.append(document.createTextNode(span.text));
    }
  }
}

function renderText(source) {
  return parseBlocks(source).map((block) => {
    if (block.type === "pre") {
      return el("pre", {}, block.text);
    }
    if (block.type === "table") {
      const table = el("table", { className: "chat-table" });
      const head = el("thead");
      const headRow = el("tr");
      for (const spans of block.head) {
        const cell = el("th");
        appendSpans(cell, spans);
        headRow.append(cell);
      }
      head.append(headRow);
      const body = el("tbody");
      for (const row of block.rows) {
        const rowNode = el("tr");
        for (const spans of row) {
          const cell = el("td");
          appendSpans(cell, spans);
          rowNode.append(cell);
        }
        body.append(rowNode);
      }
      table.append(head, body);
      const wrapper = el("div", { className: "chat-table-wrap" });
      wrapper.append(table);
      return wrapper;
    }
    const node = el(block.type, {});
    if (block.type === "p") {
      appendSpans(node, block.spans);
    } else {
      for (const spans of block.items) {
        const item = el("li");
        appendSpans(item, spans);
        node.append(item);
      }
    }
    return node;
  });
}

export function createChatView(options = {}) {
  const send = typeof options.send === "function" ? options.send : () => {};
  const online = typeof options.online === "function" ? options.online : () => true;
  const toast =
    typeof options.toast === "function"
      ? options.toast
      : () => {};
  const context =
    typeof options.context === "function" ? options.context : () => ({});
  const chipText = typeof options.chip === "function" ? options.chip : () => "";
  const undo = typeof options.undo === "function" ? options.undo : null;
  const turnText =
    typeof options.turnSummary === "function" ? options.turnSummary : turnSummary;
  const storagePrefix =
    typeof options.storagePrefix === "string" && options.storagePrefix !== ""
      ? options.storagePrefix
      : "magus-chat";
  const modelKey = `${storagePrefix}-model`;
  const effortKey = `${storagePrefix}-effort`;
  const endpoints = options.endpoints ?? {};
  const startCommand = options.startCommand ?? "chat_reset";
  const placeholder = options.placeholder ?? "Mit szeretnél? Enter küld, Shift+Enter új sor.";
  const connectText = typeof options.connectText === "string" ? options.connectText : "";
  const offlineText =
    typeof options.offlineText === "string" && options.offlineText !== ""
      ? options.offlineText
      : "Nincs kapcsolat a szerverrel.";

  const model = createChatModel();
  const nodes = [];

  const element = el("aside", { className: "chat-panel", "aria-label": "Claude panel" });
  const head = el("div", { className: "pane-bar chat-head" });
  const historyId = nextId("chat-history");
  const earlier = button("Korábbiak", () => toggleHistory(), "btn btn-sm");
  earlier.setAttribute("aria-expanded", "false");
  earlier.setAttribute("aria-controls", historyId);
  const fresh = button("Új beszélgetés", () => {
    if (!model.items.length) {
      return;
    }
    if (typeof startCommand === "function") {
      startCommand();
      return;
    }
    if (typeof startCommand === "string") {
      send({ type: startCommand });
      return;
    }
    if (startCommand !== null && typeof startCommand === "object") {
      send(startCommand);
    }
  });
  head.append(el("h2", {}, "Claude"), earlier, fresh);

  const picker = el("select", { className: "chat-model", "aria-label": "Claude modell" });
  for (const choice of MODELS) {
    picker.append(el("option", { value: choice.value }, choice.label));
  }
  const storedModel = readStored(modelKey);
  picker.value = MODELS.some((choice) => choice.value === storedModel) ? storedModel : "sonnet";
  picker.addEventListener("change", () => writeStored(modelKey, picker.value));

  const effort = el("select", {
    className: "chat-effort",
    "aria-label": "Claude gondolkodási szintje",
    title:
      "Gondolkodási szint: magasabban alaposabb, de lassabb, és többet használ az előfizetésedből.",
  });
  for (const choice of EFFORTS) {
    effort.append(el("option", { value: choice.value }, choice.label));
  }
  const storedEffort = readStored(effortKey);
  effort.value = EFFORTS.some((choice) => choice.value === storedEffort) ? storedEffort : "medium";
  effort.addEventListener("change", () => writeStored(effortKey, effort.value));

  const log = el("div", {
    className: "pane-scroll chat-log",
    role: "log",
    "aria-live": "polite",
    "aria-label": "Beszélgetés",
  });
  const history = el("div", {
    className: "pane-scroll chat-history",
    id: historyId,
    role: "region",
    "aria-label": "Korábbi beszélgetések",
  });
  history.hidden = true;
  let historyOpen = false;
  let historyRequest = 0;
  const status = el("p", { className: "chat-status", role: "status" });
  let following = true;
  const follow = () => {
    if (following) {
      log.scrollTop = log.scrollHeight;
    }
  };
  log.addEventListener("scroll", () => {
    following = log.scrollHeight - log.scrollTop - log.clientHeight < BOTTOM_MARGIN;
  });
  if (typeof ResizeObserver === "function") {
    new ResizeObserver(follow).observe(log);
  }

  const waiting = el("p", { className: "chat-pending" });
  waiting.hidden = true;
  let pending = null;

  const composer = el("form", { className: "chat-composer" });
  const chip = el("p", { className: "chat-chip" });
  const input = el("textarea", {
    id: nextId("chat"),
    rows: "3",
    placeholder,
    "aria-label": "Üzenet Claude-nak",
  });
  const sendButton = el("button", { type: "submit", className: "btn btn-sm btn-primary" }, "Küldés");
  const stop = button("Leállítás", () => send({ type: "chat_stop" }), "btn btn-sm btn-danger");
  stop.hidden = true;
  const row = el("div", { className: "chat-actions" });
  const pickers = el("div", { className: "chat-pickers" });
  pickers.append(picker, effort);
  row.append(pickers, stop, sendButton);
  composer.append(chip, input, row);

  const connect = el("details", { className: "chat-connect" });
  const command = el("pre", { className: "chat-command", "data-capture-exclude": "" });
  command.hidden = true;
  const copy = button("Másolás", async () => {
    try {
      await globalThis.navigator.clipboard.writeText(command.textContent);
      toast("A parancs a vágólapon van.", "ok");
    } catch {
      toast("A másolás nem sikerült, jelöld ki kézzel.", "err");
    }
  });
  copy.hidden = true;
  const reveal = button("Parancs megjelenítése", async () => {
    try {
      const response = await fetch(endpoints.connect, {
        cache: "no-store",
        credentials: "same-origin",
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error ?? `HTTP ${response.status}`);
      }
      command.textContent = data.command;
      command.hidden = false;
      copy.hidden = false;
      reveal.hidden = true;
    } catch (error) {
      toast(error.message, "err");
    }
  });
  connect.append(
    el("summary", {}, CONNECT_SUMMARY),
    ...(connectText !== "" ? [el("p", {}, connectText)] : []),
    reveal,
    copy,
    command,
  );

  element.append(head, log, history, waiting, status, composer, connect);

  function showHistory(open) {
    historyOpen = open;
    history.hidden = !open;
    log.hidden = open;
    earlier.setAttribute("aria-expanded", String(open));
  }

  function closeHistory(focus = false) {
    if (!historyOpen) {
      return;
    }
    showHistory(false);
    if (focus) {
      earlier.focus();
    }
  }

  function renderHistory(entries) {
    const busy = model.status !== "idle";
    const children = [];
    if (busy) {
      children.push(el("p", { className: "chat-history-busy" }, HISTORY_BUSY));
    }
    if (!entries.length) {
      children.push(el("p", { className: "chat-history-empty" }, HISTORY_EMPTY));
    } else {
      for (const entry of entries) {
        const item = button(
          "",
          () => {
            send({ type: "chat_open", id: entry.id });
            closeHistory();
          },
          "chat-history-item",
        );
        item.disabled = busy;
        if (entry.current) {
          item.setAttribute("aria-current", "true");
        }
        item.append(el("span", { className: "chat-history-title" }, entry.title));
        if (entry.current) {
          item.append(el("span", { className: "chat-history-current" }, CURRENT_LABEL));
        }
        item.append(el("span", { className: "chat-history-date" }, entry.date));
        children.push(item);
      }
    }
    history.replaceChildren(...children);
  }

  async function loadHistory() {
    if (!online()) {
      toast(offlineText, "err");
      return;
    }
    const request = ++historyRequest;
    try {
      const response = await fetch(endpoints.conversations, {
        cache: "no-store",
        credentials: "same-origin",
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error ?? `HTTP ${response.status}`);
      }
      if (request !== historyRequest) {
        return;
      }
      renderHistory(conversationItems(data.conversations));
      showHistory(true);
    } catch (error) {
      if (request === historyRequest) {
        toast(error.message, "err");
      }
    }
  }

  function toggleHistory() {
    if (historyOpen) {
      historyRequest += 1;
      closeHistory(true);
      return;
    }
    loadHistory();
  }

  if (typeof document.addEventListener === "function") {
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && historyOpen) {
        event.preventDefault();
        closeHistory(true);
      }
    });
  }

  function updateChip() {
    chip.textContent = chipText() ?? "";
  }

  function renderItem(item) {
    if (item.type === "user") {
      return el("div", { className: "chat-msg is-user" }, item.text);
    }
    if (item.type === "assistant") {
      const node = el("div", { className: "chat-msg is-assistant" });
      node.append(...renderText(item.text));
      return node;
    }
    if (item.type === "tool") {
      const node = el("div", { className: `chat-tool is-${item.status}` });
      node.append(
        el("span", { className: "chat-tool-mark", "aria-hidden": "true" }, TOOL_MARKS[item.status]),
        el("span", { className: "chat-tool-label" }, item.label),
        el("span", { className: "chat-tool-summary" }, item.error ?? item.summary),
      );
      return node;
    }
    if (item.type === "turn") {
      const node = el("div", { className: "chat-turn" });
      node.append(el("span", {}, turnText(item)));
      if (undo !== null && canUndo(item)) {
        const undoButton = button("Visszavonás", async () => {
          undoButton.disabled = true;
          try {
            await undo(item.group);
          } catch (error) {
            undoButton.disabled = false;
            toast(error.message, "err");
          }
        });
        node.append(undoButton);
      }
      return node;
    }
    return el("div", { className: `chat-note is-${item.type}` }, item.text);
  }

  function replace(index) {
    const node = renderItem(model.items[index]);
    nodes[index].replaceWith(node);
    nodes[index] = node;
  }

  function refreshStatus() {
    const busy = model.status !== "idle";
    status.textContent = STATUS_TEXT[model.status] ?? "";
    stop.hidden = !busy;
    log.setAttribute("aria-busy", String(busy));
  }

  function onMessage(message) {
    if (historyOpen && (message.event.kind === "snapshot" || message.event.kind === "reset")) {
      closeHistory();
    }
    const change = applyEvent(model, message.event);
    if (change.type === "all") {
      nodes.length = 0;
      nodes.push(...model.items.map(renderItem));
      log.replaceChildren(...nodes);
    } else if (change.type === "add") {
      nodes.push(renderItem(model.items[change.index]));
      log.append(nodes.at(-1));
    } else if (change.type === "update") {
      replace(change.index);
    }
    refreshStatus();
    waiting.hidden = !model.queued;
    waiting.textContent = model.queued ? `Várakozik: ${model.queued}` : "";
    if (message.event.kind === "snapshot") {
      pending = null;
    }
    const settled = settleInput({ pending, value: input.value }, message.event);
    pending = settled.pending;
    if (input.value !== settled.value) {
      input.value = settled.value;
    }
    if (message.event.kind === "user") {
      following = true;
    }
    updateChip();
    follow();
  }

  function submit() {
    const text = input.value.trim();
    if (!text) {
      return;
    }
    const local = localCommand(text);
    if (local) {
      if (local.kind === "history") {
        input.value = "";
        loadHistory();
        return;
      }
      if (local.error) {
        toast(local.error, "err");
        return;
      }
      const choices = local.kind === "model" ? MODELS : EFFORTS;
      const label = choices.find((choice) => choice.value === local.value)?.label ?? local.value;
      if (local.kind === "model") {
        picker.value = local.value;
        writeStored(modelKey, picker.value);
        toast(`Modell: ${label}`, "ok");
      } else {
        effort.value = local.value;
        writeStored(effortKey, effort.value);
        toast(`Gondolkodási szint: ${label}`, "ok");
      }
      input.value = "";
      return;
    }
    if (text === pending) {
      return;
    }
    if (!online()) {
      toast(offlineText, "err");
      return;
    }
    closeHistory();
    send({ type: "context", context: context() });
    pending = text;
    send({ type: "chat_send", text, model: picker.value, effort: effort.value });
  }

  composer.addEventListener("submit", (event) => {
    event.preventDefault();
    submit();
  });
  input.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      submit();
    }
  });
  input.addEventListener("focus", updateChip);
  const later = () => setTimeout(updateChip, 0);
  if (typeof document.addEventListener === "function") {
    document.addEventListener("click", later);
    document.addEventListener("keyup", later);
  }
  updateChip();

  return {
    element,
    onMessage,
    refreshChip: updateChip,
  };
}
