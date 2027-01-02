import * as THREE from "three";
import { RUNE_GLYPHS, runePalette } from "./runes-model.js";

const CORE_WIDTH = 0.085;
const HALO_WIDTH = 0.17;
const RUNE_REACH = 0.75;

function strokePositions(polylines, width) {
  const positions = [];
  const half = width / 2;
  for (const line of Array.isArray(polylines) ? polylines : []) {
    if (!Array.isArray(line) || line.length < 2) {
      continue;
    }
    for (let index = 0; index < line.length - 1; index += 1) {
      const x0 = line[index][0] / 24 - 0.5;
      const y0 = 0.5 - line[index][1] / 24;
      const x1 = line[index + 1][0] / 24 - 0.5;
      const y1 = 0.5 - line[index + 1][1] / 24;
      const length = Math.hypot(x1 - x0, y1 - y0) || 1;
      const dx = ((x1 - x0) / length) * half;
      const dy = ((y1 - y0) / length) * half;
      const a = [x0 - dx - dy, y0 - dy + dx, 0];
      const b = [x0 - dx + dy, y0 - dy - dx, 0];
      const c = [x1 + dx + dy, y1 + dy - dx, 0];
      const d = [x1 + dx - dy, y1 + dy + dx, 0];
      positions.push(...a, ...b, ...c, ...a, ...c, ...d);
    }
  }
  return positions;
}

export function createRuneFx({ scene }) {
  const root = new THREE.Group();
  root.name = "spell-runes";
  scene.add(root);
  const geometries = new Map();
  const materials = new Map();
  const slots = new Map();
  let disposed = false;

  function geometryFor(id, width) {
    const key = `${id}:${width}`;
    let geometry = geometries.get(key);
    if (geometry === undefined) {
      geometry = new THREE.BufferGeometry();
      geometry.setAttribute(
        "position",
        new THREE.Float32BufferAttribute(strokePositions(RUNE_GLYPHS[id], width), 3),
      );
      geometries.set(key, geometry);
    }
    return geometry;
  }

  function materialFor(palette, layer) {
    const key = `${palette.id}:${layer}`;
    let material = materials.get(key);
    if (material === undefined) {
      const color =
        layer === "outline" ? palette.outline : layer === "glow" ? palette.glow : palette.core;
      material = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: layer === "glow" ? 0.55 : layer === "outline" ? 0.78 : 1,
        blending:
          layer === "glow" && palette.id !== "dark"
            ? THREE.AdditiveBlending
            : THREE.NormalBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        toneMapped: false,
      });
      materials.set(key, material);
    }
    return material;
  }

  function createGlyph(id, palette) {
    const glyph = new THREE.Group();
    const halo = new THREE.Mesh(
      geometryFor(id, HALO_WIDTH),
      materialFor(palette, palette.outline !== null ? "outline" : "glow"),
    );
    halo.renderOrder = 1;
    const core = new THREE.Mesh(geometryFor(id, CORE_WIDTH), materialFor(palette, "core"));
    core.renderOrder = 2;
    glyph.add(halo, core);
    return glyph;
  }

  function createSlot(entry, key) {
    const group = new THREE.Group();
    const glyphs = entry.layout.map((item) => {
      const glyph = createGlyph(item.id, entry.palette);
      group.add(glyph);
      return glyph;
    });
    return { key, group, glyphs };
  }

  function update(extras, fighterViews, camera, now) {
    if (disposed) {
      return;
    }
    const entries = Array.isArray(extras?.runes) ? extras.runes : [];
    const activeActors = new Set();
    const cameraRight = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
    for (const entry of entries) {
      const view = fighterViews?.get?.(entry.actor) ?? null;
      if (view === null || view.group.visible !== true) {
        continue;
      }
      activeActors.add(entry.actor);
      const key = `${entry.runes.join("|")}:${entry.palette.id}`;
      let slot = slots.get(entry.actor);
      if (slot === undefined || slot.key !== key) {
        if (slot !== undefined) {
          root.remove(slot.group);
        }
        slot = createSlot(entry, key);
        slots.set(entry.actor, slot);
        root.add(slot.group);
      }
      const base = view.group.position;
      const yaw = view.group.rotation.y;
      const forwardX = Math.sin(yaw);
      const forwardZ = Math.cos(yaw);
      for (let index = 0; index < slot.glyphs.length; index += 1) {
        const glyph = slot.glyphs[index];
        const item = entry.layout[index];
        const visible = index < entry.revealed;
        glyph.visible = visible;
        if (!visible) {
          continue;
        }
        const bob = Math.sin(now * 0.0025 + index * 0.7 + entry.actor.length) * 0.035;
        glyph.position.set(
          base.x + forwardX * RUNE_REACH + cameraRight.x * item.right,
          item.height + bob,
          base.z + forwardZ * RUNE_REACH + cameraRight.z * item.right,
        );
        glyph.quaternion.copy(camera.quaternion);
        glyph.rotateZ(item.rotation + Math.sin(now * 0.0018 + index) * 0.05);
        const pulse = 1 + 0.06 * Math.sin(now * 0.005 + index * 0.9);
        glyph.scale.setScalar(item.size * pulse);
      }
    }
    for (const entry of Array.isArray(extras?.intervenerRunes) ? extras.intervenerRunes : []) {
      if (!Array.isArray(entry?.cells) || entry.cells.length === 0) {
        continue;
      }
      const key = `iv:${entry.kind}:${entry.cells.map((cell) => cell.join(",")).join("|")}`;
      activeActors.add(key);
      let slot = slots.get(key);
      if (slot === undefined) {
        const palette = runePalette({ element: entry.kind === "gate" ? "dark" : "mind" });
        const group = new THREE.Group();
        const glyphs = [];
        for (const cell of entry.cells) {
          for (const id of entry.runes ?? []) {
            const glyph = createGlyph(id, palette);
            glyph.position.set(cell[0] + 0.5, 0.06, cell[1] + 0.5);
            glyph.scale.setScalar(0.55);
            group.add(glyph);
            glyphs.push(glyph);
          }
        }
        slot = { key, group, glyphs };
        slots.set(key, slot);
        root.add(group);
      }
      slot.glyphs.forEach((glyph, index) => {
        glyph.rotation.set(-Math.PI / 2, 0, now * 0.0004 + index * 0.5);
      });
    }
    for (const [actor, slot] of slots) {
      if (!activeActors.has(actor)) {
        root.remove(slot.group);
        slots.delete(actor);
      }
    }
  }

  function dispose() {
    if (disposed) {
      return;
    }
    disposed = true;
    for (const slot of slots.values()) {
      root.remove(slot.group);
    }
    slots.clear();
    for (const geometry of geometries.values()) {
      geometry.dispose();
    }
    geometries.clear();
    for (const material of materials.values()) {
      material.dispose();
    }
    materials.clear();
    scene.remove(root);
  }

  return { update, dispose };
}
