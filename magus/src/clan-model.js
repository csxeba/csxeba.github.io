const CLANS = {
  "anat-akhan": {
    label: "Anat-Akhan klán",
    title: "Anat-Akhan",
  },
};

export function clanName(clan) {
  if (typeof clan !== "string" || clan === "") {
    return null;
  }
  return CLANS[clan]?.label ?? clan;
}

export function heroTitle(classId, className, clan, subclass) {
  const classLabel = typeof className === "string" && className !== "" ? className : null;
  if (classLabel === null) {
    return null;
  }
  if (classId === "fejvadasz" && clan === "anat-akhan") {
    const clanTitle = CLANS[clan].title;
    const subclassLabel = typeof subclass === "string" ? subclass.trim() : "";
    return subclassLabel === ""
      ? `${classLabel} – ${clanTitle}`
      : `${classLabel} – ${clanTitle} ${subclassLabel}`;
  }
  return classLabel;
}
