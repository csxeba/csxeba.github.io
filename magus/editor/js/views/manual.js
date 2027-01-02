import { el, button } from '../dom.js';
import { formatHash, parseHash } from '../url-state.js';
import { buildManualChapters } from '../manual-content.js';
import { highlightParts, searchManual, tokenize } from '../manual-search.js';

function currentChapter(chapters, hash) {
  const wanted = parseHash(hash).chapter;
  return chapters.find((chapter) => chapter.id === wanted) ?? chapters[0] ?? null;
}

function highlighted(text, tokens) {
  const node = el('span', { className: 'manual-text' });
  for (const part of highlightParts(text, tokens)) {
    if (part.match) node.append(el('mark', {}, part.text));
    else node.append(document.createTextNode(part.text));
  }
  return node;
}

function linesNode(text) {
  const box = el('div', { className: 'manual-lines' });
  for (const line of String(text ?? '').split('\n')) {
    if (line.trim() === '') continue;
    box.append(el('p', {}, line));
  }
  return box;
}

export function render(container, ctx) {
  const reference = ctx.store.reference;
  const chapters = buildManualChapters(reference);
  const root = el('div', { className: 'manual-view' });
  const bar = el('div', { className: 'pane-bar manual-bar' });
  const title = el('h2', {}, 'Kézikönyv');
  const search = el('input', {
    type: 'search',
    className: 'manual-search',
    placeholder: 'Keresés a kézikönyvben…',
    'aria-label': 'Keresés a kézikönyvben',
    'data-key': 'manual-search'
  });
  bar.append(title, search);
  const layout = el('div', { className: 'manual-layout' });
  const toc = el('nav', { className: 'manual-toc', 'aria-label': 'A kézikönyv fejezetei' });
  const content = el('div', { className: 'pane-scroll manual-content' });
  layout.append(toc, content);
  root.append(bar, layout);
  container.replaceChildren(root);

  let activeChapter = currentChapter(chapters, globalThis.location?.hash ?? '');

  function updateHash(chapterId) {
    const scope = ctx.store.state.scope;
    const hash = formatHash({ scope, view: 'manual', chapter: chapterId });
    if (globalThis.location) globalThis.location.hash = hash;
  }

  function drawToc() {
    toc.replaceChildren();
    const list = el('div', { className: 'manual-toc-list' });
    for (const chapter of chapters) {
      const item = button(chapter.title, () => {
        search.value = '';
        activeChapter = chapter;
        updateHash(chapter.id);
        drawContent();
        drawToc();
      }, `manual-toc-item${chapter.id === activeChapter?.id ? ' is-active' : ''}`);
      item.dataset.chapter = chapter.id;
      if (chapter.id === activeChapter?.id) item.setAttribute('aria-current', 'page');
      list.append(item);
    }
    toc.append(list);
  }

  function drawChapter(chapter, tokens = []) {
    content.replaceChildren();
    if (!chapter) {
      content.append(el('p', { className: 'view-placeholder' }, 'A kézikönyv nem érhető el.'));
      return;
    }
    const header = el('header', { className: 'manual-chapter-head' });
    header.append(el('h2', {}, chapter.title));
    content.append(header);
    for (const block of chapter.blocks) {
      const section = el('section', { className: 'manual-block', id: `manual-${chapter.id}-${block.id}` });
      if (block.title) section.append(el('h3', {}, block.title));
      const body = linesNode(block.text);
      if (tokens.length) {
        body.replaceChildren(...String(block.text ?? '').split('\n').filter((line) => line.trim() !== '').map((line) => {
          const p = el('p');
          p.append(highlighted(line, tokens));
          return p;
        }));
      }
      section.append(body);
      content.append(section);
    }
  }

  function drawResults(query) {
    const tokens = tokenize(query);
    const results = searchManual(chapters, query);
    content.replaceChildren();
    const header = el('div', { className: 'manual-results-head' });
    header.append(el('h2', {}, 'Keresés'), el('p', { role: 'status' }, `${results.length} találat`));
    content.append(header);
    if (!results.length) {
      content.append(el('p', { className: 'view-placeholder' }, 'Nincs találat. Próbálj rövidebb szót vagy más szóeleji formát.'));
      return;
    }
    for (const result of results) {
      const card = el('article', { className: `manual-result${result.titleMatch ? ' is-title-match' : ''}` });
      const jump = button(result.title || result.chapterTitle, () => {
        search.value = '';
        activeChapter = chapters.find((chapter) => chapter.id === result.chapterId) ?? activeChapter;
        updateHash(result.chapterId);
        drawContent();
        drawToc();
        globalThis.requestAnimationFrame?.(() => {
          const target = document.getElementById?.(`manual-${result.chapterId}-${result.blockId}`);
          target?.scrollIntoView?.({ block: 'start' });
        });
      }, 'manual-result-title');
      jump.dataset.chapter = result.chapterId;
      card.append(jump);
      if (result.chapterTitle && result.title !== result.chapterTitle) {
        card.append(el('span', { className: 'manual-result-chapter' }, result.chapterTitle));
      }
      const snippet = el('p', { className: 'manual-result-snippet' });
      snippet.append(highlighted(result.snippet, tokens));
      card.append(snippet);
      content.append(card);
    }
  }

  function drawContent() {
    const query = search.value.trim();
    if (query) drawResults(query);
    else drawChapter(activeChapter);
  }

  function syncFromHash() {
    const chapter = currentChapter(chapters, globalThis.location?.hash ?? '');
    if (chapter && chapter.id !== activeChapter?.id) {
      activeChapter = chapter;
      drawToc();
      drawContent();
    }
  }

  search.addEventListener('input', () => {
    drawResults(search.value);
  });
  globalThis.window?.addEventListener?.('hashchange', syncFromHash);
  drawToc();
  drawContent();
  if (search.value) drawResults(search.value);

  return () => {
    globalThis.window?.removeEventListener?.('hashchange', syncFromHash);
  };
}
