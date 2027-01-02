import { el, button } from './dom.js';
import { downloadBlob } from './pack-actions.js';

export const AGENTS_FILE = 'AGENTS.md';
export const AGENTS_URL = new URL('../AGENTS.md', import.meta.url).href;

export function packageLink(staticConfig) {
  const url = staticConfig?.editorPackUrl;
  if (typeof url !== 'string' || !/^https?:\/\//.test(url)) return null;
  return { url, name: new URL(url).pathname.split('/').pop() };
}

export async function downloadAgentsMd({
  url = AGENTS_URL,
  fetchImpl = (...args) => globalThis.fetch(...args),
  save = downloadBlob
} = {}) {
  const response = await fetchImpl(url, { cache: 'no-store' });
  if (!response?.ok) {
    throw new Error(`Az AGENTS.md nem érhető el (${response?.status ?? 'hiba'}).`);
  }
  save(await response.blob(), AGENTS_FILE);
  return AGENTS_FILE;
}

export function openAiAssistantDialog(ctx) {
  const pack = packageLink(ctx.staticConfig);
  const body = el('div', { className: 'pack-dialog assistant-dialog' });
  body.append(
    el('p', {}, 'A saját AI-ügynököddel (Claude Code, Gemini CLI vagy Codex CLI) is készíthetsz kampányt. Ehhez a szerkesztő helyi változata kell, amely a te gépeden fut.'),
    el('p', {}, pack
      ? 'Töltsd le az AGENTS.md fájlt egy üres mappába, és indítsd el ott az ügynököt. A fájl alapján letölti és ellenőrzi a helyi szerkesztőt, majd elindítja. A kész kampányt .maguspack fájlként töltheted be ide.'
      : 'A helyi szerkesztőcsomag még nem jelent meg, ezért az AGENTS.md egyelőre csak rövid tájékoztatót tartalmaz.')
  );
  const status = el('p', { className: 'form-error', role: 'alert' });
  const download = button('AGENTS.md letöltése', async () => {
    status.textContent = '';
    try {
      await downloadAgentsMd();
      ctx.toast?.('Az AGENTS.md letöltve.', 'ok');
    } catch (error) {
      status.textContent = error instanceof Error ? error.message : 'Az AGENTS.md letöltése nem sikerült.';
    }
  }, 'btn btn-brass');
  const handle = ctx.sheet({ title: 'AI asszisztens (AGENTS.md)', body });
  const actions = el('div', { className: 'row-inline' });
  actions.append(download, button('Bezárás', () => handle.close(), 'btn btn-sm'));
  body.append(actions);
  if (pack) {
    const line = el('p', {}, 'Helyi szerkesztőcsomag: ');
    line.append(el('a', { href: pack.url, download: pack.name }, pack.name));
    body.append(line);
  }
  body.append(status);
  return handle;
}
