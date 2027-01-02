import { PALETTE } from "./power-fx-batch.js";
import { DECAL, SPRITE } from "./power-fx-stage.js";
import { feetAt, headAt, point } from "./power-fx-anchors.js";
import { LIGHT_COLORS, smooth } from "./power-fx-spells.js";
import { GATE_BEHIND, GATE_CLOSES, GATE_STEP, INTERVENER_MS, LEAVE_STEP, phase } from "./intervener-motion.js";

const MAX_RIFTS = 6;
const MAX_SECONDS = 8;
const RIFT_SIZE = 0.86;
const SEAM_OPEN = 0.05;
const WORD_COLOR = 0xff3c50;
const WORD_SPEED = 6.5;
const WORD_CREST = 0.42;
const WORD_DELAY = 0.12;
const WORD_FADE = 0.75;
const WORD_STILL_SECONDS = 1.5;

function cellMiddle(cell) {
  return { x: cell[0] + 0.5, z: cell[1] + 0.5 };
}

function straight(yaw) {
  const x = Math.sin(yaw);
  const z = Math.cos(yaw);
  return Math.abs(x) >= Math.abs(z) ? { x: Math.sign(x), z: 0 } : { x: 0, z: Math.sign(z) };
}

function gateRifts(event, fighterViews, caster) {
  const data = event.data ?? {};
  const members = data.opened === true && Array.isArray(data.members) ? data.members : [];
  const arrivals = members
    .filter((id) => Array.isArray(data.positions?.[id]))
    .map((id) => {
      const yaw = fighterViews?.get(id)?.group.rotation.y ?? caster?.group.rotation.y ?? 0;
      return { ...cellMiddle(data.positions[id]), way: straight(yaw) };
    });
  if (arrivals.length > 0) {
    return arrivals.slice(0, MAX_RIFTS);
  }
  const way = straight(caster?.group.rotation.y ?? 0);
  return (data.cells ?? []).slice(0, MAX_RIFTS).map((cell) => ({ ...cellMiddle(cell), way }));
}

function drawRift(stage, rift, open, alpha, seed, size = RIFT_SIZE) {
  stage.decal(DECAL.rift, rift.x, size * 0.98, rift.z, rift.way.x, 0, rift.way.z, size, PALETTE.dark, alpha, seed, open);
}

function shedSparks(stage, rift, count, size) {
  for (let index = 0; index < count; index += 1) {
    const angle = stage.random() * Math.PI * 2;
    const aside = Math.cos(angle) * size * 0.6;
    const y = size + Math.sin(angle) * size * 0.9;
    const speed = 0.5 + stage.random() * 0.8;
    const x = rift.x - rift.way.z * aside;
    const z = rift.z + rift.way.x * aside;
    stage.emit(SPRITE.hex, x, y, z, rift.way.x * speed, stage.spread(0.7), rift.way.z * speed, 0.013);
    if (index % 3 === 0) {
      stage.emit(SPRITE.ink, x, Math.max(0.1, y * 0.5), z, rift.way.x * speed * 0.5, 0.2, rift.way.z * speed * 0.5, 0.15, 0.8);
    }
  }
}

function shareClock(progress, seconds) {
  return (age) => Math.max(0, Math.min(1, progress === null ? age / seconds : progress()));
}

export function gateRift(stage, event, { fighterViews = null, caster = null, progress = null, still = false } = {}) {
  const opened = event.data?.opened === true;
  const rifts = gateRifts(event, fighterViews, caster).map((rift) => ({
    ...rift,
    x: rift.x - rift.way.x * GATE_BEHIND,
    z: rift.z - rift.way.z * GATE_BEHIND,
    seed: stage.random() * 9,
  }));
  const shareAt = shareClock(progress, INTERVENER_MS.intervener_gate / 1000);
  let shed = 0;
  return {
    seconds: MAX_SECONDS,
    step(age) {
      const share = shareAt(age);
      if (share >= 1) {
        return false;
      }
      const widest = opened ? 1 : 0.3;
      const opening = still ? 1 : phase({ from: 0.02, to: GATE_STEP.from }, share);
      const closing = still ? 0 : phase(opened ? GATE_CLOSES : { from: 0.3, to: 0.6 }, share);
      const open = Math.max(SEAM_OPEN, widest * opening * (1 - closing));
      const alpha = still ? 0.9 : smooth(share / 0.06) * (1 - smooth((closing - 0.8) / 0.2));
      for (const rift of rifts) {
        drawRift(stage, rift, open, alpha, rift.seed);
        stage.decal(DECAL.pool, rift.x + rift.way.x * 0.3, 0.05, rift.z + rift.way.z * 0.3, 0, 1, 0, 0.55 * open + 0.1, PALETTE.dark, alpha * 0.8, rift.seed);
        stage.light(rift.x + rift.way.x * 0.4, 0.9, rift.z + rift.way.z * 0.4, LIGHT_COLORS.dark, 4.6 * open * alpha);
      }
      while (!still && shed < Math.min(age, 1.9)) {
        rifts.forEach((rift) => shedSparks(stage, rift, 2, RIFT_SIZE * Math.max(0.3, open)));
        shed += 0.04;
      }
      return true;
    },
  };
}

export function wordWave(stage, event, { caster = null, center, still = false } = {}) {
  const cells = (event.data?.cells ?? [])
    .filter((cell) => Array.isArray(cell) && cell.length === 2)
    .map((cell) => {
      const { x, z } = cellMiddle(cell);
      return { x, z, delay: WORD_DELAY + Math.hypot(x - center.x, z - center.z) / WORD_SPEED, seed: stage.random() * 9 };
    });
  const mouth = point();
  return {
    seconds: still ? WORD_STILL_SECONDS : Math.max(WORD_FADE, ...cells.map(({ delay }) => delay + WORD_FADE)),
    step(age) {
      if (still) {
        for (const { x, z, seed } of cells) {
          stage.decal(DECAL.hoop, x, 0.07, z, 0, 1, 0, 0.46, PALETTE.blood, 0.9, seed);
        }
        return true;
      }
      if (caster !== null && age < 0.75) {
        headAt(caster, mouth);
        const spoken = age / 0.75;
        stage.decal(DECAL.ripple, mouth.x, mouth.y, mouth.z, 0, 0, 0, 0.3 + spoken * 0.75, PALETTE.blood, 1 - spoken, 1, spoken);
      }
      let strength = 0;
      for (const { x, z, delay, seed } of cells) {
        const own = age - delay;
        if (own <= 0 || own > WORD_FADE) {
          continue;
        }
        const crest = Math.sin(Math.min(1, own / WORD_CREST) * Math.PI);
        const fade = 1 - smooth(own / WORD_FADE);
        strength = Math.max(strength, crest);
        stage.decal(DECAL.light, x, 0.055, z, 0, 1, 0, 0.72, PALETTE.blood, 0.9 * fade, seed);
        stage.decal(DECAL.hoop, x, 0.07 + crest * 0.22, z, 0, 1, 0, 0.2 + 0.34 * smooth(own / 0.4), PALETTE.blood, fade, seed);
        stage.flame(x, 0.02, z, 0.42, 0.62 * crest, crest, seed, PALETTE.blood);
      }
      stage.light(center.x, 0.9, center.z, WORD_COLOR, 4 * strength);
      return true;
    },
  };
}

export function leavingRift(stage, { caster, progress = null } = {}) {
  const feet = feetAt(caster, point());
  const way = straight(caster.group.rotation.y);
  const rift = { x: feet.x - way.x * 0.3, z: feet.z - way.z * 0.3, way, seed: stage.random() * 9 };
  const shareAt = shareClock(progress, INTERVENER_MS.intervener_leave / 1000);
  const size = RIFT_SIZE * 1.05;
  let shed = 0;
  return {
    seconds: MAX_SECONDS,
    step(age) {
      const share = shareAt(age);
      if (share >= 1) {
        return false;
      }
      const open = phase({ from: 0, to: LEAVE_STEP.from }, share) * (1 - phase({ from: LEAVE_STEP.to, to: 0.98 }, share));
      const alpha = smooth(share / 0.06) * (1 - smooth((share - 0.92) / 0.08));
      drawRift(stage, rift, Math.max(SEAM_OPEN, open), alpha, rift.seed, size);
      stage.light(rift.x + way.x * 0.4, 1, rift.z + way.z * 0.4, LIGHT_COLORS.dark, 4.6 * open);
      while (shed < Math.min(age, 1.3)) {
        shedSparks(stage, rift, 2, size * Math.max(0.3, open));
        shed += 0.04;
      }
      return true;
    },
  };
}

export function drawSeams(stage, state, fighterViews, clock) {
  let drawn = 0;
  for (const [id, fighter] of Object.entries(state?.fighters ?? {})) {
    if (fighter.intervener !== true || fighter.present === false) {
      continue;
    }
    const way = straight(fighterViews?.get(id)?.group.rotation.y ?? 0);
    for (const notice of fighter.announced ?? []) {
      for (const cell of notice.kind === "gate" ? notice.cells : []) {
        if (drawn >= MAX_RIFTS) {
          return;
        }
        drawn += 1;
        const { x, z } = cellMiddle(cell);
        const seed = cell[0] * 1.7 + cell[1] * 0.9;
        const pulse = 0.5 + 0.18 * Math.sin(clock * 2.2 + seed);
        drawRift(stage, { x: x - way.x * GATE_BEHIND, z: z - way.z * GATE_BEHIND, way }, SEAM_OPEN, pulse, seed, 0.6);
      }
    }
  }
}
