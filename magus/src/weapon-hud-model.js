export const STANCE_LABELS = {
  base: "Alapállás",
  repeat: "Ismétlő csel",
  double_defence: "Kettős védelem",
};

function signedStat(value) {
  return value > 0 ? `+${value}` : String(value);
}

function weaponStats(weapon) {
  if (weapon.kind === "ranged" || weapon.kind === "thrown") {
    const stats = [
      { label: "CÉ", value: signedStat(weapon.ce) },
      { label: "Sp", value: weapon.damage },
    ];
    if (Number.isInteger(weapon.ammo)) {
      stats.push({ label: "Lőszer", value: String(weapon.ammo) });
    }
    return stats;
  }
  return [
    { label: "KÉ", value: signedStat(weapon.ke) },
    { label: "TÉ", value: signedStat(weapon.te) },
    { label: "VÉ", value: signedStat(weapon.ve) },
    { label: "Sp", value: weapon.damage },
  ];
}

function effectiveText(eff) {
  if (!eff) {
    return null;
  }
  return `Tényleges: KÉ ${eff.ke} · TÉ ${eff.te} · VÉ ${eff.ve}`;
}

function emptyModel() {
  return {
    windows: [],
    stances: { visible: false, current: null, defenceSlots: [], options: [] },
    rage: {
      visible: false,
      enabled: false,
      reason: null,
      active: false,
      roundsLeft: null,
      label: "Harci láz",
      endLegal: false,
      endReason: null,
      allyInSight: false,
      failureChance: null,
      tooltip: null,
    },
    controlsEnabled: false,
  };
}

function weaponWindow(hand, label, { slot, weapon, state, stateText, gripLabel, stats, effective, picker, enabled }) {
  return {
    hand,
    label,
    slot,
    weapon,
    state,
    stateText,
    gripLabel,
    stats,
    effective: effective ?? null,
    effectiveText: effectiveText(effective ?? null),
    picker,
    enabled,
  };
}

export function weaponHudModel(request, sheet, { viewedIsActor = true, answerable = true } = {}) {
  if (!request || !sheet) {
    return emptyModel();
  }
  const controlsEnabled = viewedIsActor === true && answerable === true;
  const draws = Array.isArray(request.options?.draws) ? request.options.draws : [];
  const weapons = Array.isArray(request.weapons) ? request.weapons : [];
  const findWeapon = (slot) => weapons.find((weapon) => weapon.slot === slot) ?? null;
  const formatPickerLabel = (option, hand) => {
    if (hand === "main") {
      return findWeapon(option.slot)?.name ?? `Hely ${option.slot}`;
    }
    return findWeapon(option.off_slot)?.name ?? `Hely ${option.off_slot}`;
  };
  const gripOf = (weapon) => ((weapon.hands ?? 1) === 2 ? "2K" : "1K");

  const mainSlot = Number.isInteger(request.in_hand) ? request.in_hand : null;
  const mainWeapon = mainSlot === null ? null : findWeapon(mainSlot);
  const mainWindow = weaponWindow("main", "Fő kéz", {
    slot: mainSlot,
    weapon: mainWeapon,
    state: mainWeapon ? "armed" : "empty",
    stateText: mainWeapon ? "" : "Üres",
    gripLabel: mainWeapon ? gripOf(mainWeapon) : "",
    stats: mainWeapon ? weaponStats(mainWeapon) : [],
    effective: sheet.hands?.main?.effective ?? null,
    picker: draws
      .filter((option) => option.off_slot === null)
      .map((option) => ({
        slot: option.slot,
        off_slot: null,
        legal: option.legal === true,
        reason: option.reason ?? null,
        weapon: findWeapon(option.slot),
        label: formatPickerLabel(option, "main"),
      })),
    enabled: controlsEnabled,
  });

  let offWindow;
  if (mainWeapon && (mainWeapon.hands ?? 1) === 2) {
    offWindow = weaponWindow("off", "Másodlagos kéz", {
      slot: null,
      weapon: null,
      state: "two_handed",
      stateText: "Kétkezes fogás",
      gripLabel: "",
      stats: [],
      effective: null,
      picker: [],
      enabled: false,
    });
  } else {
    const offSlot = Number.isInteger(request.off_hand) ? request.off_hand : null;
    const offWeapon = offSlot === null ? null : findWeapon(offSlot);
    const shield = sheet.hands?.shield ?? null;
    if (offWeapon === null && shield !== null && typeof shield === "object") {
      const shieldWeapon = {
        id: shield.id,
        name: shield.name,
        kind: "shield",
        hands: 1,
        ve: shield.ve,
        mgt: shield.mgt,
      };
      offWindow = weaponWindow("off", "Másodlagos kéz", {
        slot: null,
        weapon: shieldWeapon,
        state: "shield",
        stateText: "",
        gripLabel: "",
        stats: [
          { label: "VÉ", value: signedStat(shield.ve ?? 0) },
          { label: "MGT", value: signedStat(shield.mgt ?? 0) },
        ],
        effective: null,
        picker: [],
        enabled: false,
      });
    } else {
      offWindow = weaponWindow("off", "Másodlagos kéz", {
        slot: offSlot,
        weapon: offWeapon,
        state: offWeapon ? "armed" : "empty",
        stateText: offWeapon ? "" : "Üres",
        gripLabel: offWeapon ? gripOf(offWeapon) : "",
        stats: offWeapon ? weaponStats(offWeapon) : [],
        effective: sheet.hands?.off?.effective ?? null,
        picker: draws
          .filter((option) => option.slot === request.in_hand && option.off_slot !== null)
          .map((option) => ({
            slot: option.slot,
            off_slot: option.off_slot,
            legal: option.legal === true,
            reason: option.reason ?? null,
            weapon: findWeapon(option.off_slot),
            label: formatPickerLabel(option, "off"),
          })),
        enabled: controlsEnabled,
      });
    }
  }

  const rawStances = Array.isArray(request.options?.stances) ? request.options.stances : [];
  const activeEntry = rawStances.find((option) => option.active === true) ?? rawStances[0] ?? null;
  const current = activeEntry
    ? { stance: activeEntry.stance, defenceSlot: activeEntry.defence_slot }
    : null;
  const uniqueDefenceSlots = [];
  for (const option of rawStances) {
    if (!uniqueDefenceSlots.includes(option.defence_slot)) {
      uniqueDefenceSlots.push(option.defence_slot);
    }
  }
  const stances = {
    visible: rawStances.length > 0,
    current,
    defenceSlots: uniqueDefenceSlots.map((slot) => ({
      slot,
      label: findWeapon(slot)?.name ?? `Hely ${slot}`,
    })),
    options: rawStances
      .filter((option) => option.defence_slot === current?.defenceSlot)
      .map((option) => ({
        stance: option.stance,
        label: STANCE_LABELS[option.stance] ?? option.stance,
        defenceSlot: option.defence_slot,
        legal: option.legal === true,
        reason: option.reason ?? null,
        active: option.active === true,
      })),
  };

  const rawRage = request.options?.rage ?? null;
  const available = rawRage?.available === true;
  const active = rawRage?.active === true;
  const roundsLeft = rawRage?.rounds_left ?? null;
  const endLegal = rawRage?.end_legal === true;
  const endReason = rawRage?.end_reason ?? null;
  const allyInSight = rawRage?.ally_in_sight === true;
  const failureChance = Number.isInteger(rawRage?.failure_chance)
    ? rawRage.failure_chance
    : null;
  const reason = active
    ? endLegal
      ? null
      : (endReason ?? rawRage?.reason ?? null)
    : (rawRage?.reason ?? null);
  const tooltipParts = [];
  if (active && endLegal && failureChance !== null) {
    tooltipParts.push(
      `Kattintásra megpróbálod megszakítani: ${100 - failureChance}% eséllyel sikerül.`,
    );
  }
  if (allyInSight && failureChance !== null) {
    tooltipParts.push(
      `Társ a látómezőben: ${failureChance}% eséllyel elveszíted az uralmad.`,
    );
  }
  if (reason !== null) {
    tooltipParts.push(reason);
  }
  const rage = {
    visible: available || active,
    enabled: (active ? endLegal : rawRage?.legal === true) && controlsEnabled,
    reason,
    active,
    roundsLeft,
    label: active
      ? roundsLeft === null
        ? "Harci láz (végtelen)"
        : `Harci láz (${roundsLeft} kör)`
      : "Harci láz",
    endLegal,
    endReason,
    allyInSight,
    failureChance,
    tooltip: tooltipParts.length > 0 ? tooltipParts.join(" ") : null,
  };

  return {
    windows: [mainWindow, offWindow],
    stances,
    rage,
    controlsEnabled,
  };
}
