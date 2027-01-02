export function createArmorStore({ loader, base, manifest }) {
  const armors = manifest?.armors ?? {};
  const loaded = new Map();
  const pending = new Map();
  let disposed = false;

  function fileOf(id, fit) {
    return Object.hasOwn(armors, id) ? (armors[id].files?.[fit] ?? null) : null;
  }

  function peek(id, fit) {
    return loaded.get(fileOf(id, fit)) ?? null;
  }

  function load(id, fit) {
    const file = fileOf(id, fit);
    if (file === null || disposed) {
      return Promise.resolve(null);
    }
    if (loaded.has(file)) {
      return Promise.resolve(loaded.get(file));
    }
    if (!pending.has(file)) {
      const request = loader.loadAsync(`${base}${file}`).then(
        (gltf) => {
          pending.delete(file);
          const piece = { scene: gltf.scene, strip: armors[id].strip ?? [], cloakRoom: manifest.cloakRoom?.[fit] ?? 0 };
          if (disposed) {
            disposePiece(piece);
            return null;
          }
          loaded.set(file, piece);
          return piece;
        },
        () => {
          pending.delete(file);
          console.warn(`Nem tölthető be a vért modellje: ${file}`);
          return null;
        },
      );
      pending.set(file, request);
    }
    return pending.get(file);
  }

  function dispose() {
    disposed = true;
    for (const piece of loaded.values()) {
      disposePiece(piece);
    }
    loaded.clear();
  }

  return { ids: Object.keys(armors), peek, load, dispose };
}

function disposePiece({ scene }) {
  scene.traverse((node) => {
    if (node.isMesh) {
      node.geometry.dispose();
      node.material.dispose();
      node.skeleton?.dispose();
    }
  });
}
