export const MAX_MEGAPIXELS = 40;
export const MIN_CROP_PIXELS = 24;

export const IMAGE_TARGETS = {
  cover: {
    key: 'cover',
    label: 'Borítókép',
    width: 1200,
    height: 554,
    ratio: 1200 / 554,
    aspect: '21:10',
    fileBase: 'cover'
  },
  map: {
    key: 'map',
    label: 'Térkép háttér',
    width: 1280,
    height: 720,
    ratio: 1280 / 720,
    aspect: '16:9',
    fileBase: 'map'
  }
};

export function imageTarget(kind) {
  const target = IMAGE_TARGETS[kind];
  if (!target) throw new Error(`Ismeretlen képtípus: ${kind}`);
  return target;
}

export function maxCropWidth(imageWidth, imageHeight, ratio) {
  return Math.min(imageWidth, imageHeight * ratio);
}

export function initialCrop(imageWidth, imageHeight, ratio) {
  const width = maxCropWidth(imageWidth, imageHeight, ratio);
  const height = width / ratio;
  return {
    x: (imageWidth - width) / 2,
    y: (imageHeight - height) / 2,
    width,
    height
  };
}

export function clampCrop(crop, imageWidth, imageHeight, ratio) {
  const maxWidth = maxCropWidth(imageWidth, imageHeight, ratio);
  const minWidth = Math.min(maxWidth, Math.max(ratio * MIN_CROP_PIXELS, 1));
  const width = Math.min(maxWidth, Math.max(minWidth, crop.width));
  const height = width / ratio;
  const x = Math.min(imageWidth - width, Math.max(0, crop.x));
  const y = Math.min(imageHeight - height, Math.max(0, crop.y));
  return { x, y, width, height };
}

export function moveCrop(crop, imageWidth, imageHeight, ratio, dx, dy) {
  return clampCrop({ ...crop, x: crop.x + dx, y: crop.y + dy }, imageWidth, imageHeight, ratio);
}

export function zoomCrop(crop, imageWidth, imageHeight, ratio, scale) {
  const width = crop.width * scale;
  const height = width / ratio;
  const centerX = crop.x + crop.width / 2;
  const centerY = crop.y + crop.height / 2;
  return clampCrop(
    { x: centerX - width / 2, y: centerY - height / 2, width, height },
    imageWidth,
    imageHeight,
    ratio
  );
}

export function validateImageDimensions({ width, height, kind }) {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    return { ok: false, error: 'A kép nem olvasható be.', warning: null };
  }
  if (width * height > MAX_MEGAPIXELS * 1_000_000) {
    return {
      ok: false,
      error: `A kép legfeljebb ${MAX_MEGAPIXELS} megapixel lehet (ez ${width}×${height}).`,
      warning: null
    };
  }
  const target = imageTarget(kind);
  const warning =
    width < target.width || height < target.height
      ? `A kép kisebb, mint a célfelbontás (${target.width}×${target.height}); a felnagyítás életlen lehet.`
      : null;
  return { ok: true, error: null, warning };
}

export function outputRect(crop, target) {
  return {
    sx: Math.round(crop.x),
    sy: Math.round(crop.y),
    sw: Math.max(1, Math.round(crop.width)),
    sh: Math.max(1, Math.round(crop.height)),
    width: target.width,
    height: target.height
  };
}

export function promptTemplates({ kind, title = '', description = '', places = [] }) {
  const target = imageTarget(kind);
  const name = String(title || 'Névtelen kaland').trim();
  const summary = String(description || '').trim();
  const locationList = (Array.isArray(places) ? places : [])
    .map((place) => String(place ?? '').trim())
    .filter(Boolean)
    .join(', ');
  const details = [
    `Cím: ${name}.`,
    summary ? `Rövid leírás: ${summary}.` : '',
    locationList ? `Helyszínek: ${locationList}.` : ''
  ]
    .filter(Boolean)
    .join(' ');
  const look =
    kind === 'map'
      ? 'sötét pergamen térkép, kézzel rajzolt középkori fantasy stílus, domborzat és utak, erődök és erdők, meleg arany és barna színek'
      : 'sötét, festői középkori fantasy, hangulatos fény és árnyék, epikus kaland hangulat, tiszta fókuszpont';
  const noText = 'ne legyen szöveg, betű, felirat, vízjel vagy logó';
  return {
    gemini:
      `Készíts egy ${target.aspect} képarányú (${target.width}×${target.height}) ${kind === 'map' ? 'térkép-háttérképet' : 'kampányborítót'} ehhez: ${details} ` +
      `Vizuális irány: ${look}. ${noText}.`,
    chatgpt:
      `Create a ${target.aspect} aspect ratio image at ${target.width}x${target.height} px for a Hungarian fantasy campaign. ` +
      `Title: ${name}. ${summary ? `Description: ${summary}. ` : ''}${locationList ? `Places: ${locationList}. ` : ''}` +
      `Art direction: ${kind === 'map' ? 'dark parchment fantasy map, hand-drawn medieval style' : 'dark painterly medieval fantasy, atmospheric lighting, clear focal point'}. ` +
      'No text, no letters, no labels, no watermark.',
    general:
      `${kind === 'map' ? 'dark parchment medieval fantasy map' : 'dark painterly medieval fantasy cover art'}, ` +
      `${target.aspect} aspect ratio, ${target.width}x${target.height}, ${name}` +
      `${summary ? `, ${summary}` : ''}${locationList ? `, places: ${locationList}` : ''}, ` +
      `clear focal point, rich medieval atmosphere, ${noText} --ar ${target.aspect.replace(':', ':')} --style raw`
  };
}

export function formatFileSize(bytes) {
  const value = Number(bytes) || 0;
  if (value < 1024) return `${value} B`;
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KiB`;
  return `${(value / (1024 * 1024)).toFixed(2)} MiB`;
}
