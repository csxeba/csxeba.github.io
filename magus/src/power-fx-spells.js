import { PALETTE } from "./power-fx-batch.js";
import { DECAL, SPRITE } from "./power-fx-stage.js";
import { castingSide, chestAt, copyPoint, feetAt, handAt, headAt, point } from "./power-fx-anchors.js";
import { createStrand, drawStrand, shapeStrand } from "./power-fx-lightning.js";

export const LIGHT_COLORS = {
  fire: 0xff8a34,
  lightning: 0x5c90ff,
  holy: 0xffdc8c,
  dark: 0x8a3cff,
  mind: 0x4fe0cc,
};

const DRAIN_SEGMENTS = 22;
const RESTRIKE_SECONDS = 0.05;
const TAU = Math.PI * 2;

function clamp01(value) {
  return Math.max(0, Math.min(1, value));
}

export function smooth(value) {
  const t = clamp01(value);
  return t * t * (3 - 2 * t);
}

function flightSeconds(from, to, speed, longest) {
  const distance = Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z);
  return Math.max(0.14, Math.min(longest, distance / speed));
}

function lerpPoint(out, from, to, t, arch = 0) {
  out.x = from.x + (to.x - from.x) * t;
  out.y = from.y + (to.y - from.y) * t + Math.sin(t * Math.PI) * arch;
  out.z = from.z + (to.z - from.z) * t;
  return out;
}

function targetPoint(cast, out) {
  if (cast.target !== null) {
    chestAt(cast.target, out);
  } else {
    copyPoint(out, cast.center);
    out.y = 0.3;
  }
  if (cast.missed) {
    const dx = out.x - cast.origin.x;
    const dz = out.z - cast.origin.z;
    const distance = Math.hypot(dx, dz) + 0.001;
    out.x += (dx / distance) * 0.5 - (dz / distance) * 0.6;
    out.z += (dz / distance) * 0.5 + (dx / distance) * 0.6;
    out.y = 0.08;
  }
  return out;
}

function casterHand(cast, out) {
  if (cast.actor === null) {
    copyPoint(out, cast.origin);
    out.y = 0.7;
    return out;
  }
  return handAt(cast.actor, castingSide(cast.actor, cast.center), out);
}

function shower(stage, kind, at, count, speed, size, rise = 0.4, lifeScale = 1) {
  for (let index = 0; index < count; index += 1) {
    const angle = stage.random() * TAU;
    const pitch = stage.random() * 1.5 - 0.35;
    const flat = Math.cos(pitch) * speed * (0.35 + stage.random() * 0.65);
    stage.emit(
      kind,
      at.x,
      at.y,
      at.z,
      Math.cos(angle) * flat,
      Math.sin(pitch) * speed * 0.8 + rise,
      Math.sin(angle) * flat,
      size,
      lifeScale,
    );
  }
}

function fireBlast(stage, at, scale) {
  stage.emit(SPRITE.flash, at.x, at.y, at.z, 0, 0, 0, 1.15 * scale);
  stage.emit(SPRITE.flash, at.x, at.y, at.z, 0, 0, 0, 0.6 * scale, 1.6);
  shower(stage, SPRITE.flame, at, Math.round(16 * scale), 2.3 * scale, 0.26 * scale, 0.5);
  shower(stage, SPRITE.flame, at, Math.round(7 * scale), 0.8 * scale, 0.4 * scale, 0.7, 1.25);
  shower(stage, SPRITE.spark, at, Math.round(18 * scale), 4.4 * scale, 0.022, 1.6);
  shower(stage, SPRITE.ember, at, Math.round(12 * scale), 1.8 * scale, 0.032, 0.6, 1.2);
  stage.wave(DECAL.shock, at.x, 0.06, at.z, 0, 1, 0, 0.15, 1.15 * scale, 0.42, PALETTE.fire, 0.95);
}

function fireSmoke(stage, at, scale) {
  shower(stage, SPRITE.smoke, at, Math.round(7 * scale), 0.7 * scale, 0.2 * scale, 0.9);
}

function fireBolt(stage, cast) {
  const from = casterHand(cast, point());
  const to = targetPoint(cast, point());
  const head = copyPoint(point(), from);
  const tail = copyPoint(point(), from);
  const flight = flightSeconds(from, to, 13, 0.44);
  const aim = Math.atan2(to.z - from.z, to.x - from.x);
  let landed = false;
  let smoked = false;
  stage.emit(SPRITE.flash, from.x, from.y, from.z, 0, 0, 0, 0.55);
  for (let index = 0; index < 10; index += 1) {
    const angle = aim + stage.spread(0.7);
    stage.emit(SPRITE.spark, from.x, from.y, from.z, Math.cos(angle) * 2.6, 0.6 + stage.random(), Math.sin(angle) * 2.6, 0.018, 0.7);
  }
  return {
    seconds: flight + 0.75,
    step(age) {
      if (age < flight) {
        const t = age / flight;
        targetPoint(cast, to);
        lerpPoint(head, from, to, t * (0.65 + 0.35 * t), 0.1);
        const travelled = Math.hypot(head.x - tail.x, head.y - tail.y, head.z - tail.z);
        const puffs = Math.min(9, Math.ceil(travelled / 0.06));
        for (let index = 0; index < puffs; index += 1) {
          const mix = index / puffs;
          const x = tail.x + (head.x - tail.x) * mix;
          const y = tail.y + (head.y - tail.y) * mix;
          const z = tail.z + (head.z - tail.z) * mix;
          stage.emit(SPRITE.flame, x, y, z, stage.spread(0.5), stage.spread(0.4), stage.spread(0.5), 0.09 + 0.06 * mix, 0.7);
          if (index % 2 === 0) {
            stage.emit(SPRITE.ember, x, y, z, stage.spread(0.8), stage.spread(0.6), stage.spread(0.8), 0.024, 0.8);
          }
          if (index % 4 === 0) {
            stage.emit(SPRITE.smoke, x, y, z, stage.spread(0.15), 0.1, stage.spread(0.15), 0.1, 0.6);
          }
        }
        copyPoint(tail, head);
        stage.sprite(SPRITE.glow, head.x, head.y, head.z, 0.7, 0.6);
        stage.sprite(SPRITE.glow, head.x, head.y, head.z, 0.3, 1);
        stage.light(head.x, head.y + 0.15, head.z, LIGHT_COLORS.fire, 4.3);
        return;
      }
      if (!landed) {
        landed = true;
        fireBlast(stage, to, cast.missed ? 0.6 : 1);
      }
      if (!smoked && age > flight + 0.32) {
        smoked = true;
        fireSmoke(stage, to, 1);
      }
      const fade = 1 - (age - flight) / 0.75;
      stage.light(to.x, to.y + 0.35, to.z, LIGHT_COLORS.fire, 9.3 * fade * fade);
    },
  };
}

function fireBurst(stage, cast) {
  const at = copyPoint(point(), cast.center);
  at.y = 0.35;
  const radius = Math.max(1.2, Math.min(3.2, 0.6 + (cast.intensity ?? 1) * 0.6));
  const seed = stage.random() * 10;
  const tongues = Math.round(18 + radius * 14);
  let delayed = false;
  let smoked = false;
  fireBlast(stage, at, Math.min(2, 0.9 + radius * 0.35));
  stage.wave(DECAL.shock, at.x, 0.07, at.z, 0, 1, 0, 0.2, radius * 1.25, 0.5, PALETTE.fire, 1);
  stage.wave(DECAL.embers, at.x, 0.04, at.z, 0, 1, 0, radius * 0.7, radius * 0.9, 1.3, PALETTE.fire, 1);
  return {
    seconds: 1.15,
    step(age) {
      if (!delayed && age > 0.09) {
        delayed = true;
        shower(stage, SPRITE.flame, at, 14, 1.7 * radius, 0.36, 1.2, 1.2);
        shower(stage, SPRITE.flame, at, 16, 2.6 * radius, 0.28, 0.5, 1);
        stage.wave(DECAL.shock, at.x, 0.08, at.z, 0, 1, 0, 0.1, radius * 0.8, 0.45, PALETTE.fire, 0.7);
      }
      if (!smoked && age > 0.44) {
        smoked = true;
        fireSmoke(stage, at, 1.8);
      }
      const front = smooth(age / 0.24);
      const fade = 1 - smooth((age - 0.3) / 0.6);
      for (let index = 0; index < tongues; index += 1) {
        const angle = (index / tongues) * TAU + Math.sin(index * 12.9 + seed) * 0.3;
        const reach = radius * Math.sqrt((index * 0.618) % 1) * front;
        const x = at.x + Math.cos(angle) * reach;
        const z = at.z + Math.sin(angle) * reach;
        const height = (1.25 - (reach / radius) * 0.6) * fade * (0.75 + 0.25 * Math.sin(index * 4.1));
        stage.flame(x, 0.02, z, 0.24 + 0.1 * fade, height, fade, seed + index * 1.7, PALETTE.fire, Math.cos(angle) * 0.18, Math.sin(angle) * 0.18);
      }
      const glow = 1 - age / 1.15;
      stage.sprite(SPRITE.glow, at.x, at.y, at.z, radius * 1.1, 0.7 * glow * glow);
      stage.light(at.x, 0.9, at.z, LIGHT_COLORS.fire, 14.9 * glow * glow);
    },
  };
}

function lineEnd(cast, length, out) {
  const last = cast.cells.length > 0 ? cast.cells[cast.cells.length - 1] : null;
  const toX = last === null ? cast.center.x : last[0] + 0.5;
  const toZ = last === null ? cast.center.z : last[1] + 0.5;
  let dx = toX - cast.origin.x;
  let dz = toZ - cast.origin.z;
  let distance = Math.hypot(dx, dz);
  if (distance < 0.1) {
    const yaw = cast.actor?.group.rotation?.y ?? 0;
    dx = Math.sin(yaw);
    dz = Math.cos(yaw);
    distance = 1;
  }
  const reach = last === null ? length : distance;
  out.x = cast.origin.x + (dx / distance) * reach;
  out.z = cast.origin.z + (dz / distance) * reach;
  return out;
}

function fireLine(stage, cast) {
  const end = lineEnd(cast, 6, point());
  const from = casterHand(cast, point());
  const dx = end.x - cast.origin.x;
  const dz = end.z - cast.origin.z;
  const length = Math.hypot(dx, dz);
  const ux = dx / length;
  const uz = dz / length;
  const sweep = Math.min(0.5, 0.12 + length * 0.04);
  const seconds = sweep + 0.75;
  const count = Math.min(60, Math.round(length * 5));
  const seed = stage.random() * 10;
  let reached = 0.3;
  stage.emit(SPRITE.flash, from.x, from.y, from.z, 0, 0, 0, 0.8);
  return {
    seconds,
    step(age) {
      const front = 0.3 + (length - 0.3) * clamp01(age / sweep);
      while (reached < front) {
        const x = cast.origin.x + ux * reached;
        const z = cast.origin.z + uz * reached;
        const height = Math.max(0.2, 0.62 - reached * 0.3);
        stage.emit(SPRITE.flame, x, height, z, ux * 3 + stage.spread(0.6), 0.5, uz * 3 + stage.spread(0.6), 0.3, 1);
        stage.emit(SPRITE.spark, x, 0.3, z, ux * 3 + stage.spread(2), 1.6 + stage.random() * 1.4, uz * 3 + stage.spread(2), 0.02);
        stage.emit(SPRITE.ember, x, 0.3, z, stage.spread(0.9), 0.9, stage.spread(0.9), 0.03, 1.2);
        if (stage.random() < 0.4) {
          stage.emit(SPRITE.smoke, x, 0.5, z, stage.spread(0.3), 0.4, stage.spread(0.3), 0.2);
        }
        if (stage.random() < 0.25) {
          stage.wave(DECAL.embers, x, 0.04, z, 0, 1, 0, 0.5, 0.6, 0.9, PALETTE.fire, 0.8);
        }
        reached += 0.16;
      }
      for (let index = 0; index < count; index += 1) {
        const along = 0.35 + ((length - 0.2) * (index + 0.5)) / count;
        const born = (along / length) * sweep;
        const own = age - born;
        if (own <= 0) {
          continue;
        }
        const envelope = smooth(own / 0.09) * (1 - smooth((own - 0.18) / 0.5));
        const side = Math.sin(index * 7.7 + seed) * 0.24;
        stage.flame(
          cast.origin.x + ux * along - uz * side,
          0.02,
          cast.origin.z + uz * along + ux * side,
          0.24,
          0.85 * envelope,
          Math.min(1, envelope * 1.4),
          seed + index * 1.31,
          PALETTE.fire,
          ux * 0.22,
          uz * 0.22,
        );
      }
      const lit = clamp01(age / sweep) * 0.75;
      const fade = 1 - smooth((age - sweep) / 0.7);
      stage.light(cast.origin.x + dx * lit, 0.8, cast.origin.z + dz * lit, LIGHT_COLORS.fire, 9.3 * fade);
    },
  };
}

function fireZone(stage, cast) {
  const from = casterHand(cast, point());
  const chest = point();
  const seed = stage.random() * 9;
  let released = false;
  return {
    seconds: 0.8,
    step(age) {
      if (cast.actor !== null) {
        chestAt(cast.actor, chest);
      } else {
        copyPoint(chest, from);
      }
      const fade = 1 - smooth((age - 0.15) / 0.6);
      const radius = 0.35 + smooth(age / 0.4) * 0.65;
      for (let index = 0; index < 14; index += 1) {
        const angle = (index / 14) * TAU + age * 3 + seed;
        stage.flame(cast.origin.x + Math.cos(angle) * radius, 0.02, cast.origin.z + Math.sin(angle) * radius, 0.2, 0.55 * fade, fade, seed + index);
      }
      if (!released) {
        released = true;
        shower(stage, SPRITE.ember, chest, 18, 1.8, 0.035, 1.4);
        stage.wave(DECAL.shock, cast.origin.x, 0.06, cast.origin.z, 0, 1, 0, 0.2, 1.5, 0.5, PALETTE.fire, 0.9);
      }
      stage.light(chest.x, chest.y + 0.2, chest.z, LIGHT_COLORS.fire, 5.6 * fade);
    },
  };
}

function fireSelf(stage, cast) {
  const feet = point();
  const chest = point();
  const seed = stage.random() * 9;
  const bearer = cast.target ?? cast.actor;
  let climbed = 0;
  let flared = false;
  return {
    seconds: 0.95,
    step(age) {
      if (bearer !== null) {
        feetAt(bearer, feet);
        chestAt(bearer, chest);
      } else {
        copyPoint(feet, cast.origin);
        copyPoint(chest, cast.origin);
        chest.y = 0.7;
      }
      const rise = smooth(age / 0.6);
      const twist = 1 - smooth((age - 0.55) / 0.35);
      for (let index = 0; index < 27; index += 1) {
        const arm = index % 3;
        const height = rise - Math.floor(index / 3) * 0.055;
        if (height <= 0) {
          continue;
        }
        const angle = height * 8 + (arm * TAU) / 3 + seed;
        const radius = 0.4 - height * 0.16;
        const strength = twist * (1 - Math.floor(index / 3) / 9);
        stage.flame(feet.x + Math.cos(angle) * radius, height * 0.95, feet.z + Math.sin(angle) * radius, 0.13, 0.36 * strength, strength, seed + index * 1.3);
      }
      while (climbed < rise) {
        stage.emit(SPRITE.ember, feet.x + stage.spread(0.35), climbed, feet.z + stage.spread(0.35), 0, 1, 0, 0.028);
        climbed += 0.03;
      }
      const ring = 1 - smooth((age - 0.4) / 0.5);
      for (let index = 0; index < 16; index += 1) {
        const angle = (index / 16) * TAU + seed;
        stage.flame(feet.x + Math.cos(angle) * 0.42, 0.02, feet.z + Math.sin(angle) * 0.42, 0.18, (0.55 + 0.3 * Math.sin(index * 2.7)) * ring * smooth(age / 0.12), ring, seed + index * 2.1);
      }
      if (!flared && age > 0.5) {
        flared = true;
        stage.emit(SPRITE.flash, chest.x, chest.y, chest.z, 0, 0, 0, 0.8);
        shower(stage, SPRITE.spark, chest, 10, 2.6, 0.018, 1);
      }
      const pulse = Math.sin(clamp01(age / 0.95) * Math.PI);
      stage.light(chest.x, chest.y + 0.3, chest.z, LIGHT_COLORS.fire, 5.6 * pulse);
    },
  };
}

const crackleFrom = point();
const crackleTo = point();

export function crackle(stage, center, strand, size) {
  const a = stage.random() * TAU;
  const b = a + 1.2 + stage.random() * 2.4;
  crackleFrom.x = center.x + Math.cos(a) * size;
  crackleFrom.y = Math.max(0.05, center.y + stage.spread(size * 1.3));
  crackleFrom.z = center.z + Math.sin(a) * size;
  crackleTo.x = center.x + Math.cos(b) * size;
  crackleTo.y = Math.max(0.05, center.y + stage.spread(size * 1.3));
  crackleTo.z = center.z + Math.sin(b) * size;
  shapeStrand(strand, crackleFrom, crackleTo, size * 0.55, size * 0.6, stage.random);
}

export function restrikeClock() {
  let next = 0;
  return (age) => {
    if (age < next) {
      return false;
    }
    next = age + RESTRIKE_SECONDS;
    return true;
  };
}

function staticBolt(stage, cast) {
  const from = point();
  const to = targetPoint(cast, point());
  const strand = createStrand();
  cast.source(from);
  shapeStrand(strand, from, to, 0.2, 0.9, stage.random);
  const bodies = cast.missed ? [] : [createStrand(), createStrand()];
  for (let index = 0; index < bodies.length; index += 1) {
    const side = copyPoint(point(), to);
    side.x += index === 0 ? 0.19 : -0.17;
    side.y = Math.max(0.05, side.y + (index === 0 ? 0.14 : -0.12));
    shapeStrand(bodies[index], to, side, 0.08, 0.3, stage.random);
  }
  return {
    seconds: 0.25,
    step() {
      stage.sprite(SPRITE.voltGlow, from.x, from.y, from.z, 0.42, 0.8);
      stage.sprite(SPRITE.voltGlow, to.x, to.y, to.z, 0.75, 0.6);
      stage.light(to.x, to.y + 0.3, to.z, LIGHT_COLORS.lightning, 9.3);
      stage.light(from.x, from.y + 0.2, from.z, LIGHT_COLORS.lightning, 4.3);
      drawStrand(stage, strand, 0.24, 1);
      for (const body of bodies) {
        drawStrand(stage, body, 0.11, 1, 0.6);
      }
    },
  };
}

function lightningBolt(stage, cast) {
  if (cast.static === true) {
    return staticBolt(stage, cast);
  }
  const from = point();
  const spread = point();
  const to = targetPoint(cast, point());
  const strands = [createStrand(), createStrand(), createStrand()];
  const body = [createStrand(), createStrand()];
  const strengths = [1, 0.8, 0.6];
  const due = restrikeClock();
  const thin = cast.thin === true;
  const seconds = 0.85;
  stage.emit(SPRITE.voltFlash, to.x, to.y, to.z, 0, 0, 0, 1.2);
  shower(stage, SPRITE.volt, to, 16, 4, 0.017, 1);
  stage.wave(DECAL.shock, to.x, 0.06, to.z, 0, 1, 0, 0.1, 0.8, 0.3, PALETTE.lightning, 0.8);
  return {
    seconds,
    step(age) {
      cast.source(from);
      const tail = 1 - smooth((age - 0.5) / 0.32);
      if (due(age)) {
        targetPoint(cast, to);
        for (let index = 0; index < strands.length; index += 1) {
          spread.x = to.x + stage.spread(0.13);
          spread.y = Math.max(0.05, to.y + stage.spread(0.2));
          spread.z = to.z + stage.spread(0.13);
          shapeStrand(strands[index], from, spread, 0.2 + index * 0.13, 0.95, stage.random);
          strengths[index] = (index === 0 ? 0.85 : 0.35) + stage.random() * 0.5;
        }
        for (const strand of body) {
          crackle(stage, to, strand, 0.3);
        }
        shower(stage, SPRITE.volt, to, 3, 3, 0.014, 0.8);
      }
      const count = thin ? 1 : strands.length;
      for (let index = 0; index < count; index += 1) {
        const strength = Math.min(1, strengths[index]) * tail;
        drawStrand(stage, strands[index], (index === 0 ? 0.24 : 0.16) * (thin ? 0.75 : 1), strength);
      }
      if (!cast.missed) {
        for (const strand of body) {
          drawStrand(stage, strand, 0.11, tail, 0.6);
        }
      }
      const flicker = tail * (0.6 + strengths[0] * 0.5);
      stage.sprite(SPRITE.voltGlow, from.x, from.y, from.z, 0.42, 0.8 * flicker);
      stage.sprite(SPRITE.voltGlow, to.x, to.y, to.z, 0.75, 0.6 * flicker);
      stage.light(to.x, to.y + 0.3, to.z, LIGHT_COLORS.lightning, 9.3 * flicker);
      stage.light(from.x, from.y + 0.2, from.z, LIGHT_COLORS.lightning, 4.3 * flicker);
    },
  };
}

function lightningNova(stage, cast) {
  const center = copyPoint(point(), cast.center);
  const strands = Array.from({ length: 9 }, () => createStrand());
  const from = point();
  const to = point();
  const due = restrikeClock();
  const radius = 1.6;
  center.y = 0.7;
  stage.emit(SPRITE.voltFlash, center.x, center.y, center.z, 0, 0, 0, 1.3);
  stage.wave(DECAL.shock, center.x, 0.06, center.z, 0, 1, 0, 0.2, radius * 1.15, 0.4, PALETTE.lightning, 0.9);
  shower(stage, SPRITE.volt, center, 22, 4.5, 0.016, 1);
  return {
    seconds: 0.8,
    step(age) {
      const tail = 1 - smooth((age - 0.4) / 0.36);
      if (due(age)) {
        strands.forEach((strand, index) => {
          const angle = (index / strands.length) * TAU + stage.spread(0.35);
          const reach = radius * (0.65 + stage.random() * 0.45) * smooth(0.4 + age * 4);
          from.x = center.x + Math.cos(angle) * 0.15;
          from.y = 0.75 + stage.spread(0.25);
          from.z = center.z + Math.sin(angle) * 0.15;
          to.x = center.x + Math.cos(angle) * reach;
          to.y = 0.05;
          to.z = center.z + Math.sin(angle) * reach;
          shapeStrand(strand, from, to, 0.24, 0.6, stage.random);
        });
      }
      for (const strand of strands) {
        drawStrand(stage, strand, 0.16, tail, 0.6);
      }
      stage.sprite(SPRITE.voltGlow, center.x, center.y, center.z, 0.9, 0.7 * tail);
      stage.light(center.x, 1, center.z, LIGHT_COLORS.lightning, 10.5 * tail);
    },
  };
}

function lightningSelf(stage, cast) {
  const bearer = cast.target ?? cast.actor;
  const chest = point();
  const from = point();
  const to = point();
  const strands = Array.from({ length: 5 }, () => createStrand());
  const due = restrikeClock();
  return {
    seconds: 0.85,
    step(age) {
      if (bearer !== null) {
        chestAt(bearer, chest);
      } else {
        copyPoint(chest, cast.origin);
        chest.y = 0.7;
      }
      const envelope = smooth(age / 0.08) * (1 - smooth((age - 0.5) / 0.35));
      if (due(age)) {
        strands.forEach((strand, index) => {
          const angle = age * 7 + (index / strands.length) * TAU;
          from.x = chest.x + Math.cos(angle) * 0.42;
          from.y = 0.04;
          from.z = chest.z + Math.sin(angle) * 0.42;
          to.x = chest.x + Math.cos(angle + 1.1) * 0.22;
          to.y = chest.y + 0.35 + stage.spread(0.15);
          to.z = chest.z + Math.sin(angle + 1.1) * 0.22;
          shapeStrand(strand, from, to, 0.16, 0.35, stage.random);
        });
        shower(stage, SPRITE.volt, chest, 2, 2.4, 0.013, 0.8);
      }
      for (const strand of strands) {
        drawStrand(stage, strand, 0.13, envelope, 0.6);
      }
      stage.sprite(SPRITE.voltGlow, chest.x, chest.y, chest.z, 0.7, 0.4 * envelope);
      stage.light(chest.x, chest.y + 0.3, chest.z, LIGHT_COLORS.lightning, 6.2 * envelope);
    },
  };
}

function holySmite(stage, cast) {
  const to = targetPoint(cast, point());
  const seed = stage.random() * 9;
  let struck = false;
  return {
    seconds: 1.05,
    step(age) {
      const descend = smooth(age / 0.13);
      const fade = 1 - smooth((age - 0.35) / 0.65);
      if (!struck && age > 0.1) {
        struck = true;
        targetPoint(cast, to);
        stage.emit(SPRITE.holyFlash, to.x, to.y, to.z, 0, 0, 0, 1.35);
        shower(stage, SPRITE.mote, to, 20, 2.4, 0.075, 0.9);
        stage.wave(DECAL.shock, to.x, 0.07, to.z, 0, 1, 0, 0.15, 1.35, 0.55, PALETTE.holy, 1);
      }
      const bottom = 4.2 * (1 - descend);
      const width = (0.16 + 0.24 * smooth(age / 0.25)) * (0.55 + 0.45 * fade);
      stage.shaft(to.x, bottom, to.z, width * 1.9, 4.2, 0.4 * fade, seed);
      stage.shaft(to.x, bottom, to.z, width, 4.2, 0.95 * fade, seed + 3);
      if (struck) {
        stage.decal(DECAL.sigil, to.x, 0.06, to.z, 0, 1, 0, 0.62 + 0.12 * smooth(age / 0.4), PALETTE.holy, 0.9 * fade, seed);
      }
      stage.light(to.x, 1.4, to.z, LIGHT_COLORS.holy, 9.9 * descend * fade);
    },
  };
}

function holyTouch(stage, cast) {
  const from = casterHand(cast, point());
  const to = targetPoint(cast, point());
  const feet = point();
  const seed = stage.random() * 9;
  let streamed = 0;
  return {
    seconds: 1.15,
    step(age) {
      casterHand(cast, from);
      targetPoint(cast, to);
      if (cast.target !== null) {
        feetAt(cast.target, feet);
      } else {
        copyPoint(feet, cast.center);
      }
      while (streamed < Math.min(age, 0.6)) {
        const life = 0.42;
        stage.emit(SPRITE.mote, from.x + stage.spread(0.06), from.y + stage.spread(0.06), from.z + stage.spread(0.06), (to.x - from.x) / life, (to.y - from.y) / life, (to.z - from.z) / life, 0.06, 0.45);
        const angle = streamed * 14 + seed;
        stage.emit(SPRITE.mote, feet.x + Math.cos(angle) * 0.36, 0.1 + streamed * 0.5, feet.z + Math.sin(angle) * 0.36, -Math.sin(angle) * 0.5, 0.9, Math.cos(angle) * 0.5, 0.055, 0.9);
        streamed += 0.018;
      }
      const envelope = smooth(age / 0.2) * (1 - smooth((age - 0.6) / 0.5));
      stage.shaft(feet.x, 0.02, feet.z, 0.42, 1.9, 0.6 * envelope, seed);
      stage.decal(DECAL.sigil, feet.x, 0.06, feet.z, 0, 1, 0, 0.5, PALETTE.holy, 0.85 * envelope, seed);
      stage.decal(DECAL.hoop, to.x, to.y + 0.52, to.z, 0, 1, 0, 0.24, PALETTE.holy, envelope, seed);
      stage.sprite(SPRITE.holyGlow, from.x, from.y, from.z, 0.34, 0.9 * envelope);
      stage.sprite(SPRITE.holyGlow, to.x, to.y, to.z, 0.6, 0.4 * envelope);
      stage.light(to.x, to.y + 0.5, to.z, LIGHT_COLORS.holy, 5.6 * envelope);
    },
  };
}

function holyBlessing(stage, cast, radius) {
  const center = copyPoint(point(), cast.center);
  const seed = stage.random() * 9;
  const pillars = Math.round(3 + radius * 2);
  let rained = 0;
  stage.wave(DECAL.shock, center.x, 0.07, center.z, 0, 1, 0, 0.2, radius * 1.5, 0.7, PALETTE.holy, 0.7);
  return {
    seconds: 1.25,
    step(age) {
      const envelope = smooth(age / 0.16) * (1 - smooth((age - 0.65) / 0.55));
      const grown = smooth(age / 0.35);
      while (rained < Math.min(age, 0.75)) {
        const angle = stage.random() * TAU;
        const reach = Math.sqrt(stage.random()) * radius * grown;
        stage.emit(SPRITE.mote, center.x + Math.cos(angle) * reach, 0.08, center.z + Math.sin(angle) * reach, 0, 0.9 + stage.random() * 0.8, 0, 0.065, 0.9);
        rained += 0.02 / radius;
      }
      stage.decal(DECAL.sigil, center.x, 0.06, center.z, 0, 1, 0, radius * (0.55 + 0.45 * grown), PALETTE.holy, 0.65 * envelope, seed);
      stage.shaft(center.x, 0.02, center.z, 0.5, 2.6, 0.75 * envelope, seed);
      for (let index = 0; index < pillars; index += 1) {
        const angle = (index / pillars) * TAU + seed + age * 0.5;
        const reach = radius * 0.8 * grown;
        stage.shaft(center.x + Math.cos(angle) * reach, 0.02, center.z + Math.sin(angle) * reach, 0.16, 1.5, 0.6 * envelope, seed + index);
      }
      stage.light(center.x, 1.3, center.z, LIGHT_COLORS.holy, 8.1 * envelope);
    },
  };
}

function implode(stage, kind, at, count, radius, size) {
  for (let index = 0; index < count; index += 1) {
    const angle = stage.random() * TAU;
    const pitch = stage.random() * 2.2 - 0.7;
    const reach = radius * (0.7 + stage.random() * 0.3);
    const dx = Math.cos(angle) * Math.cos(pitch) * reach;
    const dy = Math.sin(pitch) * reach;
    const dz = Math.sin(angle) * Math.cos(pitch) * reach;
    stage.emit(kind, at.x + dx, Math.max(0.05, at.y + dy), at.z + dz, -dx * 3.1, -dy * 3.1, -dz * 3.1, size);
  }
}

function tendril(from, to, t, lane, seed, out) {
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  const length = Math.hypot(dx, dz) + 0.001;
  const sway = Math.sin(t * 9 + seed + lane * 2.1) * 0.3 * Math.sin(t * Math.PI);
  lerpPoint(out, from, to, t, 0.12 + lane * 0.1);
  out.x += (-dz / length) * sway;
  out.y = Math.max(0.05, out.y + Math.cos(t * 8 + seed + lane * 2.7) * 0.2 * Math.sin(t * Math.PI));
  out.z += (dx / length) * sway;
  return out;
}

function darkBolt(stage, cast) {
  const from = casterHand(cast, point());
  const to = targetPoint(cast, point());
  const head = point();
  const flight = Math.max(0.24, flightSeconds(from, to, 9, 0.5));
  const seed = stage.random() * 9;
  let drawn = 0;
  let collapsed = false;
  let opened = false;
  return {
    seconds: flight + 0.95,
    step(age) {
      targetPoint(cast, to);
      const reach = clamp01(age / flight);
      while (drawn < reach) {
        for (let lane = 0; lane < 3; lane += 1) {
          tendril(from, to, drawn, lane, seed, head);
          stage.emit(SPRITE.ink, head.x, head.y, head.z, stage.spread(0.12), 0, stage.spread(0.12), 0.13, 0.8);
          if (stage.random() < 0.3) {
            stage.emit(SPRITE.hex, head.x, head.y, head.z, stage.spread(1), stage.spread(0.8), stage.spread(1), 0.012);
          }
        }
        drawn += 0.03;
      }
      if (reach < 1) {
        for (let lane = 0; lane < 3; lane += 1) {
          tendril(from, to, reach, lane, seed, head);
          stage.sprite(SPRITE.gloom, head.x, head.y, head.z, 0.26, 1);
        }
        stage.light(head.x, head.y, head.z, LIGHT_COLORS.dark, 4.3);
        return;
      }
      const own = age - flight;
      if (!collapsed) {
        collapsed = true;
        implode(stage, SPRITE.hex, to, 26, 0.95, 0.016);
        implode(stage, SPRITE.ink, to, 10, 0.7, 0.16);
      }
      if (!opened && own > 0.24) {
        opened = true;
        shower(stage, SPRITE.ink, to, 14, 1.8, 0.22, 0.3, 1.2);
        shower(stage, SPRITE.hex, to, 12, 2.6, 0.015, 0.3);
        stage.wave(DECAL.shock, to.x, 0.07, to.z, 0, 1, 0, 0.1, 0.95, 0.4, PALETTE.dark, 1);
      }
      const envelope = smooth(own / 0.2) * (1 - smooth((own - 0.5) / 0.45));
      stage.decal(DECAL.pool, to.x, 0.05, to.z, 0, 1, 0, 0.75, PALETTE.dark, envelope, seed);
      stage.sprite(SPRITE.gloom, to.x, to.y, to.z, 0.85 - own * 0.4, 0.8 * envelope);
      stage.light(to.x, to.y + 0.3, to.z, LIGHT_COLORS.dark, 7.4 * envelope);
    },
  };
}

function darkDrain(stage, cast) {
  const hand = casterHand(cast, point());
  const victim = targetPoint(cast, point());
  const at = point();
  const last = point();
  const seed = stage.random() * 9;
  let flow = 0;
  return {
    seconds: 1.1,
    step(age) {
      casterHand(cast, hand);
      targetPoint(cast, victim);
      const envelope = smooth(age / 0.15) * (1 - smooth((age - 0.7) / 0.4));
      for (let lane = 0; lane < 3; lane += 1) {
        const drift = seed + age * (3 + lane);
        tendril(victim, hand, 0, lane, drift, at);
        for (let index = 1; index <= DRAIN_SEGMENTS; index += 1) {
          copyPoint(last, at);
          tendril(victim, hand, index / DRAIN_SEGMENTS, lane, drift, at);
          const pulse = 0.55 + 0.45 * Math.sin(index * 0.8 - age * 22 + lane * 2);
          stage.segment(last.x, last.y, last.z, at.x, at.y, at.z, 0.07 + 0.09 * pulse, envelope * (0.35 + 0.65 * pulse), PALETTE.blood);
        }
      }
      while (flow < Math.min(age, 0.85)) {
        tendril(victim, hand, stage.random(), Math.floor(stage.random() * 3), seed + age * 3, at);
        stage.emit(SPRITE.blood, at.x, at.y, at.z, (hand.x - victim.x) * 0.9, (hand.y - victim.y) * 0.9, (hand.z - victim.z) * 0.9, 0.05, 0.8);
        stage.emit(SPRITE.ink, victim.x + stage.spread(0.25), victim.y + stage.spread(0.35), victim.z + stage.spread(0.25), 0, 0.2, 0, 0.13, 0.8);
        flow += 0.022;
      }
      stage.decal(DECAL.pool, victim.x, 0.05, victim.z, 0, 1, 0, 0.65, PALETTE.dark, envelope, seed);
      stage.sprite(SPRITE.bloodGlow, hand.x, hand.y, hand.z, 0.2 + age * 0.16, envelope);
      stage.sprite(SPRITE.bloodGlow, victim.x, victim.y, victim.z, 0.5, 0.45 * envelope);
      stage.light(hand.x, hand.y + 0.2, hand.z, 0xff2f46, 3.4 * envelope);
    },
  };
}

function darkRise(stage, cast, radius) {
  const center = copyPoint(point(), cast.center);
  const seed = stage.random() * 9;
  const tongues = Math.round(8 + radius * 6);
  let smoked = 0;
  return {
    seconds: 1.2,
    step(age) {
      const envelope = smooth(age / 0.22) * (1 - smooth((age - 0.65) / 0.5));
      const grown = smooth(age / 0.4);
      stage.decal(DECAL.pool, center.x, 0.05, center.z, 0, 1, 0, radius * (0.5 + 0.6 * grown), PALETTE.dark, envelope, seed);
      for (let index = 0; index < tongues; index += 1) {
        const angle = index * 2.4 + seed + age * 0.8;
        const reach = radius * Math.sqrt((index + 0.5) / tongues) * grown;
        stage.flame(center.x + Math.cos(angle) * reach, 0.02, center.z + Math.sin(angle) * reach, 0.2, 0.75 * envelope, envelope, seed + index * 1.9, PALETTE.dark, -Math.cos(angle) * 0.25, -Math.sin(angle) * 0.25);
      }
      while (smoked < Math.min(age, 0.7)) {
        const angle = stage.random() * TAU;
        const reach = radius * (0.4 + stage.random() * 0.6);
        stage.emit(SPRITE.ink, center.x + Math.cos(angle) * reach, 0.1, center.z + Math.sin(angle) * reach, -Math.sin(angle) * 1.1, 0.5, Math.cos(angle) * 1.1, 0.16);
        stage.emit(SPRITE.hex, center.x + Math.cos(angle) * reach, 0.1, center.z + Math.sin(angle) * reach, -Math.cos(angle) * 0.6, 1.5, -Math.sin(angle) * 0.6, 0.012);
        smoked += 0.03 / radius;
      }
      stage.light(center.x, 0.8, center.z, LIGHT_COLORS.dark, 6.8 * envelope);
    },
  };
}

function mindLance(stage, cast) {
  const from = point();
  const to = point();
  const at = point();
  const seed = stage.random() * 9;
  const flight = 0.34;
  const rings = 5;
  let landed = false;

  function locate() {
    if (cast.actor !== null) {
      headAt(cast.actor, from);
    } else {
      copyPoint(from, cast.origin);
      from.y = 1;
    }
    if (cast.target !== null && !cast.missed) {
      headAt(cast.target, to);
    } else {
      targetPoint(cast, to);
    }
  }

  return {
    seconds: 1.2,
    step(age) {
      locate();
      const dx = to.x - from.x;
      const dy = to.y - from.y;
      const dz = to.z - from.z;
      for (let index = 0; index < rings; index += 1) {
        const t = (age - index * 0.075) / flight;
        if (t > 0 && t < 1) {
          lerpPoint(at, from, to, t);
          const fade = Math.sin(t * Math.PI);
          stage.decal(DECAL.hoop, at.x, at.y, at.z, dx, dy, dz + 0.001, 0.12 + 0.24 * fade, PALETTE.mind, 0.35 + 0.65 * fade, seed + index);
          stage.sprite(SPRITE.mindGlow, at.x, at.y, at.z, 0.2, 0.6 * fade);
        }
      }
      const opening = 1 - smooth(age / 0.4);
      stage.decal(DECAL.ripple, from.x, from.y, from.z, 0, 0, 0, 0.5, PALETTE.mind, opening, seed, clamp01(age / 0.45));
      if (age < flight) {
        stage.light(from.x + dx * (age / flight), from.y + 0.2, from.z + dz * (age / flight), LIGHT_COLORS.mind, 3.1);
        return;
      }
      if (!landed) {
        landed = true;
        stage.wave(DECAL.shock, to.x, 0.06, to.z, 0, 1, 0, 0.2, 0.9, 0.5, PALETTE.mind, 0.8);
        implode(stage, SPRITE.thought, to, 16, 0.75, 0.03);
      }
      const own = clamp01((age - flight) / 0.85);
      stage.decal(DECAL.ripple, to.x, to.y, to.z, 0, 0, 0, 0.72, PALETTE.mind, 1, seed, own);
      stage.sprite(SPRITE.mindGlow, to.x, to.y, to.z, 0.42, 0.7 * (1 - own));
      stage.light(to.x, to.y + 0.3, to.z, LIGHT_COLORS.mind, 5.6 * (1 - own));
    },
  };
}

function mindSelf(stage, cast) {
  const bearer = cast.target ?? cast.actor;
  const head = point();
  const feet = point();
  const seed = stage.random() * 9;
  return {
    seconds: 1.15,
    step(age) {
      if (bearer !== null) {
        headAt(bearer, head);
        feetAt(bearer, feet);
      } else {
        copyPoint(feet, cast.center);
        copyPoint(head, cast.center);
        head.y = 1;
      }
      const t = clamp01(age / 1.15);
      const envelope = smooth(age / 0.15) * (1 - smooth((age - 0.7) / 0.45));
      for (let index = 0; index < 3; index += 1) {
        const phase = clamp01(age / 0.75 - index * 0.18);
        if (phase > 0 && phase < 1) {
          const height = 0.06 + phase * (head.y + 0.12);
          stage.decal(DECAL.hoop, feet.x, height, feet.z, 0, 1, 0, 0.48 - phase * 0.18, PALETTE.mind, Math.sin(phase * Math.PI), seed + index);
        }
      }
      stage.decal(DECAL.ripple, head.x, head.y, head.z, 0, 0, 0, 0.6, PALETTE.mind, 0.9, seed, t);
      stage.decal(DECAL.ripple, feet.x, 0.06, feet.z, 0, 1, 0, 0.95, PALETTE.mind, 0.6, seed, t);
      for (let index = 0; index < 6; index += 1) {
        const angle = age * 4.5 + (index / 6) * TAU;
        stage.sprite(SPRITE.mindGlow, head.x + Math.cos(angle) * 0.3, head.y + Math.sin(angle * 2) * 0.05, head.z + Math.sin(angle) * 0.3, 0.07, envelope * 1.4);
      }
      stage.sprite(SPRITE.mindGlow, head.x, head.y, head.z, 0.38, 0.6 * envelope);
      stage.light(head.x, head.y + 0.3, head.z, LIGHT_COLORS.mind, 4.3 * envelope);
    },
  };
}

function mindWave(stage, cast, radius) {
  const center = copyPoint(point(), cast.center);
  const seed = stage.random() * 9;
  stage.wave(DECAL.shock, center.x, 0.07, center.z, 0, 1, 0, 0.3, radius * 1.25, 0.8, PALETTE.mind, 1);
  return {
    seconds: 1.2,
    step(age) {
      const t = clamp01(age / 1.2);
      stage.decal(DECAL.ripple, center.x, 0.06, center.z, 0, 1, 0, radius * 1.3, PALETTE.mind, 1, seed, t);
      for (let index = 0; index < 4; index += 1) {
        const phase = clamp01(age / 0.7 - index * 0.16);
        if (phase > 0 && phase < 1) {
          stage.decal(DECAL.hoop, center.x, 0.25 + index * 0.25, center.z, 0, 1, 0, 0.25 + phase * radius * 0.75, PALETTE.mind, (1 - phase) * 0.9, seed + index);
        }
      }
      stage.sprite(SPRITE.mindGlow, center.x, 0.8, center.z, 0.9, 0.6 * (1 - t));
      stage.light(center.x, 1.1, center.z, LIGHT_COLORS.mind, 7.4 * (1 - t));
    },
  };
}

const AREA_RADIUS = 1.9;

const SPELLS = {
  fire: { self: fireSelf, touch: fireSelf, bolt: fireBolt, chain: fireBolt, burst: fireBurst, line: fireLine, zone: fireZone },
  lightning: { self: lightningSelf, touch: lightningBolt, bolt: lightningBolt, chain: lightningBolt, burst: lightningNova, line: lightningBolt, zone: lightningNova },
  holy: {
    self: (stage, cast) => holyBlessing(stage, cast, 0.75),
    touch: holyTouch,
    bolt: holySmite,
    chain: holySmite,
    burst: (stage, cast) => holyBlessing(stage, cast, AREA_RADIUS),
    line: holySmite,
    zone: (stage, cast) => holyBlessing(stage, cast, AREA_RADIUS),
  },
  dark: {
    self: (stage, cast) => darkRise(stage, cast, 0.7),
    touch: darkDrain,
    bolt: darkBolt,
    chain: darkBolt,
    burst: (stage, cast) => darkRise(stage, cast, AREA_RADIUS),
    line: darkBolt,
    zone: (stage, cast) => darkRise(stage, cast, AREA_RADIUS),
  },
  mind: {
    self: mindSelf,
    touch: mindLance,
    bolt: mindLance,
    chain: mindLance,
    burst: (stage, cast) => mindWave(stage, cast, AREA_RADIUS),
    line: mindLance,
    zone: (stage, cast) => mindWave(stage, cast, AREA_RADIUS),
  },
};

export function createSpell(stage, element, shape, cast) {
  return SPELLS[element][shape](stage, cast);
}

const IMPACTS = {
  fire(stage, at) {
    fireBlast(stage, at, 0.7);
  },
  lightning(stage, at) {
    stage.emit(SPRITE.voltFlash, at.x, at.y, at.z, 0, 0, 0, 0.9);
    shower(stage, SPRITE.volt, at, 16, 3.6, 0.016, 1);
  },
  holy(stage, at) {
    stage.emit(SPRITE.holyFlash, at.x, at.y, at.z, 0, 0, 0, 0.9);
    shower(stage, SPRITE.mote, at, 12, 1.8, 0.06, 0.6);
  },
  dark(stage, at) {
    implode(stage, SPRITE.hex, at, 14, 0.7, 0.014);
    shower(stage, SPRITE.ink, at, 8, 1.2, 0.17, 0.3);
  },
  mind(stage, at) {
    implode(stage, SPRITE.thought, at, 12, 0.6, 0.028);
    stage.wave(DECAL.ripple, at.x, at.y + 0.2, at.z, 0, 0, 0, 0.3, 0.6, 0.6, PALETTE.mind, 1);
  },
};

export function createImpact(stage, element, cast) {
  const at = targetPoint(cast, point());
  const strands = element === "lightning" ? [createStrand(), createStrand(), createStrand()] : [];
  const due = restrikeClock();
  IMPACTS[element](stage, at);
  return {
    seconds: 0.5,
    step(age) {
      const fade = 1 - age / 0.5;
      if (strands.length > 0 && due(age)) {
        targetPoint(cast, at);
        for (const strand of strands) {
          crackle(stage, at, strand, 0.32);
        }
      }
      for (const strand of strands) {
        drawStrand(stage, strand, 0.11, fade, 0.6);
      }
      stage.light(at.x, at.y + 0.4, at.z, LIGHT_COLORS[element], 5.6 * fade * fade);
    },
  };
}
