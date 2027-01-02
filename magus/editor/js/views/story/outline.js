import { list, missionDocs, scopeKind } from '../../scopes.js';
import { createNamer, effectText, quote, triggerText, whenText } from '../../story-text.js';
import { arrows } from '../campaign/model.js';
import { computeLayout } from '../graph/layout.js';
import { orderedNodes } from '../graph/model.js';

const record = (value) => (value !== null && typeof value === 'object' && !Array.isArray(value) ? value : {});

const item = (key, text, jump = null, children = [], note = null) => ({ key, text, jump, children, note });
const token = (element, index) => (element?.id ? `#${element.id}` : index);

function effectItems(effects, namer, doc, path, scene, key) {
  return list(effects).map((effect, i) => item(`${key}.${i}`, effectText(effect, namer, scene), { doc, path: [...path, i] }));
}

function group(key, text, doc, path, effects, namer, scene) {
  return list(effects).length ? [item(key, text, { doc, path }, effectItems(effects, namer, doc, path, scene, key))] : [];
}

function labelled(text, condition, namer) {
  const when = whenText(condition, namer);
  return when ? `${text} – ${when}` : text;
}

function dialogueItem(env, dialogueId, key) {
  const { docs, files, namer } = env;
  const dialogue = record(record(docs[files.dialogues]).dialogues)[dialogueId];
  if (!dialogue) return item(key, `Hiányzó párbeszéd: ${dialogueId}`);
  const children = [];
  for (const [nodeId, node] of Object.entries(record(dialogue.nodes))) {
    list(node.choices).forEach((choice, i) => {
      const path = ['dialogues', dialogueId, 'nodes', nodeId, 'choices', token(choice, i)];
      const result = choice.result ? ` → eredmény: ${namer.name('result', choice.result)}` : '';
      const once = choice.once === true ? ' (csak egyszer)' : '';
      const effects = effectItems(choice.effects, namer, files.dialogues, [...path, 'effects'], null, `${key}.${nodeId}.${i}`);
      if (!effects.length && !choice.result && !choice.when && !once) return;
      children.push(item(`${key}.${nodeId}.${i}`, labelled(`${quote(choice.label)}${once}${result}`, choice.when, namer), { doc: files.dialogues, path }, effects));
    });
  }
  return item(key, `Párbeszéd: ${dialogue.title || dialogueId}`, { doc: files.dialogues, path: ['dialogues', dialogueId] }, children);
}

function sceneItem(env, sceneId, key) {
  const { docs, files, namer } = env;
  const doc = files.scenes[sceneId];
  const scene = docs[doc];
  if (!scene) return item(key, `Hiányzó jelenet: ${sceneId}`);
  const children = [];
  const at = (kind, element, i, ...rest) => [kind, token(element, i), ...rest];
  children.push(...group(`${key}.enter`, 'Belépéskor', doc, ['on_enter'], scene.on_enter, namer, sceneId));
  list(scene.triggers).forEach((t, i) => {
    children.push(item(`${key}.t${i}`, labelled(`Kiváltó mező: ${t.name || t.id}`, t.when, namer), { doc, path: at('triggers', t, i) },
      effectItems(t.effects, namer, doc, at('triggers', t, i, 'effects'), sceneId, `${key}.t${i}`)));
  });
  list(scene.interactables).forEach((t, i) => {
    if (!list(t.effects).length && !t.when && !t.locked) return;
    const lock = t.locked?.key_item ? ` (kulcs: ${namer.name('item', t.locked.key_item)})` : '';
    children.push(item(`${key}.i${i}`, labelled(`${t.name || t.id}${lock}`, t.when, namer), { doc, path: at('interactables', t, i) },
      effectItems(t.effects, namer, doc, at('interactables', t, i, 'effects'), sceneId, `${key}.i${i}`)));
  });
  const dialogues = new Set();
  const found = (value) => {
    if (Array.isArray(value)) value.forEach(found);
    else if (value && typeof value === 'object') {
      for (const [name, inner] of Object.entries(value)) {
        if (typeof inner === 'string' && /dialogue(_id)?$/.test(name)) dialogues.add(inner);
        else found(inner);
      }
    }
  };
  found(scene);
  list(scene.encounters).forEach((e, i) => {
    const enemies = list(e.enemies).map((id) => namer.name('fighter', id)).join(', ');
    const inner = [
      ...group(`${key}.e${i}s`, 'A harc elején', doc, at('encounters', e, i, 'on_start'), e.on_start, namer, sceneId),
      ...group(`${key}.e${i}v`, 'Győzelemkor', doc, at('encounters', e, i, 'on_victory'), e.on_victory, namer, sceneId),
      ...group(`${key}.e${i}m`, 'Megadáskor', doc, at('encounters', e, i, 'surrender_rule', 'effects'), e.surrender_rule?.effects, namer, sceneId)
    ];
    children.push(item(`${key}.e${i}`, labelled(`Harc: ${enemies || e.id}`, e.when, namer), { doc, path: at('encounters', e, i) }, inner));
  });
  list(scene.exits).forEach((e, i) => {
    children.push(item(`${key}.x${i}`, labelled(`Kijárat: ${e.label || e.id}`, e.when, namer), { doc, path: at('exits', e, i) }));
  });
  for (const [kind, key2] of [['guards', 'g'], ['npcs', 'n']]) {
    list(scene[kind]).forEach((who, i) => {
      const loot = who.pickpocket_loot;
      if (!loot) return;
      const path = [kind, who.id ? `#${who.id}` : who.fighter ? `#${who.fighter}` : i, 'pickpocket_loot', 'effects'];
      children.push(...group(`${key}.${key2}${i}`, `Zsebtolvajlás: ${who.name || namer.name('fighter', who.fighter)}`, doc, path, loot.effects, namer, sceneId));
    });
  }
  for (const id of dialogues) children.push(dialogueItem(env, id, `${key}.d.${id}`));
  return item(key, `Jelenet: ${scene.name || sceneId}`, { doc, path: [] }, children);
}

function missionOutline(docs, reference, scope, types) {
  const files = missionDocs(docs, scope);
  if (!files) return item(scope, `Hiányzó küldetés: ${scope}`);
  const mission = docs[files.mission];
  const namer = createNamer(docs, reference, scope);
  const env = { docs, files, namer };
  const doc = files.mission;
  const columns = new Map([...computeLayout(mission, false).pos].map(([id, at]) => [id, at.x]));
  const nodes = orderedNodes(mission, columns);
  const titles = new Map(nodes.map((n) => [n.id, n.title || n.id]));
  const shown = new Set();
  const children = nodes.map((node) => {
    const key = `${scope}/${node.id}`;
    const path = ['nodes', `#${node.id}`];
    const inner = [];
    inner.push(...group(`${key}.enter`, 'Belépéskor (a motor nem hajtja végre)', doc, [...path, 'on_enter'], node.on_enter, namer, node.scene_id));
    if (node.dialogue_id) inner.push(dialogueItem(env, node.dialogue_id, `${key}.dlg`));
    if (node.scene_id && !shown.has(node.scene_id)) {
      shown.add(node.scene_id);
      inner.push(sceneItem(env, node.scene_id, `${key}.scene`));
    }
    list(node.transitions).forEach((tr, i) => {
      const at = [...path, 'transitions', token(tr, i)];
      const text = `${triggerText(tr.trigger, namer, node.scene_id)} → ${titles.get(tr.to) ?? tr.to}`;
      inner.push(item(`${key}.tr${i}`, labelled(text, tr.when, namer), { doc, path: at },
        effectItems(tr.effects, namer, doc, [...at, 'effects'], node.scene_id, `${key}.tr${i}`)));
    });
    return item(key, `${types.get(node.type) ?? node.type}: ${node.title || node.id}`, { doc, path }, inner,
      node.scene_id && !inner.some((c) => c.key === `${key}.scene`) ? 'A jelenet tartalma feljebb látható.' : null);
  });
  list(mission.debrief_modifiers).forEach((m, i) => {
    children.push(item(`${scope}/mod${i}`, labelled(`Lezárás módosító: ${m.title || m.id}`, m.when, namer), { doc, path: ['debrief_modifiers', token(m, i)] }));
  });
  list(mission.campaign?.recruits).forEach((r, i) => {
    children.push(item(`${scope}/rec${i}`, labelled(`Toborozható: ${namer.name('fighter', r.hero)}`, r.when, namer), { doc, path: ['campaign', 'recruits', i] }));
  });
  children.push(...group(`${scope}/alert`, 'Riasztáskor', doc, ['on_alert'], mission.on_alert, namer, null));
  return item(scope, `Küldetés: ${mission.title || scope}`, { doc, path: ['title'] }, children);
}

export function openingOrder(docs, scope) {
  const locations = list(docs[`${scope}/campaign.json`]?.locations);
  const links = arrows(docs, scope).filter((a) => !a.negated);
  const placed = new Set();
  const order = [];
  while (order.length < locations.length) {
    const next = locations.find((l) => !placed.has(l.id) && links.every((a) => a.to !== l.id || placed.has(a.from)))
      ?? locations.find((l) => !placed.has(l.id));
    placed.add(next.id);
    order.push(next);
  }
  return order;
}

export function outline(docs, reference, scope) {
  const types = new Map(list(reference?.enums?.node_type).map((o) => [o.value, o.label]));
  if (scopeKind(docs, scope) !== 'campaign') return missionOutline(docs, reference, scope, types);
  const doc = `${scope}/campaign.json`;
  const campaign = docs[doc];
  const namer = createNamer(docs, reference, null);
  const children = openingOrder(docs, scope).map((location) => {
    const mission = missionOutline(docs, reference, `${scope}/${location.mission}`, types);
    const gate = whenText(location.when, namer);
    return item(`loc:${location.id}`, `${location.name}${location.mission === campaign.final_mission ? ' (záró)' : ''}${gate ? ` – ${gate}` : ' – elejétől nyitva'}`,
      { doc, path: ['locations', `#${location.id}`] }, [mission]);
  });
  return item(scope, `Kampány: ${campaign.title || scope}`, { doc, path: ['title'] }, children);
}
