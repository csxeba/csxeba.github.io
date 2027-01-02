import * as THREE from "three";
import { PALETTE, createNoiseTexture, createSharedUniforms } from "./power-fx-batch.js";
import { SHEET, createSheetBatch, writeSheet } from "./power-fx-sheets.js";

const TONGUES = 3;
const MAX_TORCHES = 64;
const FLAME_SIZES = {
  torch_mounted: { width: 0.15, height: 0.42 },
  torch_lit: { width: 0.15, height: 0.42 },
  signal_fire_lit: { width: 0.42, height: 0.95 },
};
const CANDLE_FLAME = { width: 0.05, height: 0.15 };

export function createTorchFlames(scene, reducedMotion) {
  const noise = createNoiseTexture();
  const uniforms = createSharedUniforms(noise);
  const batch = createSheetBatch(MAX_TORCHES * TONGUES, uniforms);
  const at = new THREE.Vector3();
  scene.add(batch.mesh);

  function update(now, views) {
    uniforms.time.value = reducedMotion ? 0 : (now / 1000) % 600;
    batch.begin();
    for (const view of views) {
      if (view.flame === null) {
        continue;
      }
      const size = Object.hasOwn(FLAME_SIZES, view.prop) ? FLAME_SIZES[view.prop] : CANDLE_FLAME;
      view.flame.getWorldPosition(at);
      for (let index = 0; index < TONGUES; index += 1) {
        const scale = 1 - index * 0.22;
        const x = at.x + (index - 1) * size.width * 0.22;
        writeSheet(batch, SHEET.flame, x, at.y - size.height * 0.22, at.z, size.width * scale, size.height * scale, 0, 0, PALETTE.fire, 1, view.seed + index * 2.7, 0.35);
      }
    }
    batch.end();
  }

  function dispose() {
    batch.mesh.removeFromParent();
    batch.dispose();
    noise.dispose();
  }

  return { update, dispose };
}
