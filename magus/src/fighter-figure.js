import * as THREE from "three";
import { createDressedFigure } from "./figure-armor.js";
import { createFigureAnimator } from "./figure-animator.js";
import { figureSlots } from "./figure-look.js";

const HEAD_POSITION = new THREE.Vector3();

const OVERHEAD_GAP = 0.12;
const HEAD_CLEARANCE = 0.35;
const OVERHEAD_FALLBACK_HEIGHT = 2.4;
const DEFAULT_FIGURE_SCALE = 0.4;

export function overheadTopFor(headHeight, scale) {
  const figureScale =
    Number.isFinite(scale) && scale > 0 ? scale : DEFAULT_FIGURE_SCALE;
  if (Number.isFinite(headHeight) && headHeight > 0) {
    return (headHeight + HEAD_CLEARANCE) * figureScale + OVERHEAD_GAP;
  }
  return OVERHEAD_FALLBACK_HEIGHT * figureScale + OVERHEAD_GAP;
}

function buildFigure({ assets, source, modelKey, fighter, timeScale }, onReady) {
  const { rig } = assets;
  const built = {
    model: null,
    figure: null,
    animator: null,
    skeletonMeshes: [],
    bones: { r: null, l: null },
    chest: null,
    overheadTop: overheadTopFor(null, rig.scale),
  };
  if (source === undefined) {
    return built;
  }
  built.figure = createDressedFigure(assets, modelKey, source, fighter, onReady);
  built.model = built.figure?.model ?? null;
  const { model } = built;
  if (model === null) {
    return built;
  }
  const slots = figureSlots(model);
  let headHeight = null;
  if (slots.head !== null) {
    model.updateMatrixWorld(true);
    headHeight = slots.head.getWorldPosition(HEAD_POSITION).y;
  }
  built.overheadTop = overheadTopFor(headHeight, rig.scale);
  model.scale.setScalar(rig.scale);
  built.bones = { r: slots.r, l: slots.l };
  built.chest = slots.chest;
  model.traverse((node) => {
    if (node.isSkinnedMesh) {
      built.skeletonMeshes.push(node);
    }
  });
  built.animator = createFigureAnimator({ model, rig, timeScale: timeScale(), modelKey });
  return built;
}

export function mountFigure(fighterView, context) {
  const { group } = fighterView;
  const refresh = () => {
    if (context.closed()) {
      return;
    }
    context.beforeRefresh(fighterView);
    fighterView.model?.removeFromParent();
    fighterView.animator?.dispose();
    fighterView.figure?.dispose();
    mountFigure(fighterView, context);
  };
  Object.assign(fighterView, buildFigure(context, refresh), { poisoned: false, pose: null });
  if (fighterView.model !== null) {
    group.add(fighterView.model);
    group.updateMatrixWorld(true);
  }
}
