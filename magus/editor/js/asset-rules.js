export const ASSET_LICENSES = ['CC-BY-SA-4.0', 'CC0-1.0'];
export const MAX_ASSET_FILES_PER_CAMPAIGN = 50;
export const MAX_ASSET_BYTES = 2 * 1024 * 1024;
export const MAX_SOURCE_IMAGE_BYTES = 25 * 1024 * 1024;
export const MAX_CAMPAIGN_PACKAGE_BYTES = 15 * 1024 * 1024;
export const MAX_CAMPAIGN_PACK_BYTES = 30 * 1024 * 1024;
export const ALLOWED_ASSET_EXTENSIONS = ['webp', 'png', 'jpg', 'jpeg', 'ogg', 'mp3', 'glb'];
export const FORBIDDEN_ASSET_EXTENSIONS = [
  'svg', 'svgz', 'js', 'mjs', 'cjs', 'html', 'htm', 'css', 'sh', 'bash', 'bat', 'cmd',
  'ps1', 'py', 'php', 'pl', 'rb', 'exe', 'dll', 'jar', 'wasm'
];

const FORBIDDEN_CONTENT = [
  /<\s*script[\s>]/i,
  /<\s*svg[\s>]/i,
  /<!doctype\s+svg/i,
  /javascript\s*:/i,
  /^#!\s*\//,
  /\bon(?:load|error|click)\s*=/i
];

export function extensionOf(name) {
  const match = /\.([^./\\]+)$/.exec(String(name ?? '').toLowerCase());
  return match ? match[1] : '';
}

export function formatBytes(bytes) {
  const value = Number(bytes) || 0;
  if (value < 1024) return `${value} B`;
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KiB`;
  return `${(value / (1024 * 1024)).toFixed(2)} MiB`;
}

export function validateAssetUpload({ name, type = '', bytes = 0, text = '', maxBytes = MAX_ASSET_BYTES }) {
  const extension = extensionOf(name);
  if (FORBIDDEN_ASSET_EXTENSIONS.includes(extension)) {
    return `A(z) .${extension} fájl típusa nem engedélyezett: SVG és programkód nem tölthető fel.`;
  }
  if (!ALLOWED_ASSET_EXTENSIONS.includes(extension)) {
    return `Nem engedélyezett fájltípus: .${extension || 'ismeretlen'}. Engedélyezett: ${ALLOWED_ASSET_EXTENSIONS.join(', ')}.`;
  }
  const mime = String(type ?? '').toLowerCase();
  if (mime.includes('svg') || mime.includes('javascript') || mime.includes('html')) {
    return 'Ez a fájl típusa nem engedélyezett (SVG vagy programkód).';
  }
  const sample = String(text ?? '').slice(0, 4096);
  if (FORBIDDEN_CONTENT.some((pattern) => pattern.test(sample))) {
    return 'A fájl tartalma SVG-re vagy programkódra emlékeztet, ezért nem tölthető fel.';
  }
  if (bytes > maxBytes) {
    return `A fájl legfeljebb ${formatBytes(maxBytes)} lehet.`;
  }
  return null;
}

export function declarationProblems(assets, rows) {
  const problems = [];
  for (const asset of assets) {
    const row = rows?.[asset.key] ?? {};
    if (!ASSET_LICENSES.includes(row.license)) problems.push(`${asset.path}: válassz licencet.`);
    if (typeof row.source !== 'string' || row.source.trim() === '') {
      problems.push(`${asset.path}: add meg a forrást.`);
    }
    if (typeof row.author !== 'string' || row.author.trim() === '') {
      problems.push(`${asset.path}: add meg a szerzőt.`);
    }
    if (row.checked !== true) problems.push(`${asset.path}: jelöld, hogy jogszerűen használhatod.`);
  }
  return problems;
}

export function exportLimits(campaignCount) {
  const pack = campaignCount > 1;
  return {
    maxFilesPerCampaign: MAX_ASSET_FILES_PER_CAMPAIGN,
    maxAssetBytes: MAX_ASSET_BYTES,
    maxPackageBytes: pack ? MAX_CAMPAIGN_PACK_BYTES : MAX_CAMPAIGN_PACKAGE_BYTES
  };
}

export function assetBase64Blob(record, blobToBase64) {
  if (typeof record.data === 'string' && record.data !== '') return Promise.resolve(record.data);
  return blobToBase64(record.bytes);
}
