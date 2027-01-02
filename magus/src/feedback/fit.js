import { serializeBundle } from "./bundle.js";

const encoder = new TextEncoder();

export const REPORT_MAX_BYTES = 2 * 1024 * 1024;
export const REPORT_MARGIN_BYTES = 32 * 1024;
export const BUNDLE_LIMIT_BYTES = REPORT_MAX_BYTES - REPORT_MARGIN_BYTES;
export const JPEG_STEPS = [
  { quality: 0.85, scale: 1 },
  { quality: 0.75, scale: 1 },
  { quality: 0.65, scale: 0.85 },
  { quality: 0.55, scale: 0.7 },
  { quality: 0.45, scale: 0.55 },
  { quality: 0.35, scale: 0.4 },
];

export function serializedUtf8Bytes(bundle) {
  return encoder.encode(serializeBundle(bundle)).length;
}

function loadImage(source, ImageCtor) {
  return new Promise((resolve, reject) => {
    if (typeof ImageCtor !== "function") {
      reject(new Error("A kép nem hozható létre."));
      return;
    }
    const image = new ImageCtor();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("A kép nem hozható létre."));
    image.src = source;
  });
}

async function encodeJpeg(source, step, options) {
  const doc = options.document ?? globalThis.document;
  const ImageCtor = options.Image ?? globalThis.Image;
  const image = await loadImage(source, ImageCtor);
  const sourceWidth = image.naturalWidth || image.width || 1;
  const sourceHeight = image.naturalHeight || image.height || 1;
  const width = Math.max(1, Math.round(sourceWidth * step.scale));
  const height = Math.max(1, Math.round(sourceHeight * step.scale));
  const canvas = doc.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext?.("2d") ?? null;
  if (context === null || typeof context.drawImage !== "function") {
    throw new Error("A kép nem alakítható át.");
  }
  if (typeof context.fillRect === "function") {
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, width, height);
  }
  context.drawImage(image, 0, 0, width, height);
  return canvas.toDataURL("image/jpeg", step.quality);
}

export async function fitBundle(bundle, options = {}) {
  const limit = options.limitBytes ?? BUNDLE_LIMIT_BYTES;
  const screenshot = typeof bundle?.screenshot === "string" ? bundle.screenshot : "";
  if (screenshot === "" || serializedUtf8Bytes(bundle) <= limit) {
    return { bundle, dropped: false };
  }
  const encode = typeof options.encode === "function" ? options.encode : encodeJpeg;
  for (const step of JPEG_STEPS) {
    let candidate = null;
    try {
      candidate = await encode(screenshot, step, options);
    } catch {
      break;
    }
    if (typeof candidate !== "string" || candidate === "") {
      continue;
    }
    const next = { ...bundle, screenshot: candidate };
    if (serializedUtf8Bytes(next) <= limit) {
      return { bundle: next, dropped: false };
    }
  }
  return { bundle: { ...bundle, screenshot: null }, dropped: true };
}
