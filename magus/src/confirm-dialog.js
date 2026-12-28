function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) {
    node.className = className;
  }
  if (text !== undefined) {
    node.textContent = text;
  }
  return node;
}

export function createConfirmDialog({
  container = null,
  className = "confirm-dialog",
  titleText = null,
  questionText = "",
  confirmText = "Rendben",
  cancelText = "Mégse",
  confirmClass = "confirm-dialog-confirm",
  cancelClass = "confirm-dialog-cancel",
  onConfirm = () => {},
  onCancel = () => {},
} = {}) {
  const panel = element("section", `mission-card mission-overlay ${className}`);
  panel.setAttribute("role", "alertdialog");
  panel.setAttribute("aria-modal", "true");
  if (titleText !== null && titleText !== "") {
    panel.append(element("h2", "mission-card-title", titleText));
  }
  const question = element("p", "exit-confirm-question", questionText);
  panel.append(question);
  const actions = element("div", "exit-confirm-actions confirm-dialog-actions");
  const confirm = element("button", confirmClass, confirmText);
  confirm.type = "button";
  const cancel = element("button", `confirm-dialog-stay ${cancelClass}`, cancelText);
  cancel.type = "button";
  let closed = false;
  function close() {
    if (closed) {
      return;
    }
    closed = true;
    if (typeof panel.remove === "function") {
      panel.remove();
      return;
    }
    if (panel.parent !== null && Array.isArray(panel.parent.children)) {
      panel.parent.children = panel.parent.children.filter((child) => child !== panel);
    }
  }
  confirm.addEventListener("click", () => {
    close();
    onConfirm();
  });
  cancel.addEventListener("click", () => {
    close();
    onCancel();
  });
  actions.append(confirm, cancel);
  panel.append(actions);
  if (container !== null && typeof container.append === "function") {
    container.append(panel);
  }
  return {
    element: panel,
    close,
    confirmButton: confirm,
    cancelButton: cancel,
  };
}

export function createConnectionLostDialog(container, { onContinue, onMissions } = {}) {
  return createConfirmDialog({
    container,
    className: "connection-lost",
    questionText:
      "Megszakadt a kapcsolat a játékkal. Az utolsó automatikus mentéstől folytathatod.",
    confirmText: "Folytatás",
    cancelText: "Küldetések",
    confirmClass: "connection-continue",
    cancelClass: "connection-missions",
    onConfirm: onContinue,
    onCancel: onMissions,
  });
}
