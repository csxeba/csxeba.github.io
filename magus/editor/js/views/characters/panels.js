import { el } from '../../dom.js';
import { sheetSections } from './model.js';

const cache = new Map();
const SEVERITIES = { error: 'Hiba', warning: 'Figyelmeztetés', info: 'Megjegyzés' };

function table(sections) {
  const node = el('table', { className: 'ch-combat' });
  const head = el('tr');
  head.append(el('th'), ...sections.columns.map((label) => el('th', { scope: 'col' }, label)), el('th', { scope: 'col' }, 'Össz.'));
  node.append(head);
  for (const row of sections.rows) {
    const line = el('tr');
    line.append(el('th', { scope: 'row' }, row.label), ...row.parts.map((value) => el('td', {}, String(value))), el('td', { className: 'ch-total' }, String(row.total)));
    node.append(line);
  }
  return node;
}

function sheetNodes(sheet) {
  const { combat, groups } = sheetSections(sheet);
  const nodes = [el('p', { className: 'ch-muted' }, `${sheet.class_name ?? 'Kaszt nélkül'}, ${sheet.level}. szint`)];
  if (combat.rows.length) nodes.push(table(combat));
  for (const group of groups) {
    const list = el('dl', { className: 'ch-values' });
    for (const [label, value] of group.rows) list.append(el('dt', {}, label), el('dd', {}, String(value)));
    nodes.push(el('h4', { className: 'ch-sub' }, group.title), list);
  }
  return nodes;
}

export function createPanels(ctx, { onFinding, onKnown, onError }) {
  const { store } = ctx;
  const audit = el('section', { className: 'card ch-card', 'data-key': 'audit', 'aria-label': 'Következetesség' });
  const auditBody = el('div', { className: 'ch-findings' });
  audit.append(el('h3', { className: 'card-title' }, 'Következetesség'), el('p', { className: 'ch-muted' }, 'A figyelmeztetések nem akadályozzák a mentést.'), auditBody);
  const sheet = el('section', { className: 'card ch-card', 'data-key': 'sheet', 'aria-label': 'Karakterlap' });
  const sheetBody = el('div', { 'aria-live': 'polite' });
  sheet.append(el('h3', { className: 'card-title' }, 'Karakterlap (a motor számolja)'), sheetBody);
  let timer = null;
  let request = 0;
  let target = null;
  let shownSheet = null;
  let shownAudit = null;

  function report() {
    onKnown(shownSheet && !shownSheet.error ? shownSheet.value.powers?.known ?? [] : null);
    const findings = Array.isArray(shownAudit?.value) ? shownAudit.value : [];
    const error = shownSheet?.error ?? shownAudit?.error ?? findings.find((finding) => finding.severity === 'error')?.message ?? null;
    onError(error);
  }

  function showSheet(entry) {
    shownSheet = entry;
    if (!entry) sheetBody.replaceChildren(el('p', { className: 'ch-muted' }, 'Számolás…'));
    else if (entry.error) sheetBody.replaceChildren(el('p', { className: 'ch-problem' }, `A karakterlap most nem számolható ki: ${entry.error}`));
    else sheetBody.replaceChildren(...sheetNodes(entry.value));
    report();
  }

  function showAudit(entry) {
    shownAudit = entry;
    if (!entry) {
      auditBody.replaceChildren(el('p', { className: 'ch-muted' }, 'Ellenőrzés…'));
    } else if (entry.error) {
      auditBody.replaceChildren(el('p', { className: 'ch-problem' }, `Az ellenőrzés most nem futott le: ${entry.error}`));
    } else if (!entry.value.length) {
      auditBody.replaceChildren(el('p', { className: 'ch-muted' }, 'Nincs észrevétel.'));
    } else {
      auditBody.replaceChildren(...entry.value.map((finding, index) => {
        const item = el('button', { type: 'button', className: `ch-finding is-${finding.severity}`, 'data-key': `${finding.code}-${index}` });
        item.append(el('strong', {}, SEVERITIES[finding.severity] ?? finding.severity), el('span', {}, finding.message));
        item.addEventListener('click', () => onFinding(finding.path));
        return item;
      }));
    }
    report();
  }

  const keyOf = () => `${target.doc}\u0000${target.id}`;

  async function read(tool, pick) {
    try {
      return { value: pick(await store.run(tool, target)) };
    } catch (error) {
      return { error: error.message };
    }
  }

  async function load() {
    const current = (request += 1);
    const revision = store.state.revision;
    const key = keyOf();
    const sheetEntry = await read('character_sheet', (result) => result);
    if (current !== request) return;
    const auditEntry = await read('audit_character', (result) => result.findings);
    if (current !== request) return;
    if (store.state.revision !== revision) {
      schedule();
      return;
    }
    cache.set(key, { sheet: sheetEntry, audit: auditEntry });
    showSheet(sheetEntry);
    showAudit(auditEntry);
  }

  function schedule(wait = 400) {
    if (!target) return;
    clearTimeout(timer);
    timer = setTimeout(load, wait);
  }

  return {
    audit,
    sheet,
    show(doc, id) {
      target = { doc, id };
      request += 1;
      const known = cache.get(keyOf());
      shownSheet = null;
      shownAudit = null;
      showSheet(known?.sheet);
      showAudit(known?.audit);
      report();
      schedule(known ? 400 : 0);
    },
    repaint() {
      const known = target && cache.get(keyOf());
      if (known) showSheet(known.sheet);
    },
    schedule,
    dispose() {
      clearTimeout(timer);
      request += 1;
      target = null;
    }
  };
}
