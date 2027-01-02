const REMOVED = ".feedback-dialog, .feedback-toast";
const EXCLUDED = "[data-capture-exclude]";
const FALLBACK_IDS = new Set(["board", "board-overlay"]);
const LINK_SELECTOR = 'link[rel="stylesheet"]';
const URL_PATTERN = /url\(\s*(['"]?)([^)'"]*?)\1\s*\)/g;

function resolveUrl(value, baseUrl, URLApi) {
  try {
    return new URLApi(value, baseUrl).href;
  } catch {
    return null;
  }
}

function sameOrigin(value, baseUrl, URLApi) {
  try {
    return new URLApi(value, baseUrl).origin === new URLApi(baseUrl).origin;
  } catch {
    return false;
  }
}

export async function blobToDataUrl(blob) {
  if (blob === null || blob === undefined || typeof blob.arrayBuffer !== "function") {
    throw new Error("Az erőforrás nem olvasható.");
  }
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = "";
  for (let index = 0; index < bytes.length; index += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(index, index + 0x8000));
  }
  const type = typeof blob.type === "string" && blob.type !== "" ? blob.type : "application/octet-stream";
  return `data:${type};base64,${globalThis.btoa(binary)}`;
}

async function fetchDataUrl(fetchImpl, url) {
  const response = await fetchImpl(url, { credentials: "same-origin" });
  if (!response || !response.ok) {
    throw new Error(`Az erőforrás nem tölthető be (${response?.status ?? 0}).`);
  }
  return blobToDataUrl(await response.blob());
}

async function inlineCss(css, baseUrl, fetchImpl, URLApi) {
  if (typeof css !== "string" || !css.includes("url(")) {
    return css;
  }
  const pattern = new RegExp(URL_PATTERN.source, "g");
  let result = "";
  let last = 0;
  let match = pattern.exec(css);
  while (match !== null) {
    result += css.slice(last, match.index);
    const raw = match[2].trim();
    const skip =
      raw === "" ||
      raw.startsWith("data:") ||
      raw.startsWith("blob:") ||
      raw.startsWith("#") ||
      raw.startsWith("about:");
    const absolute = skip ? null : resolveUrl(raw, baseUrl, URLApi);
    if (absolute !== null && sameOrigin(absolute, baseUrl, URLApi)) {
      result += `url("${await fetchDataUrl(fetchImpl, absolute)}")`;
    } else {
      result += match[0];
    }
    last = match.index + match[0].length;
    match = pattern.exec(css);
  }
  return result + css.slice(last);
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

function canvasToBlob(canvas) {
  return new Promise((resolve, reject) => {
    if (typeof canvas?.toBlob !== "function") {
      reject(new Error("A kép nem exportálható."));
      return;
    }
    canvas.toBlob((blob) => {
      if (blob) {
        resolve(blob);
      } else {
        reject(new Error("A kép nem exportálható."));
      }
    }, "image/png");
  });
}

function snapshotCanvas(doc, canvas) {
  const copy = doc.createElement("canvas");
  copy.width = canvas.width || canvas.clientWidth || 0;
  copy.height = canvas.height || canvas.clientHeight || 0;
  const context = copy.width > 0 && copy.height > 0 ? copy.getContext("2d") : null;
  if (context === null || typeof context.drawImage !== "function") {
    throw new Error("A vászon nem másolható.");
  }
  context.drawImage(canvas, 0, 0, copy.width, copy.height);
  return copy.toDataURL("image/png");
}

function paired(doc, clone, selector) {
  const root = doc.documentElement ?? doc;
  const sources = Array.from(root.querySelectorAll?.(selector) ?? []);
  const targets = Array.from(clone.querySelectorAll?.(selector) ?? []);
  const result = [];
  const length = Math.min(sources.length, targets.length);
  for (let index = 0; index < length; index += 1) {
    result.push([sources[index], targets[index]]);
  }
  return result;
}

function excluded(node) {
  let current = node;
  while (current) {
    if (typeof current.hasAttribute === "function" && current.hasAttribute("data-capture-exclude")) {
      return true;
    }
    current = current.parentElement ?? current.parent ?? null;
  }
  return false;
}

function applyScroll(node, left, top) {
  node.scrollLeft = left;
  node.scrollTop = top;
  const transform = `translate(${-left}px, ${-top}px)`;
  for (const child of Array.from(node.children ?? [])) {
    const existing = child.getAttribute?.("style") ?? "";
    const separator = existing !== "" && !existing.trim().endsWith(";") ? ";" : "";
    child.setAttribute?.("style", `${existing}${separator}transform:${transform};`);
  }
}

function copyState(doc, clone) {
  const pairs = paired(doc, clone, "*");
  for (const [source, target] of pairs) {
    if (excluded(source)) {
      continue;
    }
    const tag = (source.tagName ?? "").toUpperCase();
    if (tag === "INPUT") {
      const type = (source.type ?? "").toLowerCase();
      if (type === "checkbox" || type === "radio") {
        target.checked = Boolean(source.checked);
        if (source.checked) {
          target.setAttribute?.("checked", "");
        } else {
          target.removeAttribute?.("checked");
        }
      } else {
        target.value = source.value ?? "";
        target.setAttribute?.("value", target.value);
      }
    } else if (tag === "TEXTAREA") {
      target.value = source.value ?? "";
      target.textContent = target.value;
    } else if (tag === "SELECT") {
      target.value = source.value ?? "";
      const sourceOptions = Array.from(source.options ?? []);
      const targetOptions = Array.from(target.options ?? []);
      for (let index = 0; index < sourceOptions.length; index += 1) {
        const targetOption = targetOptions[index];
        if (targetOption === undefined) {
          continue;
        }
        if ((sourceOptions[index].value ?? "") === source.value) {
          targetOption.setAttribute?.("selected", "");
        } else {
          targetOption.removeAttribute?.("selected");
        }
      }
    }
    const left = Number.isFinite(source.scrollLeft) ? source.scrollLeft : 0;
    const top = Number.isFinite(source.scrollTop) ? source.scrollTop : 0;
    if (left !== 0 || top !== 0) {
      applyScroll(target, left, top);
    }
  }
}

function blankExcluded(doc, clone) {
  const pairs = paired(doc, clone, EXCLUDED);
  for (const [source, target] of pairs) {
    const rect = typeof source.getBoundingClientRect === "function" ? source.getBoundingClientRect() : null;
    const width = rect && rect.width > 0 ? rect.width : (source.width || 0);
    const height = rect && rect.height > 0 ? rect.height : (source.height || 0);
    const blank = doc.createElement("div");
    blank.setAttribute(
      "style",
      `display:inline-block;width:${width}px;height:${height}px;visibility:hidden;`,
    );
    target.replaceWith?.(blank);
  }
}

async function fallbackPng({ doc, snapshots, ImageCtor, outWidth, outHeight, pixelRatio }) {
  const canvas = doc.createElement("canvas");
  canvas.width = outWidth;
  canvas.height = outHeight;
  const usable = snapshots.filter((entry) => FALLBACK_IDS.has(entry.id));
  if (usable.length === 0) {
    throw new Error("Nem készült képernyőkép.");
  }
  const context = canvas.getContext?.("2d") ?? null;
  if (context === null || typeof context.drawImage !== "function") {
    throw new Error("Nem készült képernyőkép.");
  }
  let drawn = 0;
  for (const entry of usable) {
    let image;
    try {
      image = await loadImage(entry.dataUrl, ImageCtor);
    } catch {
      continue;
    }
    const rect =
      typeof entry.canvas.getBoundingClientRect === "function"
        ? entry.canvas.getBoundingClientRect()
        : null;
    if (rect && rect.width > 0 && rect.height > 0) {
      context.drawImage(
        image,
        rect.left * pixelRatio,
        rect.top * pixelRatio,
        rect.width * pixelRatio,
        rect.height * pixelRatio,
      );
    } else {
      context.drawImage(image, 0, 0, outWidth, outHeight);
    }
    drawn += 1;
  }
  if (drawn === 0) {
    throw new Error("Nem készült képernyőkép.");
  }
  return canvasToBlob(canvas);
}

async function composeSvg(options) {
  const { doc, win, imageByCanvas, fetchImpl, XMLSerializerCtor, ImageCtor, BlobCtor, URLApi } = options;
  const { viewWidth, viewHeight, outWidth, outHeight } = options;
  const clone = doc.documentElement.cloneNode(true);
  copyState(doc, clone);
  blankExcluded(doc, clone);
  const cloneCanvases = Array.from(clone.querySelectorAll?.("canvas") ?? []);
  const sourceCanvases = Array.from(doc.querySelectorAll?.("canvas") ?? []);
  for (let index = 0; index < cloneCanvases.length; index += 1) {
    const canvas = cloneCanvases[index];
    const source = sourceCanvases[index];
    const imageData = imageByCanvas.get(source);
    if (imageData === undefined) {
      continue;
    }
    const image = doc.createElement("img");
    for (const attribute of Array.from(canvas.attributes ?? [])) {
      image.setAttribute(attribute.name, attribute.value);
    }
    image.setAttribute("src", imageData);
    canvas.replaceWith?.(image);
  }
  for (const node of Array.from(clone.querySelectorAll?.(REMOVED) ?? [])) {
    node.remove?.();
  }
  for (const script of Array.from(clone.querySelectorAll?.("script") ?? [])) {
    script.remove?.();
  }
  const baseUrl = doc.baseURI ?? win?.location?.href ?? "http://localhost/";
  for (const link of Array.from(clone.querySelectorAll?.(LINK_SELECTOR) ?? [])) {
    const href = link.getAttribute?.("href");
    const absolute = typeof href === "string" ? resolveUrl(href, baseUrl, URLApi) : null;
    if (absolute === null || !sameOrigin(absolute, baseUrl, URLApi)) {
      link.remove?.();
      continue;
    }
    const response = await fetchImpl(absolute, { credentials: "same-origin" });
    if (!response || !response.ok) {
      throw new Error("A stíluslap nem tölthető be.");
    }
    const style = doc.createElement("style");
    style.textContent = await response.text();
    link.replaceWith?.(style);
  }
  for (const style of Array.from(clone.querySelectorAll?.("style") ?? [])) {
    style.textContent = await inlineCss(style.textContent ?? "", baseUrl, fetchImpl, URLApi);
  }
  for (const image of Array.from(clone.querySelectorAll?.("img") ?? [])) {
    const src = image.getAttribute?.("src");
    if (typeof src !== "string" || src === "" || src.startsWith("data:") || src.startsWith("blob:")) {
      continue;
    }
    const absolute = resolveUrl(src, baseUrl, URLApi);
    if (absolute !== null && sameOrigin(absolute, baseUrl, URLApi)) {
      image.setAttribute("src", await fetchDataUrl(fetchImpl, absolute));
    }
  }
  clone.setAttribute("xmlns", "http://www.w3.org/1999/xhtml");
  const serialized = new XMLSerializerCtor().serializeToString(clone);
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${viewWidth}" height="${viewHeight}">` +
    `<foreignObject width="100%" height="100%">${serialized}</foreignObject></svg>`;
  const blob = new BlobCtor([svg], { type: "image/svg+xml;charset=utf-8" });
  const image = await loadImage(await blobToDataUrl(blob), ImageCtor);
  const output = doc.createElement("canvas");
  output.width = outWidth;
  output.height = outHeight;
  const context = output.getContext("2d");
  if (context === null || typeof context.drawImage !== "function") {
    throw new Error("Nem készült képernyőkép.");
  }
  context.drawImage(image, 0, 0, outWidth, outHeight);
  return canvasToBlob(output);
}

export async function captureFeedback(options = {}) {
  const doc = options.document ?? globalThis.document;
  const win = options.window ?? doc?.defaultView ?? globalThis.window;
  const fetchImpl = options.fetchImpl ?? globalThis.fetch?.bind(globalThis);
  const render = typeof options.render === "function" ? options.render : () => {};
  const XMLSerializerCtor = options.XMLSerializer ?? globalThis.XMLSerializer;
  const ImageCtor = options.Image ?? globalThis.Image;
  const BlobCtor = options.Blob ?? globalThis.Blob;
  const URLApi = options.URL ?? globalThis.URL;
  const viewWidth = Math.max(1, Math.round(win?.innerWidth ?? doc?.documentElement?.clientWidth ?? 1280));
  const viewHeight = Math.max(1, Math.round(win?.innerHeight ?? doc?.documentElement?.clientHeight ?? 800));
  const pixelRatio = Math.min(Math.max(win?.devicePixelRatio ?? 1, 1), 2);
  const outWidth = Math.max(1, Math.round(viewWidth * pixelRatio));
  const outHeight = Math.max(1, Math.round(viewHeight * pixelRatio));
  render();
  const canvases = Array.from(doc?.querySelectorAll?.("canvas") ?? []);
  const snapshots = [];
  const imageByCanvas = new Map();
  for (const canvas of canvases) {
    try {
      const dataUrl = snapshotCanvas(doc, canvas);
      snapshots.push({ id: canvas.id ?? "", canvas, dataUrl });
      imageByCanvas.set(canvas, dataUrl);
    } catch {
      continue;
    }
  }
  try {
    const blob = await composeSvg({
      doc, win, snapshots, imageByCanvas, fetchImpl, XMLSerializerCtor, ImageCtor, BlobCtor, URLApi,
      viewWidth, viewHeight, outWidth, outHeight,
    });
    return { blob, capture: "full" };
  } catch {
    const blob = await fallbackPng({
      doc, snapshots, ImageCtor, outWidth, outHeight, pixelRatio,
    });
    return { blob, capture: "canvas" };
  }
}

export function createCapture(options = {}) {
  return () => captureFeedback(options);
}
