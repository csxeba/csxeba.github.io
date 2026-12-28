export function karmaAxisModel(karma) {
  if (!karma || typeof karma !== "object") {
    return null;
  }
  const min = Number.isFinite(karma.min) ? karma.min : -10;
  const max = Number.isFinite(karma.max) ? karma.max : 10;
  const span = max - min;
  let orderPercent = 50;
  let lifePercent = 50;
  if (span > 0) {
    orderPercent = Math.max(0, Math.min(100, ((karma.order_chaos - min) / span) * 100));
    lifePercent = Math.max(0, Math.min(100, ((karma.life_death - min) / span) * 100));
  }
  const orderPole =
    karma.order_chaos > 0 ? "Rend" : karma.order_chaos < 0 ? "Káosz" : null;
  const lifePole =
    karma.life_death > 0 ? "Élet" : karma.life_death < 0 ? "Halál" : null;
  let components;
  if (orderPole && lifePole) {
    components =
      Math.abs(karma.order_chaos) >= Math.abs(karma.life_death)
        ? [orderPole, lifePole]
        : [lifePole, orderPole];
  } else {
    components = [orderPole, lifePole].filter((pole) => pole !== null);
  }
  const displayLabel =
    components.length > 0
      ? components.join(", ")
      : karma.label && karma.label !== "Semleges"
        ? karma.label
        : "";
  return {
    orderChaos: karma.order_chaos,
    lifeDeath: karma.life_death,
    min,
    max,
    orderPercent,
    lifePercent,
    components,
    displayLabel,
    label: displayLabel || (karma.label ?? ""),
    alignment: karma.alignment ?? "",
    orderLabel: orderPole ?? (karma.order_label ?? ""),
    lifeLabel: lifePole ?? (karma.life_label ?? ""),
    ariaText: `${displayLabel || (karma.label ?? "")} (${karma.order_chaos}, ${karma.life_death})`.trim(),
  };
}

export function karmaDeltaText(message) {
  return typeof message?.text === "string" ? message.text : "";
}

export function karmaBlockVisible(sheet) {
  return Boolean(sheet?.karma && typeof sheet.karma === "object");
}
