let sequence = 0;

export function el(tag, attrs = {}, text = null) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'className') node.className = v;
    else if (v !== null && v !== undefined) node.setAttribute(k, String(v));
  }
  if (text !== null) node.textContent = text;
  return node;
}

export function nextId(prefix = 'field') {
  sequence += 1;
  return `${prefix}-${sequence}`;
}

export function makeField(label, input) {
  const field = el('div', { className: 'field' });
  const caption = el('label', {}, label);
  const control = input.matches('input, select, textarea') ? input : input.querySelector('input, select, textarea');
  if (control) {
    control.id ||= nextId();
    caption.htmlFor = control.id;
  }
  field.append(caption, input);
  return field;
}

export function button(label, onClick, className = 'btn btn-sm') {
  const node = el('button', { type: 'button', className }, label);
  if (onClick) node.addEventListener('click', onClick);
  return node;
}

export function placeholder(text) {
  const scroll = el('div', { className: 'pane-scroll' });
  scroll.append(el('p', { className: 'view-placeholder' }, text));
  return scroll;
}

export function lockBroken(store, docId, ...panes) {
  if (!store.isBroken(docId)) return null;
  for (const pane of panes) pane.inert = true;
  return el('p', { className: 'broken-banner', role: 'alert' }, `A(z) ${docId} fájl hibás a lemezen, a szerkesztése addig le van tiltva, amíg ki nem javítod.`);
}
