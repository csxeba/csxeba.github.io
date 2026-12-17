import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

async function loadManifest(base) {
  const response = await fetch(`${base}manifest.json`);
  if (!response.ok) {
    throw new Error(`Nem tölthető be: ${base}manifest.json`);
  }
  return response.json();
}

function loadEntry(loader, base, path) {
  return loader.loadAsync(`${base}${path}`);
}

async function loadScenes(loader, base, entries) {
  const pairs = await Promise.all(
    Object.entries(entries).map(async ([key, path]) => {
      const gltf = await loadEntry(loader, base, path);
      return [key, gltf.scene];
    }),
  );
  return new Map(pairs);
}

async function loadClips(loader, base, manifest) {
  const paths = [...new Set(Object.values(manifest.clips))];
  const files = await Promise.all(paths.map((path) => loadEntry(loader, base, path)));
  const animations = new Map(paths.map((path, index) => [path, files[index].animations]));
  const clips = new Map();
  for (const [name, path] of Object.entries(manifest.clips)) {
    const clip = animations.get(path).find((animation) => animation.name === name);
    if (clip === undefined) {
      throw new Error(`Hiányzó animáció: ${name}`);
    }
    clips.set(name, clip);
  }
  return clips;
}

export async function loadAssets3d(base = "assets/3d/") {
  const loader = new GLTFLoader();
  const manifest = await loadManifest(base);
  const [characters, models, dungeon, clips] = await Promise.all([
    loadScenes(loader, base, manifest.characters),
    loadScenes(loader, base, manifest.models),
    loadScenes(loader, base, manifest.dungeon),
    loadClips(loader, base, manifest),
  ]);
  return { manifest, characters, clips, models, dungeon };
}
