function stripDots(name) {
  return String(name ?? "").replace(/\./g, "");
}

function own(object, key) {
  return object !== null && typeof object === "object" && Object.hasOwn(object, key);
}

export function selectedOption(group, lookParts, name) {
  const options = group?.options ?? {};
  const requested = own(lookParts, name) ? lookParts[name] : undefined;
  if (typeof requested === "string" && own(options, requested)) {
    return requested;
  }
  const fallback = group?.default;
  if (typeof fallback === "string" && own(options, fallback)) {
    return fallback;
  }
  return Object.keys(options)[0] ?? null;
}

function selectedParts(parts, lookParts) {
  const selected = new Map();
  for (const [name, group] of Object.entries(parts)) {
    selected.set(name, selectedOption(group, lookParts, name));
  }
  return selected;
}

export function hiddenPartNames(lookSpec, look) {
  const hiddenParts = new Set();
  if (lookSpec === null || lookSpec === undefined) {
    return hiddenParts;
  }
  const parts = lookSpec.parts ?? {};
  const lookParts = look?.parts ?? {};
  const selectedByPart = selectedParts(parts, lookParts);
  const hideClaims = [];
  const hiddenByAny = new Set();
  for (const [name, group] of Object.entries(parts)) {
    const selected = selectedByPart.get(name);
    if (selected === null) {
      continue;
    }
    const hides = group?.hides?.[selected];
    if (!Array.isArray(hides)) {
      continue;
    }
    const targets = hides.filter((target) => own(parts, target));
    if (targets.length === 0) {
      continue;
    }
    hideClaims.push([name, targets]);
    for (const target of targets) {
      hiddenByAny.add(target);
    }
  }
  for (const [name, targets] of hideClaims) {
    if (hiddenByAny.has(name)) {
      continue;
    }
    for (const target of targets) {
      hiddenParts.add(target);
    }
  }
  return hiddenParts;
}

export function resolveLook(lookSpec, look) {
  const visible = new Set();
  const hidden = new Set();
  const colors = new Map();
  if (lookSpec === null || lookSpec === undefined) {
    return { visible, hidden, colors };
  }
  const parts = lookSpec.parts ?? {};
  const lookParts = look?.parts ?? {};
  const optionNodes = new Set();
  const selectedByPart = selectedParts(parts, lookParts);
  for (const [name, group] of Object.entries(parts)) {
    const options = group?.options ?? {};
    for (const nodes of Object.values(options)) {
      for (const node of nodes ?? []) {
        optionNodes.add(node);
      }
    }
  }
  const hiddenParts = hiddenPartNames(lookSpec, look);
  for (const [name, group] of Object.entries(parts)) {
    if (hiddenParts.has(name)) {
      continue;
    }
    const selected = selectedByPart.get(name);
    if (selected === null) {
      continue;
    }
    for (const node of (group?.options ?? {})[selected] ?? []) {
      visible.add(node);
    }
  }
  for (const node of optionNodes) {
    if (!visible.has(node)) {
      hidden.add(node);
    }
  }
  const allowedColors = Array.isArray(lookSpec.colors) ? lookSpec.colors : [];
  const lookColors = look?.colors ?? {};
  for (const name of allowedColors) {
    const value = own(lookColors, name) ? lookColors[name] : null;
    if (typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value)) {
      colors.set(name, value.toLowerCase());
    }
  }
  return { visible, hidden, colors };
}

export function applyLook(model, lookSpec, look) {
  if (model === null || model === undefined || lookSpec === null || lookSpec === undefined) {
    return model;
  }
  const resolved = resolveLook(lookSpec, look);
  const visible = new Set([...resolved.visible].map(stripDots));
  const hidden = new Set([...resolved.hidden].map(stripDots));
  const colored = new Map(
    [...resolved.colors].map(([name, value]) => [stripDots(name), value]),
  );
  const clones = new Map();
  model.traverse((node) => {
    const nodeName = stripDots(node.name);
    if (hidden.has(nodeName)) {
      node.visible = false;
    } else if (visible.has(nodeName)) {
      node.visible = true;
    }
    if (!node.isMesh || node.material === null || node.material === undefined || colored.size === 0) {
      return;
    }
    const tint = (material) => {
      const value = colored.get(stripDots(material.name));
      if (value === undefined) {
        return material;
      }
      if (!clones.has(material)) {
        const copy = material.clone();
        copy.color.set(value);
        clones.set(material, copy);
      }
      return clones.get(material);
    };
    if (Array.isArray(node.material)) {
      node.material = node.material.map(tint);
    } else {
      node.material = tint(node.material);
    }
  });
  return model;
}

export function figureSlots(model) {
  const slots = { chest: null, l: null, r: null, head: null };
  if (model === null || model === undefined) {
    return slots;
  }
  model.traverse((node) => {
    const name = stripDots(node.name);
    if (name === "chest") {
      slots.chest = node;
    } else if (name === "handslotl") {
      slots.l = node;
    } else if (name === "handslotr") {
      slots.r = node;
    } else if (name === "head") {
      slots.head = node;
    }
  });
  return slots;
}
