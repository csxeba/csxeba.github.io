import { el, makeField } from './dom.js';
import { buildScopeTree, slugify } from './scopes.js';

const KINDS = {
  mission: {
    label: 'Küldetés',
    tool: 'create_mission',
    templates: [['egy-szoba', 'Egy szoba'], ['hub', 'Hub'], ['ures', 'Üres']]
  },
  campaign: {
    label: 'Kampány',
    tool: 'create_campaign',
    templates: [['ket-kuldetes', 'Két küldetés'], ['ures', 'Üres']]
  }
};

function option(value, label) {
  return el('option', { value }, label);
}

export function openNewDialog(ctx, onCreated) {
  const { store } = ctx;
  const form = el('form', { className: 'new-form' });
  const kind = el('select');
  for (const [value, entry] of Object.entries(KINDS)) kind.append(option(value, entry.label));
  const title = el('input', { type: 'text', required: '' });
  const id = el('input', { type: 'text', required: '', pattern: '[a-z0-9][a-z0-9_\\-]*' });
  const template = el('select');
  const campaign = el('select');
  campaign.append(option('', 'Önálló küldetés'));
  for (const node of buildScopeTree(store.docs()).campaigns) {
    campaign.append(option(node.scope.split('/').pop(), node.title));
  }
  if (store.state.scope?.startsWith('campaigns/')) campaign.value = store.state.scope.split('/')[1];
  const error = el('p', { className: 'form-error', role: 'alert' });
  const submit = el('button', { type: 'submit', className: 'btn btn-brass' }, 'Létrehozás');
  const campaignField = makeField('Kampány', campaign);
  form.append(
    makeField('Mit hozol létre?', kind),
    makeField('Cím', title),
    makeField('Azonosító (a mappa neve)', id),
    makeField('Sablon', template),
    campaignField,
    error,
    submit
  );

  let edited = false;
  const syncKind = () => {
    template.replaceChildren(...KINDS[kind.value].templates.map(([value, label]) => option(value, label)));
    campaignField.hidden = kind.value !== 'mission';
  };
  kind.addEventListener('change', syncKind);
  title.addEventListener('input', () => {
    if (!edited) id.value = slugify(title.value);
  });
  id.addEventListener('input', () => {
    edited = id.value !== '';
  });
  syncKind();

  const handle = ctx.sheet({ title: 'Új…', body: form });
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    error.textContent = '';
    submit.disabled = true;
    const entry = KINDS[kind.value];
    const args = { id: id.value.trim(), title: title.value.trim(), template: template.value };
    let scope = `campaigns/${args.id}`;
    if (kind.value === 'mission') {
      args.campaign = campaign.value || null;
      scope = args.campaign ? `campaigns/${args.campaign}/${args.id}` : args.id;
    }
    try {
      await store.run(entry.tool, args);
    } catch (failure) {
      error.textContent = failure.message;
      submit.disabled = false;
      return;
    }
    handle.close();
    onCreated(scope);
  });
}
