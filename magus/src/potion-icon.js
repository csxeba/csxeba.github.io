import { HEAL_COLOR } from "./potion-model.js";

const POTION_STYLES = {
  tiny: { size: 11, level: 0.35, opacity: 0.55 },
  small: { size: 13, level: 0.6, opacity: 0.78 },
  normal: { size: 15, level: 0.85, opacity: 1 },
};

export function potionIcon(tier) {
  const style = POTION_STYLES[tier] ?? POTION_STYLES.normal;
  const top = 6;
  const bottom = 14;
  const liquidTop = bottom - (bottom - top) * style.level;
  const liquidHeight = bottom - 1 - liquidTop;
  return `<svg viewBox="0 0 16 16" width="${style.size}" height="${style.size}" aria-hidden="true" focusable="false"><rect x="6" y="1" width="4" height="3" rx="0.8" fill="#c9a45c" stroke="#4d2c18" stroke-width="0.8"/><path d="M5.5 4h5v8.5a1.5 1.5 0 0 1-1.5 1.5H7a1.5 1.5 0 0 1-1.5-1.5z" fill="#f8efdc" stroke="#4d2c18" stroke-width="1"/><path d="M6 ${liquidTop.toFixed(2)}h4v${liquidHeight.toFixed(2)}a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1z" fill="${HEAL_COLOR}" fill-opacity="${style.opacity}"/></svg>`;
}
