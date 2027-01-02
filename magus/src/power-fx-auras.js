import { isCast } from "./anim-model.js";
import { PALETTE } from "./power-fx-batch.js";
import { DECAL, SPRITE } from "./power-fx-stage.js";
import { chestAt, feetAt, handAt, headAt, point, weaponTip } from "./power-fx-anchors.js";
import { createStrand, drawStrand, shapeStrand } from "./power-fx-lightning.js";
import { LIGHT_COLORS, crackle, restrikeClock, smooth } from "./power-fx-spells.js";

const TAU = Math.PI * 2;
const HAZARD_FADE_SECONDS = 0.7;
const CHARGE_FADE_SECONDS = 0.18;
const AURA_FADE_SECONDS = 0.4;
const WALL_CELLS = 5;
const SHEET_BUDGET = 230;

const SCHOOL_ELEMENTS = {
  tuz: "fire",
  villam: "lightning",
  szakralis: "holy",
  domvik: "holy",
  ranagol: "dark",
  darton: "dark",
  boszorkanymester: "dark",
};

export const ACTIVE_POWER_AURAS = {
  tuzkard: "fireBlade",
  tuzaura: "fireBody",
  szalamandra_bore: "emberSkin",
  villampenge: "lightningBlade",
  villamvert: "lightningBody",
  isteni_fegyver: "holyBlade",
};

export function elementOfPower(fighter, powerId) {
  const known = fighter?.character_sheet?.powers?.known ?? [];
  const school = known.find((power) => power?.id === powerId)?.school;
  return Object.hasOwn(SCHOOL_ELEMENTS, school) ? SCHOOL_ELEMENTS[school] : "mind";
}

function tick(memory, key, rate, delta) {
  const due = (memory[key] ?? 0) + rate * delta;
  const whole = Math.floor(due);
  memory[key] = due - whole;
  return whole;
}

function chargeFire(stage, hand, memory, strength, clock, delta) {
  const beat = 1 + Math.sin(clock * 11) * 0.12;
  for (let index = 0; index < 4; index += 1) {
    const angle = (index / 4) * TAU + clock * 2;
    stage.flame(
      hand.x + Math.cos(angle) * 0.045,
      hand.y - 0.05,
      hand.z + Math.sin(angle) * 0.045,
      0.12 * strength,
      0.34 * strength * beat,
      strength,
      index * 2.3,
    );
  }
  stage.sprite(SPRITE.glow, hand.x, hand.y + 0.03, hand.z, 0.4 * strength * beat, 0.6);
  stage.sprite(SPRITE.glow, hand.x, hand.y + 0.03, hand.z, 0.15 * strength * beat, 1);
  for (let index = tick(memory, "sparks", 26 * strength, delta); index > 0; index -= 1) {
    const angle = stage.random() * TAU;
    const reach = 0.3 + stage.random() * 0.25;
    const dy = stage.spread(0.25);
    stage.emit(SPRITE.ember, hand.x + Math.cos(angle) * reach, hand.y + dy, hand.z + Math.sin(angle) * reach, -Math.cos(angle) * reach * 2.6, -dy * 2.4, -Math.sin(angle) * reach * 2.6, 0.022, 0.5);
  }
  stage.light(hand.x, hand.y + 0.2, hand.z, LIGHT_COLORS.fire, 3.6 * strength * beat);
}

function chargeLightning(stage, hand, memory, strength, clock) {
  memory.strands ??= [createStrand(), createStrand(), createStrand()];
  memory.due ??= restrikeClock();
  if (memory.due(clock)) {
    for (const strand of memory.strands) {
      crackle(stage, hand, strand, 0.15 * strength);
    }
  }
  for (const strand of memory.strands) {
    drawStrand(stage, strand, 0.08, strength, 0.8);
  }
  stage.sprite(SPRITE.voltGlow, hand.x, hand.y, hand.z, 0.34 * strength, 0.9);
  stage.light(hand.x, hand.y + 0.2, hand.z, LIGHT_COLORS.lightning, 4.5 * strength * (0.6 + stage.random() * 0.6));
}

function chargeHoly(stage, hand, memory, strength, clock, delta) {
  stage.decal(DECAL.sigil, hand.x, hand.y + 0.02, hand.z, 0, 1, 0, 0.26 * strength, PALETTE.holy, strength, clock);
  stage.sprite(SPRITE.holyGlow, hand.x, hand.y, hand.z, 0.34 * strength, 0.9);
  stage.sprite(SPRITE.holyGlow, hand.x, hand.y, hand.z, 0.12 * strength, 1);
  for (let index = tick(memory, "motes", 12 * strength, delta); index > 0; index -= 1) {
    const angle = stage.random() * TAU;
    stage.emit(SPRITE.mote, hand.x + Math.cos(angle) * 0.2, hand.y - 0.1, hand.z + Math.sin(angle) * 0.2, 0, 0.3, 0, 0.05, 0.6);
  }
  stage.light(hand.x, hand.y + 0.2, hand.z, LIGHT_COLORS.holy, 4 * strength);
}

function chargeDark(stage, hand, memory, strength, clock, delta) {
  stage.sprite(SPRITE.gloom, hand.x, hand.y, hand.z, 0.42 * strength, 1);
  stage.decal(DECAL.pool, hand.x, hand.y, hand.z, 0, 0, 0, 0.24 * strength, PALETTE.dark, strength, 0);
  for (let index = tick(memory, "ink", 26 * strength, delta); index > 0; index -= 1) {
    const angle = clock * 6 + stage.random() * 2;
    stage.emit(SPRITE.ink, hand.x + Math.cos(angle) * 0.16, hand.y + stage.spread(0.08), hand.z + Math.sin(angle) * 0.16, -Math.sin(angle) * 0.7, 0, Math.cos(angle) * 0.7, 0.075, 0.6);
    stage.emit(SPRITE.hex, hand.x + Math.cos(angle) * 0.4, hand.y + stage.spread(0.2), hand.z + Math.sin(angle) * 0.4, -Math.cos(angle) * 1.2, 0, -Math.sin(angle) * 1.2, 0.01, 0.8);
  }
  stage.light(hand.x, hand.y + 0.2, hand.z, LIGHT_COLORS.dark, 4.5 * strength);
}

function chargeMind(stage, hand, memory, strength, clock) {
  const phase = (clock * 0.8) % 1;
  stage.decal(DECAL.ripple, memory.head.x, memory.head.y, memory.head.z, 0, 0, 0, 0.42 * strength, PALETTE.mind, 0.75 * strength, 0, phase);
  stage.decal(DECAL.hoop, memory.head.x, memory.head.y + 0.05, memory.head.z, Math.sin(clock * 2) * 0.35, 1, Math.cos(clock * 2) * 0.35, 0.27, PALETTE.mind, strength, 1);
  stage.sprite(SPRITE.mindGlow, hand.x, hand.y, hand.z, 0.2 * strength, 0.8);
  stage.light(memory.head.x, memory.head.y + 0.3, memory.head.z, LIGHT_COLORS.mind, 3.5 * strength);
}

const CHARGES = {
  fire: chargeFire,
  lightning: chargeLightning,
  holy: chargeHoly,
  dark: chargeDark,
  mind: chargeMind,
};

function snuff(stage, element, hand) {
  for (let index = 0; index < 9; index += 1) {
    stage.emit(SPRITE.smoke, hand.x + stage.spread(0.06), hand.y, hand.z + stage.spread(0.06), stage.spread(0.35), 0.35 + stage.random() * 0.4, stage.spread(0.35), 0.13);
  }
  const falling = element === "lightning" ? SPRITE.volt : SPRITE.spark;
  if (element === "fire" || element === "lightning") {
    for (let index = 0; index < 12; index += 1) {
      stage.emit(falling, hand.x, hand.y, hand.z, stage.spread(1.1), 0.4 + stage.random() * 0.6, stage.spread(1.1), 0.014, 1.1);
    }
  }
}

const bladeFrom = point();
const bladeTo = point();
const body = point();

const AURAS = {
  fireBlade(stage, view, memory, strength, clock, delta) {
    handAt(view, "r", bladeFrom);
    weaponTip(view, bladeTo);
    const dx = bladeTo.x - bladeFrom.x;
    const dy = bladeTo.y - bladeFrom.y;
    const dz = bladeTo.z - bladeFrom.z;
    for (let index = 0; index < 9; index += 1) {
      const t = 0.2 + index * 0.1;
      const x = bladeFrom.x + dx * t;
      const y = bladeFrom.y + dy * t;
      const z = bladeFrom.z + dz * t;
      stage.flame(x, y - 0.05, z, 0.1, (0.2 + 0.1 * Math.sin(index * 2.2 + clock * 7)) * strength, strength, index * 1.7);
      stage.sprite(SPRITE.glow, x, y, z, 0.13, 0.4 * strength);
    }
    for (let index = tick(memory, "embers", 14 * strength, delta); index > 0; index -= 1) {
      const t = 0.2 + stage.random() * 0.8;
      stage.emit(SPRITE.ember, bladeFrom.x + dx * t, bladeFrom.y + dy * t, bladeFrom.z + dz * t, stage.spread(0.2), 0.4, stage.spread(0.2), 0.02, 0.7);
    }
    const flicker = 1 + Math.sin(clock * 13) * 0.12 + Math.sin(clock * 29) * 0.07;
    stage.light(bladeFrom.x + dx * 0.6, bladeFrom.y + dy * 0.6 + 0.15, bladeFrom.z + dz * 0.6, LIGHT_COLORS.fire, 3 * strength * flicker);
  },
  fireBody(stage, view, memory, strength, clock, delta) {
    feetAt(view, body);
    for (let index = 0; index < 10; index += 1) {
      const angle = (index / 10) * TAU + clock * 0.9;
      const height = 0.42 + 0.16 * Math.sin(index * 2.6 + clock * 3);
      stage.flame(body.x + Math.cos(angle) * 0.37, 0.02, body.z + Math.sin(angle) * 0.37, 0.15, height * strength, 0.95 * strength, index * 1.9);
    }
    stage.decal(DECAL.light, body.x, 0.05, body.z, 0, 1, 0, 0.75, PALETTE.fire, 0.55 * strength, 0);
    for (let index = tick(memory, "embers", 16 * strength, delta); index > 0; index -= 1) {
      const angle = stage.random() * TAU;
      stage.emit(SPRITE.ember, body.x + Math.cos(angle) * 0.33, 0.2 + stage.random() * 0.6, body.z + Math.sin(angle) * 0.33, -Math.sin(angle) * 0.6, 0.6, Math.cos(angle) * 0.6, 0.024, 0.9);
    }
    stage.light(body.x, 0.7, body.z, LIGHT_COLORS.fire, 3.6 * strength * (1 + Math.sin(clock * 12) * 0.12));
  },
  emberSkin(stage, view, memory, strength, clock, delta) {
    chestAt(view, body);
    stage.sprite(SPRITE.glow, body.x, body.y, body.z, 0.5, 0.2 * strength * (1 + Math.sin(clock * 4) * 0.3));
    for (let index = tick(memory, "embers", 13 * strength, delta); index > 0; index -= 1) {
      stage.emit(SPRITE.ember, body.x + stage.spread(0.2), 0.1 + stage.random() * 0.9, body.z + stage.spread(0.2), 0, 0.3, 0, 0.022, 0.8);
    }
  },
  lightningBlade(stage, view, memory, strength, clock) {
    memory.strands ??= [createStrand(), createStrand()];
    memory.due ??= restrikeClock();
    handAt(view, "r", bladeFrom);
    weaponTip(view, bladeTo);
    if (memory.due(clock)) {
      for (const strand of memory.strands) {
        shapeStrand(strand, bladeFrom, bladeTo, 0.07, 0.22, stage.random);
      }
    }
    for (const strand of memory.strands) {
      drawStrand(stage, strand, 0.095, strength, 0.6);
    }
    stage.sprite(SPRITE.voltGlow, bladeTo.x, bladeTo.y, bladeTo.z, 0.25, 0.8 * strength);
    stage.light(bladeTo.x, bladeTo.y, bladeTo.z, LIGHT_COLORS.lightning, 3.4 * strength * (0.7 + stage.random() * 0.5));
  },
  lightningBody(stage, view, memory, strength, clock) {
    memory.strands ??= [createStrand(), createStrand(), createStrand()];
    memory.due ??= restrikeClock();
    chestAt(view, body);
    body.y -= 0.12;
    if (memory.due(clock)) {
      memory.live = Math.floor(stage.random() * 4);
      if (memory.live < memory.strands.length) {
        crackle(stage, body, memory.strands[memory.live], 0.34);
      }
    }
    if (memory.live < memory.strands.length) {
      drawStrand(stage, memory.strands[memory.live], 0.1, strength, 0.5);
      stage.light(body.x, body.y + 0.3, body.z, LIGHT_COLORS.lightning, 3.4 * strength);
    }
    stage.sprite(SPRITE.voltGlow, body.x, body.y, body.z, 0.6, 0.16 * strength);
  },
  holyBlade(stage, view, memory, strength, clock, delta) {
    handAt(view, "r", bladeFrom);
    weaponTip(view, bladeTo);
    const dx = bladeTo.x - bladeFrom.x;
    const dy = bladeTo.y - bladeFrom.y;
    const dz = bladeTo.z - bladeFrom.z;
    for (let index = 0; index < 7; index += 1) {
      const t = 0.22 + index * 0.13;
      stage.sprite(SPRITE.holyGlow, bladeFrom.x + dx * t, bladeFrom.y + dy * t, bladeFrom.z + dz * t, 0.13, 0.65 * strength);
    }
    const glint = Math.max(0, Math.sin(clock * 2.4)) ** 6;
    stage.sprite(SPRITE.holyFlash, bladeTo.x, bladeTo.y, bladeTo.z, 0.14 + 0.2 * glint, strength);
    for (let index = tick(memory, "motes", 6 * strength, delta); index > 0; index -= 1) {
      const t = 0.2 + stage.random() * 0.8;
      stage.emit(SPRITE.mote, bladeFrom.x + dx * t, bladeFrom.y + dy * t, bladeFrom.z + dz * t, 0, 0.15, 0, 0.045, 0.7);
    }
    stage.light(bladeTo.x, bladeTo.y, bladeTo.z, LIGHT_COLORS.holy, 3 * strength);
  },
};

const HAZARD_ELEMENTS = {
  fire(stage, zone, memory, strength, clock, delta) {
    const { cells } = zone;
    const tall = cells.length <= WALL_CELLS;
    const tongues = Math.max(2, Math.min(tall ? 7 : 5, Math.floor(SHEET_BUDGET / cells.length)));
    const height = tall ? 1.15 : 0.55;
    for (const cell of cells) {
      const born = smooth((zone.age - cell.delay) / 0.3) * strength;
      if (born <= 0) {
        continue;
      }
      const flare = 1 + 0.6 * (1 - smooth((zone.age - cell.delay - 0.15) / 0.45));
      stage.decal(DECAL.embers, cell.x, 0.035, cell.z, 0, 1, 0, 0.68, PALETTE.fire, born, 0);
      for (let index = 0; index < tongues; index += 1) {
        const seed = cell.seed + index * 3.7;
        const x = cell.x + Math.sin(seed * 12.9) * 0.4;
        const z = cell.z + Math.sin(seed * 78.2) * 0.4;
        const breath = 0.72 + 0.28 * Math.sin(clock * 2.3 + seed * 5);
        stage.flame(x, 0.02, z, tall ? 0.27 : 0.21, height * breath * born * flare, born, seed);
      }
    }
    for (let index = tick(memory, "embers", Math.min(34, cells.length * 1.6) * strength, delta); index > 0; index -= 1) {
      const cell = cells[Math.floor(stage.random() * cells.length)];
      if (zone.age > cell.delay) {
        stage.emit(SPRITE.ember, cell.x + stage.spread(0.45), 0.2, cell.z + stage.spread(0.45), stage.spread(0.3), 0.7, stage.spread(0.3), 0.026, 1.3);
      }
    }
    for (let index = tick(memory, "smoke", Math.min(7, cells.length * 0.6) * strength, delta); index > 0; index -= 1) {
      const cell = cells[Math.floor(stage.random() * cells.length)];
      stage.emit(SPRITE.smoke, cell.x + stage.spread(0.4), height * 0.8, cell.z + stage.spread(0.4), 0, 0.4, 0, 0.2);
    }
    const flicker = 1 + Math.sin(clock * 9.7) * 0.09 + Math.sin(clock * 23) * 0.06;
    const reach = Math.min(1, 0.55 + cells.length * 0.025);
    stage.light(zone.x - zone.spreadX, 0.9, zone.z - zone.spreadZ, LIGHT_COLORS.fire, 7.5 * strength * flicker * reach);
    stage.light(zone.x + zone.spreadX, 0.9, zone.z + zone.spreadZ, LIGHT_COLORS.fire, 7 * strength * flicker * reach);
  },
  lightning(stage, zone, memory, strength, clock) {
    memory.strands ??= Array.from({ length: 5 }, () => createStrand());
    memory.due ??= restrikeClock();
    if (memory.due(clock)) {
      for (const strand of memory.strands) {
        const cell = zone.cells[Math.floor(stage.random() * zone.cells.length)];
        body.x = cell.x;
        body.y = 0.12;
        body.z = cell.z;
        crackle(stage, body, strand, 0.5);
      }
    }
    for (const strand of memory.strands) {
      drawStrand(stage, strand, 0.11, strength, 0.7);
    }
    for (const cell of zone.cells) {
      stage.decal(DECAL.light, cell.x, 0.04, cell.z, 0, 1, 0, 0.7, PALETTE.lightning, 0.35 * strength, 0);
    }
    stage.light(zone.x, 0.9, zone.z, LIGHT_COLORS.lightning, 9 * strength * (0.6 + stage.random() * 0.5));
  },
};

function createZone(hazard) {
  let x = 0;
  let z = 0;
  for (const cell of hazard.cells) {
    x += (cell[0] + 0.5) / hazard.cells.length;
    z += (cell[1] + 0.5) / hazard.cells.length;
  }
  let spreadX = 0;
  let spreadZ = 0;
  const cells = hazard.cells.map(([cellX, cellY]) => {
    const dx = cellX + 0.5 - x;
    const dz = cellY + 0.5 - z;
    spreadX += Math.abs(dx) / hazard.cells.length;
    spreadZ += Math.abs(dz) / hazard.cells.length;
    return {
      x: cellX + 0.5,
      z: cellY + 0.5,
      delay: Math.hypot(dx, dz) * 0.07,
      seed: cellX * 3.17 + cellY * 5.31,
    };
  });
  return { element: hazard.element, cells, x, z, spreadX, spreadZ, age: 0, strength: 1, seen: true, memory: {} };
}

export function createAuras(stage) {
  const zones = new Map();
  const bearers = new Map();
  const hand = point();

  function bearerOf(id) {
    let bearer = bearers.get(id);
    if (bearer === undefined) {
      bearer = { charge: { strength: 0, element: null, held: false, memory: { head: point() } }, auras: new Map() };
      bearers.set(id, bearer);
    }
    return bearer;
  }

  function updateZones(hazards, clock, delta) {
    for (const zone of zones.values()) {
      zone.seen = false;
    }
    for (const hazard of hazards) {
      if (!Object.hasOwn(HAZARD_ELEMENTS, hazard.element) || hazard.cells.length === 0) {
        continue;
      }
      let zone = zones.get(hazard.id);
      if (zone === undefined || zone.cells.length !== hazard.cells.length) {
        zone = createZone(hazard);
        zones.set(hazard.id, zone);
      }
      zone.seen = true;
    }
    for (const [id, zone] of zones) {
      zone.age += delta;
      zone.strength = zone.seen ? 1 : zone.strength - delta / HAZARD_FADE_SECONDS;
      if (zone.strength <= 0) {
        zones.delete(id);
        continue;
      }
      HAZARD_ELEMENTS[zone.element](stage, zone, zone.memory, zone.strength, clock, delta);
    }
  }

  function chargeElement(view, fighterState, event, waiting) {
    const id = view.fighter.id;
    if (waiting && event.actor === id && isCast(event)) {
      return event.data?.element ?? "mind";
    }
    if (event.type === "gather_fire" && event.actor === id) {
      return "fire";
    }
    if (fighterState.intervener === true && fighterState.announced?.length > 0) {
      return "dark";
    }
    const pending = fighterState.powerPending;
    return pending === null || pending === undefined ? null : elementOfPower(view.fighter, pending.id);
  }

  function updateCharge(view, charge, element, event, clock, delta) {
    if (element !== null) {
      charge.element = Object.hasOwn(CHARGES, element) ? element : "mind";
      charge.strength = Math.min(1, charge.strength + delta / 0.35);
      charge.held = true;
    } else {
      if (charge.held && event.type === "cast_broken" && event.actor === view.fighter.id) {
        snuff(stage, charge.element, handAt(view, "l", hand));
        charge.strength = 0;
      }
      charge.held = false;
      charge.strength = Math.max(0, charge.strength - delta / CHARGE_FADE_SECONDS);
    }
    if (charge.strength > 0) {
      headAt(view, charge.memory.head);
      CHARGES[charge.element](stage, handAt(view, "l", hand), charge.memory, smooth(charge.strength), clock, delta);
    }
  }

  function updateAuras(view, auras, active, endedId, clock, delta) {
    if (endedId !== null) {
      auras.delete(endedId);
    }
    for (const aura of auras.values()) {
      aura.seen = false;
    }
    for (const power of active) {
      if (power.id === endedId || !Object.hasOwn(ACTIVE_POWER_AURAS, power.id)) {
        continue;
      }
      let aura = auras.get(power.id);
      if (aura === undefined) {
        aura = { strength: 0, seen: true, memory: {} };
        auras.set(power.id, aura);
      }
      aura.seen = true;
    }
    for (const [id, aura] of auras) {
      aura.strength = Math.min(1, aura.strength + (aura.seen ? delta : -delta) / AURA_FADE_SECONDS);
      if (aura.strength <= 0 && !aura.seen) {
        auras.delete(id);
        continue;
      }
      AURAS[ACTIVE_POWER_AURAS[id]](stage, view, aura.memory, smooth(aura.strength), clock, delta);
    }
  }

  function update({ state, hazards, event, waiting, fighterViews }, clock, delta) {
    updateZones(hazards, clock, delta);
    for (const view of fighterViews.values()) {
      const fighterState = state.fighters[view.fighter.id];
      if (fighterState === undefined || !view.group.visible) {
        continue;
      }
      const { charge, auras } = bearerOf(view.fighter.id);
      const able = fighterState.alive !== false && fighterState.conscious !== false;
      const element = able ? chargeElement(view, fighterState, event, waiting) : null;
      const endedId =
        event.type === "power_use" &&
        event.data?.phase === "end" &&
        event.actor === view.fighter.id &&
        typeof event.data?.power === "string"
          ? event.data.power
          : null;
      updateCharge(view, charge, element, event, clock, delta);
      updateAuras(
        view,
        auras,
        able ? (fighterState.powerActive ?? []) : [],
        endedId,
        clock,
        delta,
      );
    }
  }

  return { update };
}
