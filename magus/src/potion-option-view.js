import { cureStatusText } from "./potion-model.js";

export function potionDetailLines(option) {
  const lines = [];
  if (typeof option?.description === "string" && option.description !== "") {
    lines.push(["description", option.description]);
  }
  if (typeof option?.warning === "string" && option.warning !== "") {
    lines.push(["warning", option.warning]);
  }
  const cures = cureStatusText(option?.cure_statuses);
  if (cures !== null) {
    lines.push(["cures", cures]);
  }
  return lines;
}
