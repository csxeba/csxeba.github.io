function isObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function stringList(value) {
  if (!Array.isArray(value)) {
    return null;
  }
  return value.filter((item) => typeof item === "string" && item !== "");
}

export function campaignPlayable(entry) {
  const source = isObject(entry?.playable) ? entry.playable : {};
  const races = stringList(source.races);
  const religions = stringList(source.religions);
  return {
    classes: stringList(source.classes) ?? [],
    races: races !== null && races.length > 0 ? races : null,
    religions: religions !== null && religions.length > 0 ? religions : null,
    fixedHero:
      typeof source.fixed_hero === "string" && source.fixed_hero !== ""
        ? source.fixed_hero
        : null,
    reason: typeof entry?.playable_reason === "string" ? entry.playable_reason : "",
    customReason: typeof entry?.custom_reason === "string" ? entry.custom_reason : "",
  };
}

export function campaignRestrictionText(entry) {
  return campaignPlayable(entry).reason;
}

export function campaignClassReason(entry, classId) {
  const info = campaignPlayable(entry);
  if (typeof classId !== "string" || classId === "") {
    return info.reason;
  }
  if (info.classes.length === 0 || info.classes.includes(classId)) {
    return "";
  }
  return info.reason;
}

export function campaignHeroReason(entry, heroId) {
  const info = campaignPlayable(entry);
  if (info.fixedHero !== null && heroId !== info.fixedHero) {
    return info.reason;
  }
  return "";
}

export function campaignCustomReason(entry) {
  const info = campaignPlayable(entry);
  if (info.customReason !== "") {
    return info.customReason;
  }
  if (info.fixedHero !== null) {
    return info.reason;
  }
  return "";
}

export function campaignDefaultClass(entry, fallback = "harcos") {
  const info = campaignPlayable(entry);
  if (info.classes.length === 0) {
    return fallback;
  }
  return info.classes.includes(fallback) ? fallback : info.classes[0];
}

export function campaignDraftProblems(campaign, draft) {
  if (!isObject(campaign)) {
    return [];
  }
  const info = campaignPlayable(campaign);
  const classId = typeof draft?.class_id === "string" ? draft.class_id : "";
  const religion = typeof draft?.religion === "string" ? draft.religion : "";
  const problems = [];
  if (info.fixedHero !== null) {
    problems.push({ field: "class_id", text: info.reason });
  } else if (info.classes.length > 0 && !info.classes.includes(classId)) {
    problems.push({ field: "class_id", text: info.reason });
  }
  if (info.races !== null && !info.races.includes("ember")) {
    problems.push({ field: "class_id", text: info.reason });
  }
  if (
    info.religions !== null &&
    religion !== "" &&
    !info.religions.includes(religion)
  ) {
    problems.push({ field: "religion", text: info.reason });
  }
  return problems;
}
