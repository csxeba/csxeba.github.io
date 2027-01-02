import { isCast } from "./anim-model.js";
import { castingSide, chestAt, feetAt, handAt, point, weaponTip } from "./power-fx-anchors.js";
import { createAuras } from "./power-fx-auras.js";
import { createImpact, createSpell } from "./power-fx-spells.js";
import { drawSeams, gateRift, leavingRift, wordWave } from "./power-fx-rift.js";
import { createStage } from "./power-fx-stage.js";

export const POWER_ELEMENTS = ["fire", "lightning", "holy", "dark", "mind"];
export const POWER_SHAPES = ["self", "touch", "bolt", "chain", "burst", "line", "zone"];

const DEFAULT_ELEMENT = "mind";
const DEFAULT_SHAPE = "self";

const INTERVENER_FX = new Set(["intervener_gate", "intervener_word", "intervener_leave"]);
const MAX_EFFECTS = 8;
const CHAIN_MS = 4000;

export function prefersReducedMotion(win = globalThis) {
  return Boolean(
    win !== null &&
      win !== undefined &&
      typeof win.matchMedia === "function" &&
      win.matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
}

export function elementOf(data) {
  const value = data?.element;
  return POWER_ELEMENTS.includes(value) ? value : DEFAULT_ELEMENT;
}

export function shapeOf(data) {
  const value = data?.shape;
  return POWER_SHAPES.includes(value) ? value : DEFAULT_SHAPE;
}

export function powerFxSpec(eventOrData) {
  const data =
    eventOrData !== null &&
    typeof eventOrData === "object" &&
    eventOrData.data !== null &&
    typeof eventOrData.data === "object"
      ? eventOrData.data
      : (eventOrData ?? {});
  return { element: elementOf(data), shape: shapeOf(data) };
}

function cellPoint(cell) {
  return { x: cell[0] + 0.5, y: 0, z: cell[1] + 0.5 };
}

function averagePoint(cells) {
  const sum = { x: 0, y: 0, z: 0 };
  for (const cell of cells) {
    sum.x += (cell[0] + 0.5) / cells.length;
    sum.z += (cell[1] + 0.5) / cells.length;
  }
  return sum;
}

function viewOf(views, id) {
  return typeof id === "string" ? (views?.get(id) ?? null) : null;
}

function castOf(event, data, fighterViews, shape) {
  const actor = viewOf(fighterViews, event.actor);
  const target = viewOf(fighterViews, event.target ?? data.target);
  const cells = Array.isArray(data.cells) ? data.cells.filter((cell) => Array.isArray(cell)) : [];
  const origin = actor === null ? { x: 0.5, y: 0, z: 0.5 } : feetAt(actor, point());
  let center = null;
  if (Array.isArray(data.cell)) {
    center = cellPoint(data.cell);
  } else if (Array.isArray(data.center)) {
    center = cellPoint(data.center);
  } else if (cells.length > 0) {
    center = averagePoint(cells);
  } else if (target !== null && shape !== "self") {
    center = feetAt(target, point());
  }
  return {
    actor,
    target,
    cells,
    origin,
    center: center ?? { ...origin },
    intensity: Number.isFinite(data.intensity) ? data.intensity : null,
    missed: data.reason === "missed" || data.hit === false,
    source: (out) => {
      if (actor === null) {
        out.x = origin.x;
        out.y = 0.7;
        out.z = origin.z;
        return out;
      }
      return handAt(actor, castingSide(actor, center ?? origin), out);
    },
  };
}

export function createPowerFx({
  scene = null,
  reducedMotion = prefersReducedMotion(),
  now = () => (typeof performance !== "undefined" ? performance.now() : Date.now()),
} = {}) {
  const hasScene = scene !== null && scene !== undefined;
  const enabled = reducedMotion !== true && hasScene;
  let stage = enabled ? createStage(scene) : null;
  let auras = enabled ? createAuras(stage) : null;
  const active = [];
  let lastUpdate = now();
  let chain = null;
  let disposed = false;

  function start(effect) {
    if (active.length >= MAX_EFFECTS) {
      active.shift();
    }
    active.push({ ...effect, start: now() });
    return active[active.length - 1];
  }

  function chainFrom(cast, event) {
    const time = now();
    const linked = chain !== null && chain.actor === event.actor && time - chain.time < CHAIN_MS;
    const previous = linked ? chain.target : null;
    if (cast.target !== null) {
      chain = { actor: event.actor, target: cast.target, time };
    }
    return previous;
  }

  function playIntervener(event, fighterViews, progress) {
    const caster = viewOf(fighterViews, event.actor);
    if (event.type === "intervener_leave" && (caster === null || !enabled)) {
      return null;
    }
    stage ??= createStage(scene);
    if (event.type === "intervener_gate") {
      return start(gateRift(stage, event, { fighterViews, caster, progress, still: !enabled }));
    }
    if (event.type === "intervener_word") {
      const { center } = castOf(event, event.data ?? {}, fighterViews, "burst");
      return start(wordWave(stage, event, { caster, center, still: !enabled }));
    }
    return start(leavingRift(stage, { caster, progress }));
  }

  function play(event, { fighterViews = null, progress = null } = {}) {
    if (disposed || !hasScene) {
      return null;
    }
    if (INTERVENER_FX.has(event.type)) {
      return playIntervener(event, fighterViews, progress);
    }
    if (!enabled) {
      return null;
    }
    if (event.type === "power_use" && !isCast(event)) {
      return null;
    }
    const data = event.data ?? {};
    const { element, shape } = powerFxSpec(event);
    const cast = castOf(event, data, fighterViews, shape);
    if (event.type === "power_use") {
      if (shape === "chain") {
        chain = null;
        chainFrom(cast, event);
      }
      return start(createSpell(stage, element, shape, cast));
    }
    if (event.type === "magic_damage" && element === "lightning" && shape === "chain") {
      const previous = chainFrom(cast, event);
      if (previous !== null && previous !== cast.target) {
        return start(createSpell(stage, element, shape, { ...cast, source: (out) => chestAt(previous, out) }));
      }
    }
    if (event.type === "magic_damage" && element === "lightning" && shape === "burst" && cast.target !== null) {
      return start(createSpell(stage, element, "bolt", { ...cast, thin: true }));
    }
    return start(createImpact(stage, element, cast));
  }

  function strike(event, { fighterViews = null } = {}) {
    if (disposed || !hasScene) {
      return null;
    }
    const data = event.data ?? {};
    const cast = castOf(event, data, fighterViews, "bolt");
    const missed = data.result === "miss";
    const source = cast.actor === null ? cast.source : (out) => weaponTip(cast.actor, out);
    if (!enabled) {
      if (stage === null) {
        stage = createStage(scene);
        auras = null;
      }
      return start(
        createSpell(stage, "lightning", "bolt", { ...cast, missed, source, static: true }),
      );
    }
    return start(createSpell(stage, "lightning", "bolt", { ...cast, missed, source }));
  }

  function update(time = now(), frame = null) {
    if (disposed || stage === null) {
      return;
    }
    const delta = Math.max(0, Math.min(0.05, (time - lastUpdate) / 1000));
    lastUpdate = time;
    stage.begin(enabled ? time / 1000 : 0);
    if (auras !== null && frame !== null) {
      auras.update(frame, time / 1000, delta);
      drawSeams(stage, frame.state, frame.fighterViews, time / 1000);
    }
    let kept = 0;
    for (const effect of active) {
      const age = Math.max(0, (time - effect.start) / 1000);
      if (age < effect.seconds && effect.step(age) !== false) {
        active[kept] = effect;
        kept += 1;
      }
    }
    active.length = kept;
    stage.end(delta);
  }

  function dispose() {
    if (disposed) {
      return;
    }
    disposed = true;
    active.length = 0;
    auras = null;
    stage?.dispose();
  }

  function activeCount() {
    return active.length;
  }

  return { play, strike, update, dispose, activeCount };
}
