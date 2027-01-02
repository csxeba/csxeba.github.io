import { poolPartsText } from "./character-sheet-model.js";

function node(tag, className, text) {
  const created = document.createElement(tag);
  if (className) {
    created.className = className;
  }
  if (text !== undefined) {
    created.textContent = text === null || text === undefined ? "" : String(text);
  }
  return created;
}

export function renderCreatorSheet(container, payload, title = "Karakterlap") {
  container.replaceChildren();
  container.append(node("h3", "creator-sheet-title", title));
  const sheet = payload?.sheet;
  if (!sheet || typeof sheet !== "object") {
    container.append(
      node("p", "creator-sheet-empty", "A karakterlap az érvényes mezők után jelenik meg."),
    );
    return;
  }
  const header = node("div", "creator-sheet-header");
  header.append(node("strong", "creator-sheet-name", sheet.name ?? ""));
  const classText = typeof sheet.class_name === "string" ? sheet.class_name : "";
  const levelText = Number.isInteger(sheet.level) ? `${sheet.level}. szint` : "";
  header.append(node("span", "creator-sheet-meta", [classText, levelText].filter(Boolean).join(" · ")));
  container.append(header);
  const vitals = node("div", "creator-sheet-vitals");
  vitals.append(
    node("span", "creator-sheet-vital", `Ép ${sheet.ep ?? 0}/${sheet.max_ep ?? 0}`),
    node("span", "creator-sheet-vital", `Fp ${sheet.fp ?? 0}/${sheet.max_fp ?? 0}`),
  );
  container.append(vitals);
  const attributes = node("dl", "creator-sheet-attributes");
  for (const row of Array.isArray(sheet.attributes) ? sheet.attributes : []) {
    attributes.append(
      node("dt", "creator-sheet-attribute-name", row.name),
      node("dd", "creator-sheet-attribute-value", String(row.modified ?? row.base ?? 0)),
    );
  }
  container.append(attributes);
  const combat = node("div", "creator-sheet-combat");
  for (const [key, label] of [
    ["ke", "KÉ"],
    ["te", "TÉ"],
    ["ve", "VÉ"],
    ["ce", "CÉ"],
  ]) {
    const row = sheet.combat_values?.[key] ?? {};
    combat.append(node("span", "creator-sheet-combat-row", `${label} ${row.total ?? 0}`));
  }
  container.append(combat);
  const pools = Array.isArray(sheet.powers?.pools) ? sheet.powers.pools : [];
  if (pools.length > 0) {
    const poolBox = node("div", "creator-sheet-pools");
    for (const pool of pools) {
      const breakdown = Number.isFinite(pool.bought)
        ? ` (${poolPartsText(pool)})`
        : "";
      poolBox.append(
        node(
          "span",
          "creator-sheet-pool",
          `${pool.label}: ${pool.current}/${pool.max}${breakdown}`,
        ),
      );
    }
    container.append(poolBox);
  }
  const skills = node("ul", "creator-sheet-skills");
  for (const skill of Array.isArray(sheet.skills) ? sheet.skills : []) {
    if (skill?.entry === "group") continue;
    const suffix = skill.kind === "percent" ? `${skill.level}%` : skill.kind === "degree" || skill.kind === "weapon_slot" ? `${skill.level}. fok` : String(skill.level);
    const weaponRow = skill.id === "fegyverhasznalat" && typeof skill.weapon === "string" && skill.weapon !== "";
    skills.append(node("li", "creator-sheet-skill", `${weaponRow ? skill.weapon : skill.name}: ${suffix}`));
  }
  container.append(skills);
  const knownPowers = Array.isArray(sheet.powers?.known) ? sheet.powers.known : [];
  if (knownPowers.length > 0) {
    container.append(node("h4", "creator-sheet-subtitle", "Képességek"));
    const powers = node("ul", "creator-sheet-powers");
    for (const power of knownPowers) {
      if (power === null || typeof power !== "object") {
        continue;
      }
      const item = node("li", "creator-sheet-power", power.name ?? power.id ?? "");
      if (typeof power.description === "string" && power.description !== "") {
        item.title = power.description;
      }
      powers.append(item);
    }
    container.append(powers);
  }
  const equipmentNames = [];
  for (const slot of [sheet.hands?.main, sheet.hands?.off, sheet.hands?.shield]) {
    if (slot !== null && slot !== undefined && typeof slot.name === "string" && slot.name !== "") {
      equipmentNames.push(slot.name);
    }
  }
  if (sheet.armor !== null && sheet.armor !== undefined && typeof sheet.armor.name === "string") {
    equipmentNames.push(sheet.armor.name);
  }
  if (equipmentNames.length > 0) {
    container.append(node("h4", "creator-sheet-subtitle", "Felszerelés"));
    const equipment = node("ul", "creator-sheet-equipment");
    for (const name of equipmentNames) {
      equipment.append(node("li", "creator-sheet-equipment-item", name));
    }
    container.append(equipment);
  }
}
