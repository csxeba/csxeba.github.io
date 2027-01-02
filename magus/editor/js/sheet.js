import { el, button, nextId } from './dom.js';

export function createSheetHost(parent = document.body) {
  return function sheet({ title, body, onCancel }) {
    const opener = document.activeElement;
    const titleId = nextId('sheet-title');
    const dialog = el('dialog', { className: 'sheet', 'aria-labelledby': titleId });
    const head = el('div', { className: 'sheet-head' });
    let closedByCaller = false;
    const close = () => {
      closedByCaller = true;
      if (dialog.open) dialog.close();
    };
    const cancel = () => {
      if (dialog.open) dialog.close();
    };
    const closeButton = button('✕', cancel, 'btn-icon');
    closeButton.setAttribute('aria-label', 'Bezárás');
    head.append(el('h2', { id: titleId }, title), closeButton);
    const content = el('div', { className: 'sheet-body' });
    content.append(body);
    dialog.append(head, content);
    dialog.addEventListener('close', () => {
      dialog.remove();
      if (opener?.isConnected) opener.focus();
      if (!closedByCaller) onCancel?.();
    });
    parent.append(dialog);
    dialog.showModal();
    content.querySelector('input, select, textarea, button')?.focus();
    return { close, cancel };
  };
}
