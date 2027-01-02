export const facingField = { name: 'facing', label: 'Irány', type: 'enum', enum: 'facing', required: true };
export const idSafe = (value) => typeof value === 'string' && value !== '';
export const whenField = (label = 'Feltétel', name = 'when') => ({ name, label, type: 'condition' });
export const effectsField = (name, label) => ({ name, label, type: 'effects' });
export const positionSpec = { name: 'pos', label: 'Mező', type: 'position', required: true };
export const propFacingField = { name: 'facing', label: 'Merre néz (üres: magától igazodik)', type: 'enum', enum: 'prop_facing' };
export const cellsField = (label = 'Mezők') => ({ name: 'cells', label, type: 'positions', required: true });

export function propField(env) {
  return {
    name: 'prop',
    label: 'Díszlet (3D tárgy)',
    type: 'enum',
    required: true,
    options: Object.keys(env.reference?.props ?? {}).map((key) => {
      const label = env.reference.prop_labels?.[key];
      return { value: key, label: label ? `${label} (${key})` : key };
    })
  };
}

export function fighterOptions(env) {
  return env.fighters.map((f) => ({ value: f.id, label: f.name ? `${f.name} (${f.id})` : f.id }));
}

export const hiddenBlock = {
  name: 'hidden',
  label: 'Rejtett (észrevenni kell)',
  create: () => ({ difficulty: 3, radius: 6 }),
  fields: () => [
    { name: 'difficulty', label: 'Nehézség (1–5)', type: 'int', min: 1, max: 5, required: true, default: 3 },
    { name: 'radius', label: 'Észlelési sugár (mező)', type: 'int', min: 1, required: true, default: 6 }
  ]
};

export const lockBlock = {
  name: 'locked',
  label: 'Zárva',
  create: () => ({ difficulty: 30 }),
  fields: () => [
    { name: 'difficulty', label: 'Zár nehézsége', type: 'enum', enum: 'lock_difficulty', required: true },
    { name: 'key_item', label: 'Kulcs', type: 'ref', ref: 'item' }
  ]
};

export const pickpocketBlock = {
  name: 'pickpocket_loot',
  label: 'Kizsebelhető',
  create: () => ({ effects: [] }),
  fields: () => [
    { ...effectsField('effects', 'Zsákmány (hatások)'), required: true },
    { name: 'caught_dialogue', label: 'Párbeszéd lebukáskor', type: 'ref', ref: 'dialogue' }
  ]
};

export function xyToForm(record) {
  const out = {};
  for (const [key, value] of Object.entries(record)) {
    if (key === 'x') out.pos = [record.x, record.y];
    else if (key !== 'y') out[key] = value;
  }
  return out;
}

export function xyFromForm(record) {
  const out = {};
  for (const [key, value] of Object.entries(record)) {
    if (key === 'pos') {
      out.x = value?.[0];
      out.y = value?.[1];
    } else {
      out[key] = value;
    }
  }
  return out;
}

export const slotFields = () => [positionSpec, facingField];
export const slotFresh = (record) => () => ({ pos: [...(record.slots?.[0] ? [record.slots[0].x, record.slots[0].y] : [0, 0])], facing: 's' });
export const slotsToForm = (list) => (Array.isArray(list) ? list.map(xyToForm) : list);
export const slotsFromForm = (list) => (Array.isArray(list) ? list.map(xyFromForm) : list);
