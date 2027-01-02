import { leafControl } from './inputs.js';

export { conditionEditor } from './condition-editor.js';
export { effectListEditor } from './effect-editor.js';
export { refPicker } from './ref-picker.js';
export { fieldForm } from './field-form.js';

export function positionField({ value, onChange, ctx, scene = null }) {
  return leafControl({ type: 'position', required: false }, value, { onChange, ctx, scene });
}
