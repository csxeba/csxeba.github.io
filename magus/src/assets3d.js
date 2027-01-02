import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { createArmorStore } from "./armor-store.js";

async function loadManifest(base) {
  const url = `${base}manifest.json`;
  let response;
  try {
    response = await fetch(url);
  } catch {
    throw new Error(`Nem tölthető be: ${url}`);
  }
  if (!response.ok) {
    throw new Error(`Nem tölthető be: ${url}`);
  }
  try {
    return await response.json();
  } catch {
    throw new Error(`Nem tölthető be: ${url}`);
  }
}

function loadEntry(loader, cache, url) {
  let promise = cache.get(url);
  if (promise === undefined) {
    promise = loader.loadAsync(url);
    cache.set(url, promise);
  }
  return promise;
}

async function loadScenes(loader, cache, base, entries) {
  const pairs = await Promise.all(
    Object.entries(entries ?? {}).map(async ([key, path]) => {
      const gltf = await loadEntry(loader, cache, `${base}${path}`);
      return [key, gltf.scene];
    }),
  );
  return new Map(pairs);
}

async function loadClips(loader, cache, base, entries) {
  const list = Object.entries(entries ?? {});
  const files = [...new Set(list.map(([, info]) => info.file))];
  const animations = new Map();
  await Promise.all(
    files.map(async (file) => {
      const gltf = await loadEntry(loader, cache, `${base}${file}`);
      animations.set(file, gltf.animations ?? []);
    }),
  );
  const clips = new Map();
  const clipInfo = new Map();
  for (const [name, info] of list) {
    const clip = animations.get(info.file)?.find((animation) => animation.name === info.clip);
    if (clip === undefined) {
      throw new Error(`Hiányzó animáció: ${name}`);
    }
    clips.set(name, clip);
    clipInfo.set(name, {
      release: info.release ?? 0,
      impact: info.impact ?? 0,
      stride: info.stride ?? 0,
      draw: Array.isArray(info.draw) ? info.draw : null,
    });
  }
  return { clips, clipInfo };
}

export async function loadAssets3d({
  base = "assets/3d/",
  figuresBase = "assets/figures/quaternius/",
  armorsBase = "assets/armors/",
} = {}) {
  const loader = new GLTFLoader();
  const cache = new Map();
  const [manifest, figures, armors] = await Promise.all([
    loadManifest(base),
    loadManifest(figuresBase),
    loadManifest(armorsBase),
  ]);
  const [models, dungeon, characters, figureModels, clipData] = await Promise.all([
    loadScenes(loader, cache, base, manifest.models),
    loadScenes(loader, cache, base, manifest.dungeon),
    loadScenes(loader, cache, figuresBase, figures.characters),
    loadScenes(loader, cache, figuresBase, figures.models),
    loadClips(loader, cache, figuresBase, figures.clips),
  ]);
  const rig = {
    id: figures.id,
    scale: figures.figureScale,
    clips: clipData.clips,
    clipInfo: clipData.clipInfo,
    models: new Map([...models, ...figureModels]),
  };
  return {
    figures,
    characters,
    rig,
    looks: new Map(Object.entries(figures.looks ?? {})),
    armors: createArmorStore({ loader, base: armorsBase, manifest: armors }),
    models,
    dungeon,
  };
}
