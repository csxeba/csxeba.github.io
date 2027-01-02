import { KAP_LORE } from "./character-sheet-lore.js";
import { createToggletip } from "./character-sheet-views.js";
import { levelUpKapModel } from "./level-up-model.js";

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) {
    node.className = className;
  }
  if (text !== undefined) {
    node.textContent = text;
  }
  return node;
}

function infoTip(options) {
  return createToggletip(options).wrapper;
}

export function renderKapBlock(kap) {
  const block = element("div", "sheet-card sheet-block-kap");
  const head = element("div", "sheet-block-head");
  head.append(element("h4", "sheet-block-title", "Karakteralkotó pontok"));
  head.append(
    infoTip({
      id: "sheet-kap-tip",
      ariaLabel: "Karakteralkotó pontok ismertetője",
      title: KAP_LORE.title,
      lines: [KAP_LORE.summary],
    }),
  );
  block.append(head);
  const list = element("div", "kap-backgrounds");
  const backgrounds = Array.isArray(kap.backgrounds) ? kap.backgrounds : [];
  if (backgrounds.length > 0) {
    backgrounds.forEach((background, index) => {
      const entry = background !== null && typeof background === "object" ? background : {};
      const name = entry.name ?? "";
      const points = Number.isFinite(entry.kap) ? entry.kap : 0;
      const item = element("div", "kap-background");
      item.append(element("span", "kap-background-name", String(name)));
      item.append(
        element(
          "span",
          "kap-background-cost",
          points === 0 ? "Ingyenes" : `-${points} KAP`,
        ),
      );
      item.append(
        infoTip({
          id: `sheet-kap-bg-${index}`,
          ariaLabel: `${name} háttér ismertetője`,
          title: String(name),
          lines: [entry.summary ?? ""],
        }),
      );
      list.append(item);
    });
  } else {
    list.append(element("div", "kap-empty", "Nincs felvett háttér"));
  }
  block.append(list);
  const summary = element("div", "kap-summary");
  const spentRow = element("div", "kap-summary-row");
  spentRow.append(
    element("span", "kap-summary-label", "Hátterekre és iskolára költött KAP"),
    element("span", "kap-summary-value", String(kap.spentOnBackgrounds)),
  );
  const perLevelRow = element("div", "kap-summary-row");
  perLevelRow.append(
    element("span", "kap-summary-label", "Szintenként elosztható KAP"),
    element("span", "kap-summary-value", String(kap.perLevel)),
  );
  summary.append(spentRow, perLevelRow);
  block.append(summary);
  return block;
}

export function levelUpKapText(levelUp) {
  const model = levelUpKapModel({ level_up: { kap: levelUp?.kap } });
  if (model === null || model.backgrounds <= 0) {
    return null;
  }
  return model.reductionReason !== null
    ? `Szintenként elosztható KAP: ${model.perLevel} (${model.reductionReason})`
    : `Szintenként elosztható KAP: ${model.perLevel}`;
}
