const REPLAY_MODE = { value: "replay", label: "Visszajátszás" };
const MISSION_MODE = { value: "mission", label: "Küldetés" };

export function modeChoices(staticMode) {
  if (staticMode) {
    return [MISSION_MODE, REPLAY_MODE];
  }
  return [MISSION_MODE];
}

export function fillModeOptions(select, staticMode) {
  select.replaceChildren();
  const choices = modeChoices(staticMode);
  for (const mode of choices) {
    const option = document.createElement("option");
    option.value = mode.value;
    option.textContent = mode.label;
    select.append(option);
  }
  select.value = choices[0]?.value ?? "";
}
