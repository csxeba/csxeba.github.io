const COMPONENT_LABELS = {
  rend: "Rend",
  kaosz: "Káosz",
  elet: "Élet",
  halal: "Halál",
};

const AXIS_FIRST = {
  order_chaos: { positive: "rend", negative: "kaosz" },
  life_death: { positive: "elet", negative: "halal" },
};

function axisComponent(axis, value) {
  const labels = AXIS_FIRST[axis];
  return value >= 0 ? labels.positive : labels.negative;
}

function firstAxis(karma) {
  const order = Math.abs(karma.order_chaos);
  const life = Math.abs(karma.life_death);
  if (order > life) {
    return "order_chaos";
  }
  if (life > order) {
    return "life_death";
  }
  return karma.first === "life_death" ? "life_death" : "order_chaos";
}

function axisPercent(value, min, max) {
  const span = max - min;
  if (span <= 0) {
    return 50;
  }
  return Math.max(0, Math.min(100, ((value - min) / span) * 100));
}

function componentsFor(karma, threshold) {
  const axis = firstAxis(karma);
  const other = axis === "order_chaos" ? "life_death" : "order_chaos";
  const first = axisComponent(axis, axis === "order_chaos" ? karma.order_chaos : karma.life_death);
  const otherValue = other === "order_chaos" ? karma.order_chaos : karma.life_death;
  if (Math.abs(otherValue) < threshold) {
    return [first];
  }
  return [first, axisComponent(other, otherValue)];
}

function axisLabel(axis, value, fallback) {
  if (typeof fallback === "string" && fallback !== "") {
    return fallback;
  }
  const labels = AXIS_FIRST[axis];
  if (value > 0) {
    return COMPONENT_LABELS[labels.positive];
  }
  if (value < 0) {
    return COMPONENT_LABELS[labels.negative];
  }
  return `${COMPONENT_LABELS[labels.positive]}–${COMPONENT_LABELS[labels.negative]}`;
}

export function karmaAxisModel(karma) {
  if (!karma || typeof karma !== "object") {
    return null;
  }
  const min = Number.isFinite(karma.min) ? karma.min : -100;
  const max = Number.isFinite(karma.max) ? karma.max : 100;
  const threshold = Number.isFinite(karma.second_threshold) ? karma.second_threshold : 10;
  const orderChaos = Number.isFinite(karma.order_chaos) ? karma.order_chaos : 0;
  const lifeDeath = Number.isFinite(karma.life_death) ? karma.life_death : 0;
  const startOrderChaos = Number.isFinite(karma.start_order_chaos)
    ? karma.start_order_chaos
    : orderChaos;
  const startLifeDeath = Number.isFinite(karma.start_life_death)
    ? karma.start_life_death
    : lifeDeath;
  const current = { ...karma, order_chaos: orderChaos, life_death: lifeDeath };
  const components = componentsFor(current, threshold);
  const startComponents = componentsFor(
    { ...current, order_chaos: startOrderChaos, life_death: startLifeDeath },
    threshold,
  );
  const computedLabel = components.map((id) => COMPONENT_LABELS[id]).join(", ");
  const displayLabel =
    computedLabel !== ""
      ? computedLabel
      : typeof karma.label === "string"
        ? karma.label
        : "";
  const startLabel =
    typeof karma.start_label === "string" && karma.start_label !== ""
      ? karma.start_label
      : startComponents.map((id) => COMPONENT_LABELS[id]).join(", ");
  return {
    orderChaos,
    lifeDeath,
    startOrderChaos,
    startLifeDeath,
    min,
    max,
    orderPercent: axisPercent(orderChaos, min, max),
    lifePercent: axisPercent(lifeDeath, min, max),
    startOrderPercent: axisPercent(startOrderChaos, min, max),
    startLifePercent: axisPercent(startLifeDeath, min, max),
    first: firstAxis(current),
    firstComponent: components[0] ?? "",
    secondComponent: components[1] ?? null,
    components: components.map((id) => COMPONENT_LABELS[id]),
    displayLabel,
    startComponents: startComponents.map((id) => COMPONENT_LABELS[id]),
    startLabel,
    label: displayLabel,
    alignment: karma.alignment ?? components[0] ?? "",
    orderLabel: axisLabel("order_chaos", orderChaos, karma.order_label),
    lifeLabel: axisLabel("life_death", lifeDeath, karma.life_label),
    ariaText: `${displayLabel} (${orderChaos}, ${lifeDeath})`.trim(),
  };
}

export function karmaDeltaText(message) {
  return typeof message?.text === "string" ? message.text : "";
}

export function karmaBlockVisible(sheet) {
  return Boolean(sheet?.karma && typeof sheet.karma === "object");
}
