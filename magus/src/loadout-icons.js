import { createPortraitIcons } from "./portrait-icons.js";
import { createWeaponIcons } from "./weapon-icons.js";

export function createLoadoutIcons({
  loadAssets,
  onReady = () => {},
  createWeapons = createWeaponIcons,
  createPortraits = createPortraitIcons,
}) {
  let weapons = null;
  let portraits = null;
  let loading = false;

  async function load() {
    try {
      const assets = await loadAssets();
      if (!loading || weapons !== null) {
        return;
      }
      weapons = createWeapons(assets);
      portraits = createPortraits(assets);
      onReady();
    } catch {
      loading = false;
    }
  }

  function dispose() {
    loading = false;
    weapons?.dispose?.();
    portraits?.dispose?.();
    weapons = null;
    portraits = null;
  }

  return {
    ensure() {
      if (!loading) {
        loading = true;
        void load();
      }
    },
    weaponIcon: (weapon) => weapons?.iconFor(weapon) ?? null,
    portraitIcon: (hero, worn) =>
      hero ? (portraits?.iconFor({ ...hero, ...worn }) ?? null) : null,
    dispose,
  };
}
