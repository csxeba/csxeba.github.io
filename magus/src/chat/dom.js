let sequence = 0;

export function el(tag, attrs = {}, text = null) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (key === "className") {
      node.className = value;
    } else if (value !== null && value !== undefined) {
      node.setAttribute(key, String(value));
    }
  }
  if (text !== null) {
    node.textContent = text;
  }
  return node;
}

export function nextId(prefix = "field") {
  sequence += 1;
  return `${prefix}-${sequence}`;
}

export function button(label, onClick, className = "btn btn-sm") {
  const node = el("button", { type: "button", className }, label);
  if (onClick) {
    node.addEventListener("click", onClick);
  }
  return node;
}
