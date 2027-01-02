import { skillIconPath } from "./character-sheet-icons.js";

export function renderWeaponSkillBranches(groupNode, group, element) {
  for (const branch of group.branches) {
    const details = element("details", "skill-tree-branch");
    details.setAttribute("data-weapon-group", branch.group);
    if (branch.open) {
      details.open = true;
      details.setAttribute("open", "");
    }
    const summary = element("summary", "skill-branch-summary");
    summary.setAttribute("data-skill", "fegyverhasznalat");
    summary.setAttribute("data-entry", "group");
    summary.setAttribute("data-weapon-group", branch.group);
    const iconPath = skillIconPath("fegyverhasznalat");
    if (iconPath !== null) {
      const icon = element("img", "skill-row-icon");
      icon.src = iconPath;
      icon.alt = "";
      summary.append(icon);
    }
    summary.append(element("span", "skill-name", branch.name));
    if (branch.levelText !== "") {
      summary.append(element("span", "skill-level", branch.levelText));
    }
    details.append(summary);
    const children = element("div", "skill-tree-children");
    for (const weapon of branch.weapons) {
      const row = element("div", "skill-row skill-tree-row");
      row.setAttribute("data-skill", "fegyverhasznalat");
      row.setAttribute("data-entry", "weapon");
      row.setAttribute("data-weapon", String(weapon.weaponId ?? ""));
      if (typeof weapon.hint === "string") {
        row.title = weapon.hint;
      }
      if (iconPath !== null) {
        const icon = element("img", "skill-row-icon");
        icon.src = iconPath;
        icon.alt = "";
        row.append(icon);
      }
      row.append(element("span", "skill-name", weapon.displayName));
      row.append(element("span", "skill-level", weapon.levelText));
      children.append(row);
    }
    details.append(children);
    groupNode.append(details);
  }
}
