import * as THREE from "three";

const BLEND_SECONDS = 0.14;
const warnedMissingClips = new Set();

function clamped(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function stepDelta(delta) {
  return Number.isFinite(delta) ? Math.max(0, delta) : 0;
}

function loopRate(clip, info, pose, scale) {
  let rate = 1;
  if (typeof pose.stepMs === "number" && pose.stepMs > 0) {
    const stride = info?.stride ?? 0;
    if (stride > 0) {
      rate = (clip.duration * (1000 / pose.stepMs)) / stride;
    }
    rate *= scale;
  }
  return rate;
}

export function drawAt(curve, t) {
  const points = Array.isArray(curve)
    ? curve.filter(
        (point) =>
          Array.isArray(point) &&
          point.length >= 2 &&
          Number.isFinite(point[0]) &&
          Number.isFinite(point[1]),
      )
    : [];
  if (points.length === 0) {
    return null;
  }
  const time = Number.isFinite(t) ? Math.max(0, Math.min(1, t)) : 0;
  let previous = points[0];
  if (time <= previous[0]) {
    return previous[1];
  }
  for (let index = 1; index < points.length; index += 1) {
    const point = points[index];
    if (time <= point[0]) {
      const span = point[0] - previous[0];
      if (span <= 0) {
        return point[1];
      }
      const mix = (time - previous[0]) / span;
      return previous[1] + (point[1] - previous[1]) * mix;
    }
    previous = point;
  }
  return previous[1];
}

export function applyBowDraw(bow, curve, pose) {
  if (bow === null || bow === undefined) {
    return false;
  }
  const value = drawAt(curve, pose?.mode === "scrub" ? (pose.t ?? 0) : 0) ?? 0;
  let found = false;
  bow.traverse((node) => {
    const index = node.morphTargetDictionary?.draw;
    if (
      typeof index === "number" &&
      Array.isArray(node.morphTargetInfluences) &&
      index < node.morphTargetInfluences.length
    ) {
      node.morphTargetInfluences[index] = value;
      found = true;
    }
  });
  if (!found) {
    return false;
  }
  bow.traverse((node) => {
    if (node.name === "nocked_arrow") {
      node.visible = value > 0.05;
    }
  });
  return true;
}

export function createFigureAnimator({
  model,
  rig,
  timeScale: initialScale = 1,
  modelKey = null,
}) {
  const mixer = new THREE.AnimationMixer(model);
  let timeScale = Number.isFinite(initialScale) ? Math.max(0, initialScale) : 1;
  const actions = new Map();
  const usedClips = new Set();
  let active = null;
  let fading = [];
  let blending = false;
  let blendElapsed = 0;
  let disposed = false;

  function actionForKey(clip, key) {
    const cached = actions.get(key);
    if (cached !== undefined) {
      return cached;
    }
    const source = usedClips.has(clip.uuid) ? clip.clone() : clip;
    const action = mixer.clipAction(source);
    usedClips.add(source.uuid);
    actions.set(key, action);
    return action;
  }

  function blendRatio() {
    return blending ? Math.min(1, blendElapsed / BLEND_SECONDS) : 1;
  }

  function currentWeights() {
    const ratio = blendRatio();
    const list = [];
    if (active !== null) {
      list.push({ action: active.action, weight: blending ? ratio : 1 });
    }
    for (const entry of fading) {
      list.push({ action: entry.action, weight: entry.startWeight * (1 - ratio) });
    }
    return list;
  }

  function stopFading() {
    for (const entry of fading) {
      entry.action.stop();
    }
    fading = [];
  }

  function configureLoop(action, clip, pose) {
    action.setLoop(THREE.LoopRepeat, Infinity);
    action.clampWhenFinished = false;
    action.paused = false;
    action.enabled = true;
    action.setEffectiveTimeScale(
      loopRate(clip, rig?.clipInfo?.get(pose.clip), pose, timeScale),
    );
  }

  function configureScrub(action, clip, pose) {
    action.setLoop(THREE.LoopOnce, 1);
    action.clampWhenFinished = true;
    action.paused = true;
    action.enabled = true;
    action.setEffectiveTimeScale(1);
    const time =
      pose.mode === "hold" ? clip.duration : clamped(pose.t ?? 0, 0, 1) * clip.duration;
    action.time = clamped(time, 0, clip.duration);
  }

  function beginPose(clip, pose, key) {
    const action = actionForKey(clip, key);
    if (active === null) {
      action.reset();
      action.play();
      active = { key, clip, pose, action };
      fading = [];
      blending = false;
      blendElapsed = 0;
      return;
    }
    const previousActive = active.action;
    const previous = currentWeights();
    const weights = previous
      .filter((entry) => entry.action !== action && entry.weight > 1e-6)
      .map((entry) => ({ action: entry.action, startWeight: entry.weight }));
    for (const entry of fading) {
      if (entry.action !== action && !weights.some((item) => item.action === entry.action)) {
        entry.action.stop();
      }
    }
    if (
      previousActive !== action &&
      !weights.some((item) => item.action === previousActive)
    ) {
      previousActive.stop();
    }
    const total = weights.reduce((sum, entry) => sum + entry.startWeight, 0);
    action.reset();
    action.play();
    active = { key, clip, pose, action };
    if (total <= 0) {
      for (const entry of fading) {
        if (entry.action !== action) {
          entry.action.stop();
        }
      }
      fading = [];
      blending = false;
      blendElapsed = 0;
      return;
    }
    for (const entry of weights) {
      entry.startWeight /= total;
    }
    fading = weights;
    blending = true;
    blendElapsed = 0;
  }

  function apply(pose, delta) {
    if (disposed || pose === null || pose === undefined) {
      return;
    }
    const clip = rig?.clips?.get(pose.clip);
    if (clip === undefined) {
      const owner = modelKey ?? rig?.id ?? "model";
      const warnKey = `${owner}:${pose.clip}`;
      if (!warnedMissingClips.has(warnKey)) {
        warnedMissingClips.add(warnKey);
        console.warn(`Hiányzó animációs klip: ${pose.clip} (${owner})`);
      }
      return;
    }
    const step = stepDelta(delta);
    const key = `${pose.clip}\u0000${pose.mode}`;
    if (active === null || active.key !== key) {
      beginPose(clip, pose, key);
    }
    active.clip = clip;
    active.pose = pose;
    if (pose.mode === "loop") {
      configureLoop(active.action, clip, pose);
    } else {
      configureScrub(active.action, clip, pose);
    }
    if (blending) {
      blendElapsed += step;
      if (blendElapsed >= BLEND_SECONDS) {
        blending = false;
        stopFading();
      }
    }
    const ratio = blendRatio();
    active.action.setEffectiveWeight(ratio);
    for (const entry of fading) {
      const weight = entry.startWeight * (1 - ratio);
      if (weight <= 0) {
        entry.action.stop();
      } else {
        entry.action.setEffectiveWeight(weight);
      }
    }
    mixer.update(step);
  }

  function setTimeScale(scale) {
    timeScale = Number.isFinite(scale) ? Math.max(0, scale) : 1;
  }

  function dispose() {
    if (disposed) {
      return;
    }
    disposed = true;
    mixer.stopAllAction();
    mixer.uncacheRoot(model);
    actions.clear();
    usedClips.clear();
    fading = [];
    active = null;
    blending = false;
    blendElapsed = 0;
  }

  return { apply, setTimeScale, dispose };
}
