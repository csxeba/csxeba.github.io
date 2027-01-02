const WEAPON_SKILL_HINT = "Fegyverhasználat";

function capitalizeFirst(text) {
  const value = String(text ?? "");
  if (value === "") {
    return "";
  }
  return value[0].toLocaleUpperCase("hu-HU") + value.slice(1);
}

function weaponLevelText(level) {
  return `${level}. fok`;
}

function weaponOwnDegree(skill) {
  if (Number.isFinite(skill?.own_level)) {
    return skill.own_level;
  }
  if (Number.isFinite(skill?.own)) {
    return skill.own;
  }
  return 0;
}

function weaponSkillNode(row) {
  const weaponName =
    typeof row.weapon === "string" && row.weapon !== ""
      ? row.weapon
      : typeof row.name === "string"
        ? row.name
        : (row.weapon_id ?? row.id ?? "");
  const displayName = capitalizeFirst(weaponName);
  const level = Number.isFinite(row.level)
    ? row.level
    : Number.isFinite(row.current_level)
      ? row.current_level
      : 0;
  const levelText = weaponLevelText(level);
  return {
    id: row.id,
    name: weaponName,
    displayName,
    level,
    levelText,
    ownLevel: weaponOwnDegree(row),
    title: `${displayName} – ${levelText}`,
    weapon: row.weapon ?? null,
    weaponId: row.weapon_id ?? null,
    entry: "weapon",
    hint: WEAPON_SKILL_HINT,
    attributes: Array.isArray(row.attributes) ? [...row.attributes] : [],
    row,
  };
}

export function weaponSkillBranches(skills) {
  const source = Array.isArray(skills) ? skills : [];
  const branches = new Map();
  const ensure = (groupId, groupName) => {
    if (!branches.has(groupId)) {
      branches.set(groupId, {
        group: groupId,
        name: groupName || groupId,
        level: null,
        levelText: "",
        title: groupName || groupId,
        open: false,
        attributes: [],
        groupRow: null,
        weapons: [],
      });
    }
    return branches.get(groupId);
  };
  for (const skill of source) {
    if (!skill || typeof skill !== "object" || skill.id !== "fegyverhasznalat") {
      continue;
    }
    if (skill.entry === "group") {
      const groupId = String(skill.weapon_group ?? skill.name ?? "altalanos");
      const branch = ensure(groupId, skill.weapon_group_name ?? skill.name ?? groupId);
      branch.groupRow = skill;
      branch.level = Number.isFinite(skill.level) ? skill.level : null;
      branch.attributes = Array.isArray(skill.attributes) ? [...skill.attributes] : [];
      continue;
    }
    if (skill.entry === "weapon" || skill.weapon) {
      const groupId = String(skill.weapon_group ?? "altalanos");
      const branch = ensure(
        groupId,
        skill.weapon_group_name ?? (skill.entry === "weapon" ? groupId : (skill.name ?? groupId)),
      );
      if (branch.level === null && skill.entry !== "weapon") {
        branch.level = Number.isFinite(skill.level) ? skill.level : null;
      }
      if (branch.attributes.length === 0 && Array.isArray(skill.attributes)) {
        branch.attributes = [...skill.attributes];
      }
      branch.weapons.push(weaponSkillNode(skill));
    }
  }
  return [...branches.values()].map((branch) => {
    const level = branch.level;
    const levelText = level === null ? "" : `${level}. fok`;
    return {
      ...branch,
      levelText,
      title: level === null ? branch.name : `${branch.name} ${level}. fok`,
      open: branch.weapons.some((weapon) => weapon.ownLevel > 0),
    };
  });
}
