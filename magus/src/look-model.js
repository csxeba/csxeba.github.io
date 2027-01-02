import { hiddenPartNames, selectedOption } from "./figure-look.js";

export const LOOK_PART_LABELS = {
  hair: "Haj",
  beard: "Szakáll",
  headwear: "Fejfedő",
  armor: "Öltözet",
  cloak: "Köpeny",
  mask: "Álarc",
  sash: "Öv",
  ears: "Fül",
  quiver: "Tegez",
};

export const LOOK_OPTION_LABELS = {
  hair: {
    none: "Kopasz",
    buzz: "Nyírt",
    short: "Rövid",
    long: "Hosszú",
    buns: "Kontyos",
  },
  beard: {
    none: "Borotvált",
    full: "Szakáll",
    short: "Rövid szakáll",
    moustache: "Bajusz",
  },
  headwear: {
    none: "Nincs",
    hood: "Csuklya",
    coif: "Láncfőkötő",
    helm: "Orrvédős sisak",
    kettle: "Vaskalap",
    cap: "Sapka",
    circlet: "Homlokpánt",
    wrap: "Fejkendő",
  },
  armor: {
    cloth: "Ruha",
    leather: "Bőrvért",
    mail: "Láncing",
    scale: "Pikkelyvért",
    gown: "Díszruha",
  },
  cloak: {
    none: "Nincs",
    short: "Rövid köpeny",
    robe: "Köntös",
    fur: "Szőrme",
    tattered: "Rongyos palást",
  },
  mask: {
    none: "Nincs",
    cloth: "Kendő",
  },
  sash: {
    none: "Nincs",
    clan: "Klánöv",
  },
  ears: {
    round: "Emberi",
    elf: "Hegyes",
  },
  quiver: {
    none: "Nincs",
    worn: "Tegez",
  },
};

export const LOOK_COLOR_LABELS = {
  skin: "Bőrszín",
  hair: "Hajszín",
  cloth_a: "Ruha fő színe",
  cloth_b: "Ruha másik színe",
  leather: "Bőrholmi",
  metal: "Fém",
};

const SWATCHES = {
  skin: [
    { color: "#f2d7c3", label: "Tejes bőr" },
    { color: "#e4bfa2", label: "Világos bőr" },
    { color: "#d2a37f", label: "Meleg bőr" },
    { color: "#bd8963", label: "Barnás bőr" },
    { color: "#a16e4b", label: "Sötét bőr" },
    { color: "#835538", label: "Mélybarna bőr" },
    { color: "#633e29", label: "Nagyon sötét bőr" },
    { color: "#472b1c", label: "Ébenfekete bőr" },
  ],
  hair: [
    { color: "#1c1815", label: "Fekete" },
    { color: "#3a2a1f", label: "Sötétbarna" },
    { color: "#5a3d28", label: "Barna" },
    { color: "#6f2f1f", label: "Vörösbarna" },
    { color: "#a4531f", label: "Réz" },
    { color: "#c9a35a", label: "Szőke" },
    { color: "#8c8985", label: "Ősz" },
    { color: "#e8e2d6", label: "Fehér" },
  ],
  cloth_a: [
    { color: "#6e2f2b", label: "Bogyóvörös" },
    { color: "#8a463a", label: "Vörös okker" },
    { color: "#8a6a2f", label: "Mustárbarna" },
    { color: "#4e5a35", label: "Mohazöld" },
    { color: "#3d5647", label: "Erdei zöld" },
    { color: "#344a5a", label: "Éjkék" },
    { color: "#4a3f5c", label: "Fakó lila" },
    { color: "#5a4a3c", label: "Vászonbarna" },
  ],
  cloth_b: [
    { color: "#d6cbb4", label: "Nyers vászon" },
    { color: "#b8a684", label: "Fakult vászon" },
    { color: "#9a8d72", label: "Homokszín" },
    { color: "#7d7665", label: "Kőszürke" },
    { color: "#66727f", label: "Palakék" },
    { color: "#555b63", label: "Grafit" },
    { color: "#7e5f52", label: "Agyagbarna" },
    { color: "#3e3a36", label: "Koromszürke" },
  ],
  leather: [
    { color: "#b98a5e", label: "Világos cserzett" },
    { color: "#a06d45", label: "Természetes bőr" },
    { color: "#835a3a", label: "Barna bőr" },
    { color: "#6b482e", label: "Sötétbarna bőr" },
    { color: "#563a26", label: "Dohánybarna" },
    { color: "#45301f", label: "Mély barna" },
    { color: "#35251a", label: "Majdnem fekete" },
    { color: "#221912", label: "Fekete bőr" },
  ],
  metal: [
    { color: "#b9bdc0", label: "Acél" },
    { color: "#7c8085", label: "Sötét vas" },
    { color: "#5a5d61", label: "Öntöttvas" },
    { color: "#c29a63", label: "Sárgaréz" },
    { color: "#9c7a45", label: "Óarany" },
    { color: "#b0824a", label: "Bronz" },
    { color: "#7d5a3a", label: "Rézbarna" },
    { color: "#4a4642", label: "Fekete vas" },
  ],
};

const COLOR_PATTERN = /^#[0-9a-f]{6}$/;

function isObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function own(object, key) {
  return isObject(object) && Object.hasOwn(object, key);
}

export function normalizeColor(value) {
  if (typeof value !== "string") {
    return null;
  }
  const color = value.trim().toLowerCase();
  return COLOR_PATTERN.test(color) ? color : null;
}

export function normalizeAppearance(value) {
  const source = isObject(value) ? value : {};
  const model = typeof source.model === "string" ? source.model : "";
  if (model === "") {
    return { model: "" };
  }
  const appearance = { model };
  const sourceLook = isObject(source.look) ? source.look : null;
  if (sourceLook === null) {
    return appearance;
  }
  const parts = {};
  if (isObject(sourceLook.parts)) {
    for (const [name, option] of Object.entries(sourceLook.parts)) {
      if (name === "" || typeof option !== "string" || option === "") {
        continue;
      }
      parts[name] = option;
    }
  }
  const colors = {};
  if (isObject(sourceLook.colors)) {
    for (const [name, color] of Object.entries(sourceLook.colors)) {
      if (name === "") {
        continue;
      }
      const normalized = normalizeColor(color);
      if (normalized !== null) {
        colors[name] = normalized;
      }
    }
  }
  const look = {};
  if (Object.keys(parts).length > 0) {
    look.parts = parts;
  }
  if (Object.keys(colors).length > 0) {
    look.colors = colors;
  }
  if (Object.keys(look).length > 0) {
    appearance.look = look;
  }
  return appearance;
}

export function lookPartLabel(name) {
  return own(LOOK_PART_LABELS, name) ? LOOK_PART_LABELS[name] : name;
}

export function lookOptionLabel(part, option) {
  const labels = own(LOOK_OPTION_LABELS, part) ? LOOK_OPTION_LABELS[part] : null;
  return own(labels, option) ? labels[option] : option;
}

export function lookColorLabel(name) {
  return own(LOOK_COLOR_LABELS, name) ? LOOK_COLOR_LABELS[name] : name;
}

export function lookChoices(spec, look) {
  const parts = [];
  const colors = [];
  if (!isObject(spec)) {
    return { parts, colors };
  }
  const lookParts = look?.parts ?? {};
  const hidden = hiddenPartNames(spec, look);
  for (const [name, group] of Object.entries(spec.parts ?? {})) {
    if (!isObject(group)) {
      continue;
    }
    const optionIds = Object.keys(group.options ?? {});
    if (optionIds.length < 2) {
      continue;
    }
    const selected = selectedOption(group, lookParts, name);
    parts.push({
      name,
      label: lookPartLabel(name),
      hidden: hidden.has(name),
      options: optionIds.map((id) => ({
        id,
        label: lookOptionLabel(name, id),
        selected: id === selected,
      })),
    });
  }
  const lookColors = look?.colors ?? {};
  const allowed = Array.isArray(spec.colors) ? spec.colors : [];
  const seen = new Set();
  for (const name of allowed) {
    if (typeof name !== "string" || name === "" || seen.has(name)) {
      continue;
    }
    seen.add(name);
    const defaultColor = normalizeColor(spec.defaults?.[name]);
    const chosen = normalizeColor(own(lookColors, name) ? lookColors[name] : null);
    const value = chosen ?? defaultColor;
    const isDefault = chosen === null || (defaultColor !== null && chosen === defaultColor);
    const swatches = [];
    if (defaultColor !== null) {
      swatches.push({ color: defaultColor, label: "Eredeti", selected: isDefault });
    }
    for (const swatch of SWATCHES[name] ?? []) {
      swatches.push({
        color: swatch.color,
        label: swatch.label,
        selected: !isDefault && swatch.color === value,
      });
    }
    colors.push({
      name,
      label: lookColorLabel(name),
      value,
      isDefault,
      swatches,
    });
  }
  return { parts, colors };
}

export function withPart(spec, appearance, part, option) {
  const next = normalizeAppearance(appearance);
  const group = own(spec?.parts, part) ? spec.parts[part] : null;
  if (!isObject(group) || typeof option !== "string" || !own(group.options ?? {}, option)) {
    return next;
  }
  const look = next.look ?? {};
  const parts = { ...(look.parts ?? {}) };
  if (option === selectedOption(group, {}, part)) {
    delete parts[part];
  } else {
    parts[part] = option;
  }
  return normalizeAppearance({
    model: next.model,
    look: { ...look, parts, colors: look.colors ?? {} },
  });
}

export function withColor(spec, appearance, color, value) {
  const next = normalizeAppearance(appearance);
  const allowed = Array.isArray(spec?.colors) ? spec.colors : [];
  if (typeof color !== "string" || color === "" || !allowed.includes(color)) {
    return next;
  }
  const normalized = normalizeColor(value);
  if (normalized === null) {
    return next;
  }
  const look = next.look ?? {};
  const colors = { ...(look.colors ?? {}) };
  const defaultColor = normalizeColor(spec?.defaults?.[color]);
  if (defaultColor !== null && normalized === defaultColor) {
    delete colors[color];
  } else {
    colors[color] = normalized;
  }
  return normalizeAppearance({
    model: next.model,
    look: { ...look, parts: look.parts ?? {}, colors },
  });
}

function specFor(specs, model) {
  if (specs !== null && specs !== undefined && typeof specs.get === "function") {
    return specs.get(model) ?? null;
  }
  return own(specs, model) ? specs[model] : null;
}

export function withModel(specs, appearance, model) {
  const base = normalizeAppearance({
    model: typeof model === "string" ? model : "",
    look: appearance?.look,
  });
  if (specs === null || specs === undefined) {
    return base;
  }
  const spec = specFor(specs, base.model);
  if (!isObject(spec)) {
    return { model: base.model };
  }
  const parts = {};
  for (const [name, option] of Object.entries(base.look?.parts ?? {})) {
    const group = own(spec.parts, name) ? spec.parts[name] : null;
    if (!isObject(group) || !own(group.options ?? {}, option)) {
      continue;
    }
    if (option === selectedOption(group, {}, name)) {
      continue;
    }
    parts[name] = option;
  }
  const colors = {};
  const allowed = Array.isArray(spec.colors) ? spec.colors : [];
  for (const [name, color] of Object.entries(base.look?.colors ?? {})) {
    if (!allowed.includes(name)) {
      continue;
    }
    const defaultColor = normalizeColor(spec.defaults?.[name]);
    if (defaultColor !== null && color === defaultColor) {
      continue;
    }
    colors[name] = color;
  }
  return normalizeAppearance({
    model: base.model,
    look: { parts, colors },
  });
}

export function withoutLook(appearance) {
  return { model: normalizeAppearance(appearance).model };
}
