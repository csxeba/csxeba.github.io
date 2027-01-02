import { isPlainObject } from './values.js';

export function paramDefault(param) {
  if (param.default !== undefined) return param.default;
  if (param.type === 'bool') return true;
  if (param.type === 'int') {
    const low = param.min ?? 0;
    return Math.max(low, Math.min(0, param.max ?? 0));
  }
  if (param.type === 'position') return [0, 0];
  if (param.type === 'enum') return undefined;
  return '';
}

export function requiredDefaults(params, reference) {
  const result = {};
  for (const param of params) {
    if (!param.required) continue;
    const value = param.type === 'enum' ? (reference?.enums?.[param.enum]?.[0]?.value ?? '') : paramDefault(param);
    result[param.name] = structuredClone(value);
  }
  return result;
}

export function newEffect(op, reference) {
  const params = reference?.effects?.[op]?.params ?? [];
  const effect = { op, ...requiredDefaults(params, reference) };
  if (op === 'shift_karma') effect.order_chaos = 10;
  return effect;
}

export function changeEffectOp(effect, op, reference) {
  const before = reference?.effects?.[effect.op]?.params ?? [];
  const after = reference?.effects?.[op]?.params ?? [];
  const fresh = newEffect(op, reference);
  const next = { op };
  for (const [key, value] of Object.entries(effect)) {
    if (key === 'op') continue;
    const old = before.find((p) => p.name === key);
    const now = after.find((p) => p.name === key);
    if (!old) {
      if (!now) next[key] = value;
    } else if (now && now.type === old.type && now.ref === old.ref && now.enum === old.enum) next[key] = value;
  }
  for (const [key, value] of Object.entries(fresh)) {
    if (!Object.hasOwn(next, key)) next[key] = value;
  }
  return next;
}

export function addableEffects(reference, { campaign }) {
  return Object.entries(reference?.effects ?? {})
    .filter(([, spec]) => spec.supported !== false && (campaign || !spec.campaign_only))
    .map(([op, spec]) => ({ value: op, label: spec.label }));
}

export function effectProblem(effect) {
  if (!isPlainObject(effect)) return 'Nem értelmezhető hatás.';
  if (effect.op === 'shift_karma' && !effect.order_chaos && !effect.life_death) {
    return 'Legalább az egyik tengelyt el kell tolni.';
  }
  return null;
}
