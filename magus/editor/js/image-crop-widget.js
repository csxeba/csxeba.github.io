import { el, button, nextId } from './dom.js';
import { helpButton } from './help-content.js';
import { MAX_SOURCE_IMAGE_BYTES, validateAssetUpload } from './asset-rules.js';
import { base64ToBytes, bytesToBase64 } from './pack-actions.js';
import {
  clampCrop,
  formatFileSize,
  imageTarget,
  initialCrop,
  moveCrop,
  outputRect,
  promptTemplates,
  validateImageDimensions,
  zoomCrop
} from './image-crop-model.js';

function campaignSlug(ctx) {
  const scope = ctx?.store?.state?.scope ?? '';
  if (!scope.startsWith('campaigns/')) return null;
  return scope.split('/')[1] ?? null;
}

function decodeText(bytes) {
  try {
    return new TextDecoder('utf-8', { fatal: false }).decode(bytes.subarray(0, 4096));
  } catch {
    return '';
  }
}

function encodeCanvas(canvas, quality = 0.82) {
  return new Promise((resolve) => {
    canvas.toBlob((webp) => {
      if (webp && webp.type === 'image/webp' && webp.size > 0) {
        resolve({ blob: webp, mime: 'image/webp', extension: 'webp' });
        return;
      }
      canvas.toBlob((jpeg) => {
        resolve({ blob: jpeg, mime: 'image/jpeg', extension: 'jpg' });
      }, 'image/jpeg', quality);
    }, 'image/webp', quality);
  });
}

function blobToBase64(blob) {
  return blob.arrayBuffer().then((buffer) => bytesToBase64(new Uint8Array(buffer)));
}

function loadImageSource(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => resolve({ image, url });
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('A fájl nem olvasható képként.'));
    };
    image.src = url;
  });
}

function copyText(text) {
  if (globalThis.navigator?.clipboard?.writeText) {
    return globalThis.navigator.clipboard.writeText(text);
  }
  return Promise.reject(new Error('A vágólap nem érhető el.'));
}

export function createImageCropWidget({
  kind,
  value = '',
  ctx,
  id = nextId('image'),
  fileBase = null,
  names = {},
  onChange = () => {}
}) {
  const target = imageTarget(kind);
  const campaign = campaignSlug(ctx);
  const root = el('div', { className: 'image-crop-widget', 'data-kind': kind });
  const pathInput = el('input', { type: 'text', id, 'data-key': 'value', placeholder: `pack:assets/${target.fileBase}.webp` });
  pathInput.value = value ?? '';
  const upload = el('button', { type: 'button', className: 'btn btn-sm btn-brass crop-upload' }, 'Kép feltöltése');
  const fileInput = el('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp', hidden: '' });
  const metaLine = el('p', { className: 'f-note crop-meta' }, `${target.label}: ${target.width}×${target.height} px, képarány ${target.aspect}`);
  const helpRow = el('div', { className: 'crop-help-row' });
  helpRow.append(helpButton('assets'));
  const message = el('p', { className: 'crop-message', role: 'status' });
  const stageCanvas = el('canvas', { className: 'crop-stage', tabindex: '0' });
  stageCanvas.setAttribute('aria-label', `${target.label} vágókeret. Nyilakkal mozgatható, plusz és mínusz gombbal nagyítható.`);
  const previewCanvas = el('canvas', { className: 'crop-preview' });
  previewCanvas.width = target.width;
  previewCanvas.height = target.height;
  const previewWrap = el('div', { className: 'crop-preview-wrap' });
  previewWrap.append(previewCanvas);
  const zoomOut = button('−', () => adjustZoom(1.25), 'btn btn-sm');
  zoomOut.setAttribute('aria-label', 'Kicsinyítés');
  const zoomIn = button('+', () => adjustZoom(0.8), 'btn btn-sm');
  zoomIn.setAttribute('aria-label', 'Nagyítás');
  const saveButton = el('button', { type: 'button', className: 'btn btn-sm btn-brass crop-save' }, 'Kép mentése');
  saveButton.disabled = true;
  const sizeLine = el('p', { className: 'f-note crop-size' }, 'Még nincs kész kép.');
  const promptBox = el('details', { className: 'crop-prompts' });
  promptBox.append(el('summary', {}, 'Prompt-sablon képgenerátorhoz'));
  const provider = el('select', { 'aria-label': 'Képgenerátor' });
  for (const [key, label] of [
    ['gemini', 'Gemini Nano Banana'],
    ['chatgpt', 'ChatGPT / GPT Image'],
    ['general', 'Általános / Midjourney']
  ]) {
    provider.append(el('option', { value: key }, label));
  }
  const promptArea = el('textarea', { readonly: '', rows: '5', className: 'crop-prompt-text' });
  const copyButton = button('Másolás', async () => {
    try {
      await copyText(promptArea.value);
      copyStatus.textContent = 'Vágólapra másolva.';
    } catch (failure) {
      promptArea.select();
      copyStatus.textContent = failure instanceof Error ? failure.message : 'A másolás nem sikerült.';
    }
  }, 'btn btn-sm');
  const copyStatus = el('p', { className: 'f-note' }, '');
  promptBox.append(el('div', { className: 'field' }, provider), promptArea, copyButton, copyStatus);

  const syncPrompt = () => {
    const texts = promptTemplates({
      kind,
      title: names.title ?? '',
      description: names.description ?? '',
      places: names.places ?? []
    });
    promptArea.value = texts[provider.value] ?? texts.general;
  };
  provider.addEventListener('change', syncPrompt);
  syncPrompt();

  const state = {
    image: null,
    imageUrl: null,
    crop: null,
    encoded: null,
    savedPath: null,
    revoked: false
  };

  function revokeUrl(url) {
    if (typeof url === 'string' && url.startsWith('blob:')) URL.revokeObjectURL(url);
  }
  function revokeAll() {
    if (state.revoked) return;
    state.revoked = true;
    revokeUrl(state.imageUrl);
  }
  globalThis.addEventListener?.('pagehide', revokeAll, { once: true });

  function drawStage() {
    if (!state.image || !state.crop) return;
    const maxWidth = 360;
    const maxHeight = 240;
    const scale = Math.min(maxWidth / state.image.naturalWidth, maxHeight / state.image.naturalHeight, 1);
    const width = Math.max(1, Math.round(state.image.naturalWidth * scale));
    const height = Math.max(1, Math.round(state.image.naturalHeight * scale));
    stageCanvas.width = width;
    stageCanvas.height = height;
    const context = stageCanvas.getContext('2d');
    if (!context) return;
    context.clearRect(0, 0, width, height);
    context.drawImage(state.image, 0, 0, width, height);
    const rect = {
      x: state.crop.x * scale,
      y: state.crop.y * scale,
      width: state.crop.width * scale,
      height: state.crop.height * scale
    };
    context.fillStyle = 'rgba(10, 7, 4, 0.62)';
    context.fillRect(0, 0, width, rect.y);
    context.fillRect(0, rect.y + rect.height, width, height - rect.y - rect.height);
    context.fillRect(0, rect.y, rect.x, rect.height);
    context.fillRect(rect.x + rect.width, rect.y, width - rect.x - rect.width, rect.height);
    context.strokeStyle = '#e9c16c';
    context.lineWidth = 2;
    context.strokeRect(rect.x, rect.y, rect.width, rect.height);
  }

  let encodeTimer = null;
  function renderPreview() {
    if (!state.image || !state.crop) return;
    drawStage();
    const rect = outputRect(state.crop, target);
    const context = previewCanvas.getContext('2d');
    if (!context) return;
    context.clearRect(0, 0, target.width, target.height);
    context.drawImage(state.image, rect.sx, rect.sy, rect.sw, rect.sh, 0, 0, target.width, target.height);
    saveButton.disabled = true;
    sizeLine.textContent = 'Kép előkészítése…';
    clearTimeout(encodeTimer);
    encodeTimer = setTimeout(async () => {
      const encoded = await encodeCanvas(previewCanvas);
      if (!encoded.blob) {
        message.textContent = 'A kép kódolása nem sikerült.';
        return;
      }
      state.encoded = encoded;
      sizeLine.textContent = `Mentésre kész: ${target.width}×${target.height} px, ${formatFileSize(encoded.blob.size)} (${encoded.extension.toUpperCase()}).`;
      saveButton.disabled = false;
    }, 50);
  }

  function applyCrop(next) {
    state.crop = next;
    renderPreview();
  }

  function adjustZoom(scale) {
    if (!state.image || !state.crop) return;
    applyCrop(zoomCrop(state.crop, state.image.naturalWidth, state.image.naturalHeight, target.ratio, scale));
  }

  function acceptImage(image, url, fileName) {
    revokeUrl(state.imageUrl);
    state.image = image;
    state.imageUrl = url;
    state.revoked = false;
    state.crop = initialCrop(image.naturalWidth, image.naturalHeight, target.ratio);
    state.encoded = null;
    state.savedPath = null;
    const check = validateImageDimensions({ width: image.naturalWidth, height: image.naturalHeight, kind });
    if (!check.ok) {
      message.textContent = check.error;
      message.dataset.tone = 'err';
      saveButton.disabled = true;
      return;
    }
    message.textContent = check.warning ?? '';
    message.dataset.tone = check.warning ? 'warn' : 'ok';
    metaLine.textContent = `${fileName} · ${image.naturalWidth}×${image.naturalHeight} px → ${target.width}×${target.height} px (${target.aspect})`;
    renderPreview();
  }

  async function handleFile(file) {
    message.textContent = '';
    const bytes = new Uint8Array(await file.arrayBuffer());
    const problem = validateAssetUpload({
      name: file.name,
      type: file.type,
      bytes: bytes.length,
      text: decodeText(bytes),
      maxBytes: MAX_SOURCE_IMAGE_BYTES
    });
    if (problem) {
      message.textContent = problem;
      message.dataset.tone = 'err';
      return;
    }
    let loaded;
    try {
      loaded = await loadImageSource(file);
    } catch (error) {
      message.textContent = error instanceof Error ? error.message : 'A kép nem olvasható.';
      message.dataset.tone = 'err';
      return;
    }
    acceptImage(loaded.image, loaded.url, file.name);
  }

  upload.addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', () => {
    const file = fileInput.files?.[0];
    fileInput.value = '';
    if (file) void handleFile(file);
  });

  let dragging = null;
  const pointerToSource = (event) => {
    const box = stageCanvas.getBoundingClientRect();
    const sx = state.image.naturalWidth / box.width;
    const sy = state.image.naturalHeight / box.height;
    return {
      x: (event.clientX - box.left) * sx,
      y: (event.clientY - box.top) * sy
    };
  };
  stageCanvas.addEventListener('pointerdown', (event) => {
    if (!state.image || !state.crop) return;
    if (event.button !== undefined && event.button !== 0) return;
    stageCanvas.setPointerCapture?.(event.pointerId);
    dragging = { id: event.pointerId, ...pointerToSource(event) };
  });
  stageCanvas.addEventListener('pointermove', (event) => {
    if (!dragging || event.pointerId !== dragging.id || !state.image || !state.crop) return;
    const point = pointerToSource(event);
    applyCrop(
      moveCrop(
        state.crop,
        state.image.naturalWidth,
        state.image.naturalHeight,
        target.ratio,
        dragging.x - point.x,
        dragging.y - point.y
      )
    );
    dragging = { id: event.pointerId, ...point };
  });
  const stopDrag = (event) => {
    if (dragging && event.pointerId === dragging.id) dragging = null;
  };
  stageCanvas.addEventListener('pointerup', stopDrag);
  stageCanvas.addEventListener('pointercancel', stopDrag);
  stageCanvas.addEventListener('wheel', (event) => {
    if (!state.image) return;
    event.preventDefault();
    adjustZoom(event.deltaY > 0 ? 1.12 : 0.89);
  }, { passive: false });
  stageCanvas.addEventListener('keydown', (event) => {
    if (!state.image || !state.crop) return;
    const step = Math.max(12, state.crop.width * 0.04);
    const moves = { ArrowLeft: [step, 0], ArrowRight: [-step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] };
    if (moves[event.key]) {
      event.preventDefault();
      const [dx, dy] = moves[event.key];
      applyCrop(moveCrop(state.crop, state.image.naturalWidth, state.image.naturalHeight, target.ratio, dx, dy));
    } else if (event.key === '+' || event.key === '=') {
      event.preventDefault();
      adjustZoom(0.85);
    } else if (event.key === '-' || event.key === '_') {
      event.preventDefault();
      adjustZoom(1.18);
    }
  });

  let touchDistance = null;
  stageCanvas.addEventListener('touchmove', (event) => {
    if (!state.image || event.touches.length !== 2) return;
    event.preventDefault();
    const [a, b] = event.touches;
    const distance = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
    if (touchDistance !== null && isinstanceNumber(distance)) {
      adjustZoom(touchDistance / distance);
    }
    touchDistance = distance;
  }, { passive: false });
  stageCanvas.addEventListener('touchend', () => {
    touchDistance = null;
  });

  saveButton.addEventListener('click', async () => {
    if (!state.image || !state.crop || !state.encoded || !campaign) {
      if (!campaign) message.textContent = 'Saját kép csak kampány küldetéséhez tölthető fel.';
      return;
    }
    const baseName = fileBase ?? target.fileBase;
    const file = `${baseName}.${state.encoded.extension}`;
    const assetPath = `assets/${file}`;
    const data = await blobToBase64(state.encoded.blob);
    const asset = {
      campaign,
      path: assetPath,
      mime: state.encoded.mime,
      bytes: state.encoded.blob.size,
      data,
      license: 'CC-BY-SA-4.0',
      source: 'Saját feltöltés',
      author: ctx.project?.manifest?.author ?? 'Szerző',
      declared: false
    };
    try {
      await ctx.projectStore?.saveAsset?.(ctx.projectId, asset);
    } catch (error) {
      message.textContent = error instanceof Error ? error.message : 'Az asset mentése nem sikerült.';
      message.dataset.tone = 'err';
      return;
    }
    state.savedPath = assetPath;
    pathInput.value = `pack:assets/${file}`;
    onChange(pathInput.value);
    message.textContent = `Mentve: ${pathInput.value} (${formatFileSize(state.encoded.blob.size)}).`;
    message.dataset.tone = 'ok';
  });

  pathInput.addEventListener('change', () => onChange(pathInput.value));

  async function loadExisting() {
    if (!campaign || !ctx.projectStore?.listAssets) return;
    const raw = pathInput.value.trim();
    if (!raw.startsWith('pack:assets/')) return;
    const path = `assets/${raw.slice('pack:assets/'.length)}`;
    try {
      const assets = await ctx.projectStore.listAssets(ctx.projectId);
      const record = assets.find((asset) => asset.campaign === campaign && asset.path === path);
      if (!record?.data) return;
      const blob = new Blob([base64ToBytes(record.data)], { type: record.mime || 'image/webp' });
      const url = URL.createObjectURL(blob);
      const image = new Image();
      image.onload = () => {
        if (state.image) {
          URL.revokeObjectURL(url);
          return;
        }
        state.image = image;
        state.imageUrl = url;
        state.crop = initialCrop(image.naturalWidth, image.naturalHeight, target.ratio);
        renderPreview();
      };
      image.onerror = () => URL.revokeObjectURL(url);
      image.src = url;
    } catch {
      return;
    }
  }

  const row = el('div', { className: 'image-crop-fields' });
  row.append(makeFieldLike('Kép elérési útja', pathInput), upload, fileInput);
  const controls = el('div', { className: 'crop-controls' });
  controls.append(zoomOut, zoomIn);
  const editor = el('div', { className: 'crop-editor' });
  editor.append(stageCanvas, controls);
  const workspace = el('div', { className: 'crop-workspace' });
  workspace.append(editor, previewWrap);
  root.append(metaLine, row, message, workspace, sizeLine, saveButton, promptBox);
  void loadExisting();
  root.prepend(helpRow);
  return root;
}

function isinstanceNumber(value) {
  return typeof value === 'number' && Number.isFinite(value) && value > 0;
}

function makeFieldLike(label, input) {
  const wrap = el('div', { className: 'field' });
  const caption = el('label', { for: input.id }, label);
  wrap.append(caption, input);
  return wrap;
}
