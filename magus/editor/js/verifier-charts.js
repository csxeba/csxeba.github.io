export const ENCOUNTER_KIND_LABELS = {
  wins: 'győzelem',
  defeats: 'vereség',
  surrenders: 'megadás',
  draws: 'döntetlen',
  timeouts: 'időtúllépés'
};

export const PATH_KIND_LABELS = {
  victories: 'győzelem',
  defeats: 'vereség',
  stuck: 'elakadás'
};

export const CHART_TITLES = {
  encounters: 'Encounterek kimenetele',
  heroTrend: 'Hősök EP/FP alakulása (medián, min–max)',
  paths: 'Útvonalak kimenetele'
};

export const AI_SELECTOR_LABEL = 'AI szint';
export const NO_DATA_TEXT = 'Nincs adat';

const ENCOUNTER_KINDS = ['wins', 'defeats', 'surrenders', 'draws', 'timeouts'];
const PATH_KINDS = ['victories', 'defeats', 'stuck'];
const SVG_NS = 'http://www.w3.org/2000/svg';

function pickStats(stats) {
  return { min: stats.min, median: stats.median, max: stats.max };
}

export function truncateLabel(text, max) {
  const chars = Array.from(String(text));
  if (chars.length <= max) return String(text);
  return `${chars.slice(0, Math.max(max - 1, 0)).join('')}…`;
}

export function encounterOutcomeSeries(report, ai) {
  const encounters = (report?.encounters ?? []).filter((row) => row.ai === ai);
  return encounters.map((row) => {
    const parts = ENCOUNTER_KINDS.map((kind) => ({ kind, count: row[kind] ?? 0 }));
    const total = parts.reduce((sum, part) => sum + part.count, 0);
    return {
      label: `${row.scene_id} · ${row.encounter_id}`,
      shortLabel: row.encounter_id,
      total,
      parts
    };
  });
}

export function heroTrendSeries(report, ai) {
  const encounters = (report?.encounters ?? []).filter((row) => row.ai === ai);
  const byHero = new Map();
  for (const row of encounters) {
    const label = `${row.scene_id} · ${row.encounter_id}`;
    const shortLabel = row.encounter_id;
    for (const hero of row.heroes ?? []) {
      if (!byHero.has(hero.hero_id)) byHero.set(hero.hero_id, []);
      byHero.get(hero.hero_id).push({
        label,
        shortLabel,
        ep: pickStats(hero.ep),
        fp: pickStats(hero.fp)
      });
    }
  }
  return [...byHero.entries()].map(([heroId, points]) => ({ heroId, points }));
}

export function pathOutcomeSeries(report, ai) {
  const paths = (report?.paths ?? []).filter((row) => row.ai === ai);
  return paths.map((row) => {
    const parts = PATH_KINDS.map((kind) => ({ kind, count: row[kind] ?? 0 }));
    const total = parts.reduce((sum, part) => sum + part.count, 0);
    return {
      label: row.label || row.plan_id,
      total,
      parts
    };
  });
}

function htmlEl(tag, attrs = {}, text = null) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (key === 'className') node.className = value;
    else if (value !== null && value !== undefined) node.setAttribute(key, String(value));
  }
  if (text !== null) node.textContent = text;
  return node;
}

function svgEl(tag, attrs = {}, text = null) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (key === 'class') node.setAttribute('class', value);
    else if (value !== null && value !== undefined) node.setAttribute(key, String(value));
  }
  if (text !== null) node.textContent = text;
  return node;
}

export function renderStackedBars(series, kindLabels) {
  const width = 560;
  const labelWidth = 170;
  const barWidth = 320;
  const rowHeight = 26;
  const top = 6;
  const height = Math.max(series.length * rowHeight + top * 2, 20);
  const svg = svgEl('svg', {
    class: 'chart-svg chart-bars',
    viewBox: `0 0 ${width} ${height}`,
    role: 'img'
  });
  series.forEach((row, index) => {
    const y = top + index * rowHeight;
    svg.append(
      svgEl(
        'text',
        { class: 'chart-label', x: 0, y: y + 15 },
        truncateLabel(row.shortLabel ?? row.label, 24)
      ),
      svgEl('rect', {
        class: 'chart-track',
        x: labelWidth,
        y: y + 2,
        width: barWidth,
        height: 14,
        rx: 2
      })
    );
    let cursor = labelWidth;
    for (const part of row.parts) {
      if (part.count <= 0) continue;
      const segmentWidth = row.total > 0 ? (part.count / row.total) * barWidth : 0;
      const rect = svgEl('rect', {
        class: `chart-bar chart-kind-${part.kind}`,
        x: cursor,
        y: y + 2,
        width: segmentWidth,
        height: 14,
        rx: 2
      });
      rect.append(
        svgEl(
          'title',
          {},
          `${row.label}: ${kindLabels[part.kind] ?? part.kind} – ${part.count}`
        )
      );
      svg.append(rect);
      cursor += segmentWidth;
    }
    svg.append(
      svgEl(
        'text',
        {
          class: 'chart-label chart-total',
          x: width - 8,
          y: y + 15,
          'text-anchor': 'end'
        },
        String(row.total)
      )
    );
  });
  return svg;
}

function renderHeroSvg(hero) {
  const points = hero.points ?? [];
  if (points.length === 0) {
    return htmlEl('div', { className: 'chart-empty' }, NO_DATA_TEXT);
  }
  const width = 400;
  const height = 200;
  const left = 80;
  const right = 14;
  const top = 12;
  const bottom = 68;
  const plotWidth = width - left - right;
  const plotHeight = height - top - bottom;
  const mins = [];
  const maxs = [];
  for (const point of points) {
    mins.push(point.ep.min, point.fp.min);
    maxs.push(point.ep.max, point.fp.max);
  }
  const yMin = Math.min(0, ...mins);
  const yMax = Math.max(1, ...maxs);
  const range = yMax - yMin || 1;
  const xPos = (index) =>
    points.length === 1
      ? left + plotWidth / 2
      : left + (index * plotWidth) / (points.length - 1);
  const yPos = (value) => top + ((yMax - value) / range) * plotHeight;
  const svg = svgEl('svg', {
    class: 'chart-svg chart-hero-svg',
    viewBox: `0 0 ${width} ${height}`,
    role: 'img'
  });
  svg.append(
    svgEl('line', {
      class: 'chart-axis-line',
      x1: left,
      y1: top,
      x2: left,
      y2: top + plotHeight
    }),
    svgEl('line', {
      class: 'chart-axis-line',
      x1: left,
      y1: top + plotHeight,
      x2: left + plotWidth,
      y2: top + plotHeight
    }),
    svgEl('text', { class: 'chart-axis', x: left - 4, y: top + 4, 'text-anchor': 'end' }, String(yMax)),
    svgEl(
      'text',
      { class: 'chart-axis', x: left - 4, y: top + plotHeight, 'text-anchor': 'end' },
      String(yMin)
    )
  );
  points.forEach((point, index) => {
    const x = xPos(index);
    const y = top + plotHeight + 10;
    svg.append(
      svgEl(
        'text',
        {
          class: 'chart-axis chart-x-label',
          x,
          y,
          'text-anchor': 'end',
          transform: `rotate(-35 ${x} ${y})`
        },
        truncateLabel(point.shortLabel ?? point.label, 16)
      )
    );
  });
  for (const key of ['ep', 'fp']) {
    const upper = points
      .map((point, index) => `${xPos(index)},${yPos(point[key].max)}`)
      .join(' ');
    const lower = points
      .map((point, index) => `${xPos(index)},${yPos(point[key].min)}`)
      .reverse()
      .join(' ');
    svg.append(
      svgEl('polygon', {
        class: `chart-band chart-band-${key}`,
        points: `${upper} ${lower}`
      })
    );
  }
  for (const key of ['ep', 'fp']) {
    const linePoints = points
      .map((point, index) => `${xPos(index)},${yPos(point[key].median)}`)
      .join(' ');
    svg.append(
      svgEl('polyline', {
        class: `chart-line chart-line-${key}`,
        points: linePoints
      })
    );
  }
  points.forEach((point, index) => {
    const title = `${hero.heroId} · ${point.label} · EP: min ${point.ep.min}, medián ${point.ep.median}, max ${point.ep.max} · FP: min ${point.fp.min}, medián ${point.fp.median}, max ${point.fp.max}`;
    for (const key of ['ep', 'fp']) {
      const dot = svgEl('circle', {
        class: `chart-point chart-point-${key}`,
        cx: xPos(index),
        cy: yPos(point[key].median),
        r: 3
      });
      dot.append(svgEl('title', {}, title));
      svg.append(dot);
    }
  });
  return svg;
}

export function renderHeroTrend(heroSeries) {
  const root = htmlEl('div', { className: 'chart-hero-trends' });
  for (const hero of heroSeries) {
    const card = htmlEl('div', { className: 'chart-hero' });
    const header = htmlEl('div', { className: 'chart-hero-title' }, hero.heroId);
    const legend = htmlEl('div', { className: 'chart-legend' });
    legend.append(
      htmlEl('span', { className: 'chart-legend-ep' }, 'EP'),
      htmlEl('span', { className: 'chart-legend-fp' }, 'FP')
    );
    header.append(legend);
    card.append(header, renderHeroSvg(hero));
    root.append(card);
  }
  return root;
}

function resolveTiers(report) {
  const tiers = report?.ai_tiers ?? [];
  if (tiers.length > 0) return tiers;
  const seen = [];
  const rows = [...(report?.encounters ?? []), ...(report?.paths ?? [])];
  for (const row of rows) {
    if (row.ai && !seen.includes(row.ai)) seen.push(row.ai);
  }
  return seen;
}

function appendSection(parent, title, content) {
  const section = htmlEl('section', { className: 'chart-section' });
  section.append(htmlEl('h3', { className: 'chart-title' }, title), content);
  parent.append(section);
}

export function renderE2eCharts(report) {
  const root = htmlEl('div', { className: 'verifier-charts' });
  const tiers = resolveTiers(report);
  if (tiers.length === 0) {
    root.append(htmlEl('div', { className: 'chart-empty' }, NO_DATA_TEXT));
    return root;
  }
  let current = tiers[0];
  let select = null;
  if (tiers.length > 1) {
    const control = htmlEl('label', { className: 'chart-ai-select' });
    control.append(htmlEl('span', {}, AI_SELECTOR_LABEL));
    select = htmlEl('select', {});
    for (const tier of tiers) {
      select.append(htmlEl('option', { value: tier }, tier));
    }
    select.value = current;
    control.append(select);
    root.append(control);
  }
  const body = htmlEl('div', { className: 'chart-body' });
  root.append(body);
  const draw = (ai) => {
    body.replaceChildren();
    const encounterSeries = encounterOutcomeSeries(report, ai);
    appendSection(
      body,
      CHART_TITLES.encounters,
      encounterSeries.length === 0
        ? htmlEl('div', { className: 'chart-empty' }, NO_DATA_TEXT)
        : renderStackedBars(encounterSeries, ENCOUNTER_KIND_LABELS)
    );
    const heroSeries = heroTrendSeries(report, ai);
    appendSection(
      body,
      CHART_TITLES.heroTrend,
      heroSeries.length === 0
        ? htmlEl('div', { className: 'chart-empty' }, NO_DATA_TEXT)
        : renderHeroTrend(heroSeries)
    );
    const pathSeries = pathOutcomeSeries(report, ai);
    appendSection(
      body,
      CHART_TITLES.paths,
      pathSeries.length === 0
        ? htmlEl('div', { className: 'chart-empty' }, NO_DATA_TEXT)
        : renderStackedBars(pathSeries, PATH_KIND_LABELS)
    );
  };
  if (select) {
    select.addEventListener('change', () => {
      current = select.value;
      draw(current);
    });
  }
  draw(current);
  return root;
}
