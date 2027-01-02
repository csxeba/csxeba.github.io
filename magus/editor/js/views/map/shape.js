import { KIND_LIST } from './kinds/index.js';

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const isCell = (value) => Array.isArray(value) && value.length === 2 && Number.isInteger(value[0]) && Number.isInteger(value[1]);
const isSlot = (value) => isObject(value) && Number.isInteger(value.x) && Number.isInteger(value.y);

function checkArray(record, field, entryOk, repair) {
  if (record[field] === undefined) return false;
  const value = record[field];
  if (!Array.isArray(value)) {
    if (repair) delete record[field];
    return true;
  }
  const kept = value.filter(entryOk);
  if (kept.length === value.length) return false;
  if (repair) record[field] = kept;
  return true;
}

function checkRecord(record, repair) {
  let bad = false;
  bad = checkArray(record, 'cells', isCell, repair) || bad;
  bad = checkArray(record, 'slots', isSlot, repair) || bad;
  bad = checkArray(record, 'join_slots', isSlot, repair) || bad;
  bad = checkArray(record, 'patrol', isSlot, repair) || bad;
  if (Array.isArray(record.hails)) {
    for (const hail of record.hails) {
      if (isObject(hail)) bad = checkArray(hail, 'cells', isCell, repair) || bad;
    }
  }
  if (isObject(record.highlight)) bad = checkArray(record.highlight, 'cells', isCell, repair) || bad;
  if (isObject(record.intervener) && Array.isArray(record.intervener.actions)) {
    for (const action of record.intervener.actions) {
      if (isObject(action)) bad = checkArray(action, 'cells', isCell, repair) || bad;
    }
  }
  return bad;
}

function checkMap(scene, repair, problems) {
  const value = scene.map;
  if (!Array.isArray(value) || !value.length) {
    problems.push('A pálya sorai hiányoznak.');
    if (repair) scene.map = Array.from({ length: 5 }, () => '#####');
    return;
  }
  const lengths = value.filter((row) => typeof row === 'string').map((row) => row.length);
  const max = lengths.length ? Math.max(...lengths) : 0;
  const width = max > 0 ? max : 5;
  value.forEach((row, i) => {
    if (typeof row !== 'string' || row.length !== width) problems.push(`A pálya ${i + 1}. sora hibás.`);
  });
  if (repair) scene.map = value.map((row) => (typeof row === 'string' ? row.padEnd(width, '#') : '#'.repeat(width)));
}

function checkStore(scene, spec, repair, problems) {
  const store = scene[spec.list];
  if (store === undefined) return;
  if (spec.map) {
    if (!isObject(store)) {
      problems.push(`A(z) ${spec.list} lista hibás.`);
      if (repair) delete scene[spec.list];
      return;
    }
    for (const key of Object.keys(store)) {
      if (!isObject(store[key])) {
        problems.push(`A(z) ${spec.list} lista ${key} eleme hibás.`);
        if (repair) delete store[key];
      } else if (checkRecord(store[key], repair)) {
        problems.push(`A(z) ${spec.list} lista ${key} eleme hibás.`);
      }
    }
    return;
  }
  if (!Array.isArray(store)) {
    problems.push(`A(z) ${spec.list} lista hibás.`);
    if (repair) delete scene[spec.list];
    return;
  }
  const kept = [];
  store.forEach((record, i) => {
    if (!isObject(record)) {
      problems.push(`A(z) ${spec.list} lista ${i + 1}. eleme hibás.`);
      return;
    }
    if (checkRecord(record, repair)) problems.push(`A(z) ${spec.list} lista ${i + 1}. eleme hibás.`);
    if (repair) kept.push(record);
  });
  if (repair) scene[spec.list] = kept;
}

export function shapeProblems(scene) {
  const problems = [];
  if (!isObject(scene)) {
    problems.push('A pálya adatai hibásak.');
    return problems;
  }
  checkMap(scene, false, problems);
  if (checkArray(scene, 'shadow_cells', isCell, false)) problems.push('A(z) shadow_cells lista hibás.');
  if (checkArray(scene, 'sanctuaries', isCell, false)) problems.push('A(z) sanctuaries lista hibás.');
  for (const spec of KIND_LIST) checkStore(scene, spec, false, problems);
  return problems;
}

export function repairedShape(scene) {
  if (!isObject(scene)) return { map: Array.from({ length: 5 }, () => '#####') };
  const copy = structuredClone(scene);
  checkMap(copy, true, []);
  checkArray(copy, 'shadow_cells', isCell, true);
  checkArray(copy, 'sanctuaries', isCell, true);
  for (const spec of KIND_LIST) checkStore(copy, spec, true, []);
  return copy;
}
