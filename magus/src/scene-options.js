export function currentScene(scenes, select) {
  return scenes.find((scene) => scene.id === select?.value) ?? scenes[0];
}

export function sceneSeeds(scene) {
  return Array.isArray(scene?.seeds) ? scene.seeds : null;
}

export function fillSceneOptions(element, scenes) {
  if (element === null) {
    return;
  }
  element.replaceChildren();
  for (const scene of scenes) {
    const option = document.createElement("option");
    option.value = scene.id;
    option.textContent = scene.name;
    element.append(option);
  }
}

export function fillSideOptions(element, scene) {
  if (element === null) {
    return;
  }
  const sides = scene?.sides ?? {};
  element.replaceChildren();
  for (const [side, names] of Object.entries(sides)) {
    const option = document.createElement("option");
    option.value = side;
    option.textContent = Array.isArray(names) && names.length > 0 ? names.join(", ") : side;
    element.append(option);
  }
  if (scene?.player_side !== undefined && Object.hasOwn(sides, scene.player_side)) {
    element.value = scene.player_side;
  }
}

export function applySeedBounds(element, scene) {
  if (element === null) {
    return;
  }
  const seeds = sceneSeeds(scene);
  if (seeds === null || seeds.length === 0) {
    element.min = "0";
    element.removeAttribute("max");
    element.value = "1";
    return;
  }
  element.min = String(Math.min(...seeds));
  element.max = String(Math.max(...seeds));
  const value = Number(element.value);
  element.value = String(seeds.includes(value) ? value : seeds[0]);
}
