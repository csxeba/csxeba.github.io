import { dressOf } from "./armor-models.js";
import { createFigure } from "./figure-merge.js";

function dress(assets, modelKey, fighter) {
  const spec = assets.looks?.get(modelKey) ?? null;
  const { look, piece } = dressOf(spec, modelKey, fighter);
  return { spec, look, piece: assets.armors === undefined ? null : piece };
}

function build(assets, source, { spec, look }, piece) {
  return createFigure(source, spec, look, piece);
}

export function dressKey(assets, modelKey, fighter) {
  const { look, piece } = dress(assets, modelKey, fighter);
  return JSON.stringify([look, piece]);
}

export function dressReady(assets, modelKey, fighter) {
  const { piece } = dress(assets, modelKey, fighter);
  return piece === null || assets.armors.peek(piece.id, piece.fit) !== null;
}

export function createDressedFigure(assets, modelKey, source, fighter, onReady = null) {
  const outfit = dress(assets, modelKey, fighter);
  if (outfit.piece === null) {
    return build(assets, source, outfit, null);
  }
  const { id, fit } = outfit.piece;
  const piece = assets.armors.peek(id, fit);
  if (piece === null && onReady !== null) {
    void assets.armors.load(id, fit).then((loaded) => {
      if (loaded !== null) {
        onReady();
      }
    });
  }
  return build(assets, source, outfit, piece);
}

export async function loadDress(assets, modelKey, fighter) {
  const { piece } = dress(assets, modelKey, fighter);
  return piece === null || (await assets.armors.load(piece.id, piece.fit)) !== null;
}

export async function loadDressedFigure(assets, modelKey, fighter) {
  await loadDress(assets, modelKey, fighter);
  return createDressedFigure(assets, modelKey, assets.characters.get(modelKey), fighter);
}
