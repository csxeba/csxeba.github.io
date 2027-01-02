import {
  LOADOUT_TEXTS,
  armorCoversText,
  changeWeaponCount,
  cloneHeroLoadout,
  createLoadoutState,
  heroLoadoutErrors,
  heroLoadoutSummary,
  heroWeaponIds,
  loadoutErrors,
  loadoutPayload,
  pairAllowed,
  setArmor,
  setHand,
  setShield,
  weaponById,
  weaponStatsText,
} from "./loadout-model.js";
import { weaponFallbackSymbol } from "./weapon-models.js";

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

function button(className, text) {
  const node = element("button", className, text);
  node.type = "button";
  return node;
}

function heroName(hero, heroId) {
  return typeof hero?.name === "string" && hero.name !== "" ? hero.name : heroId;
}

export function createLoadoutPanel(config = {}, partyArg = null, callbacks = {}, ...rest) {
  const callbacksObject =
    typeof callbacks === "function"
      ? rest.length > 0
        ? { onBack: callbacks, onStart: rest[0] }
        : { onStart: callbacks }
      : callbacks && typeof callbacks === "object"
        ? callbacks
        : {};
  const options =
    config !== null &&
    typeof config === "object" &&
    ("rules" in config || "party" in config || "heroes" in config)
      ? config
      : {
          rules: config,
          party: Array.isArray(partyArg) ? partyArg : [],
          ...(partyArg !== null &&
          typeof partyArg === "object" &&
          !Array.isArray(partyArg)
            ? partyArg
            : {}),
          ...callbacksObject,
        };
  const rules = options.rules ?? null;
  const onBack = typeof options.onBack === "function" ? options.onBack : () => {};
  const onStart = typeof options.onStart === "function" ? options.onStart : () => {};
  const weaponIcon =
    typeof options.weaponIcon === "function" ? options.weaponIcon : () => null;
  const portraitIcon =
    typeof options.portraitIcon === "function" ? options.portraitIcon : () => null;

  let party = Array.isArray(options.party)
    ? options.party.map((hero) => (typeof hero === "string" ? hero : hero?.id)).filter(Boolean)
    : [];
  let heroes = Array.isArray(options.heroes) ? [...options.heroes] : [];
  let state = createLoadoutState(rules, party);
  if (options.state && typeof options.state === "object") {
    for (const heroId of party) {
      if (Object.hasOwn(options.state, heroId)) {
        state[heroId] = cloneHeroLoadout(options.state[heroId]);
      }
    }
  }
  let engineError = "";

  const section = element("section", "mission-card mission-loadout");
  const heading = element("h2", "mission-card-title", LOADOUT_TEXTS.title);
  const intro = element(
    "p",
    "mission-hint",
    "Válaszd ki minden hős felszerelését a küldetéshez.",
  );
  const heroList = element("div", "loadout-heroes");
  const footer = element("div", "loadout-footer");
  const errorsBox = element("p", "loadout-error");
  errorsBox.setAttribute("role", "status");
  const backButton = button("loadout-back", LOADOUT_TEXTS.back);
  backButton.addEventListener("click", () => onBack());
  const startButton = button("loadout-start", LOADOUT_TEXTS.start);
  startButton.addEventListener("click", () => {
    if (startButton.disabled) {
      return;
    }
    engineError = "";
    onStart(loadoutPayload(state, party));
  });
  footer.append(errorsBox, backButton, startButton);
  section.append(heading, intro, heroList, footer);

  function cloneState() {
    const copy = {};
    for (const heroId of Object.keys(state)) {
      copy[heroId] = cloneHeroLoadout(state[heroId]);
    }
    return copy;
  }

  function heroEntry(heroId) {
    return heroes.find((hero) => hero?.id === heroId) ?? { id: heroId, name: heroId };
  }

  function renderPortrait(hero, heroId) {
    const name = heroName(hero, heroId);
    const url = portraitIcon(hero, { armor_id: state[heroId]?.armor ?? null });
    if (typeof url === "string" && url !== "") {
      const image = element("img", "loadout-portrait");
      image.src = url;
      image.alt = name;
      return image;
    }
    return element(
      "span",
      "loadout-portrait-fallback",
      String(name).slice(0, 1).toUpperCase(),
    );
  }

  function renderHandSlot(heroId, hand, label, weaponId) {
    const slot = element("div", "loadout-hand-slot");
    slot.setAttribute("data-hand", hand);
    const weapon = weaponById(rules, weaponId);
    const top = element("div", "loadout-hand-slot-head");
    top.append(element("span", "loadout-hand-label", label));
    if (weapon !== null) {
      const clear = button("loadout-hand-clear", "Levétel");
      clear.setAttribute("aria-label", `${label}: ${weapon.name} levétele`);
      clear.addEventListener("click", () => {
        update(setHand(state, rules, heroId, hand, null));
      });
      top.append(clear);
    }
    slot.append(top);
    slot.append(
      element(
        "span",
        "loadout-hand-weapon",
        weapon?.name ?? LOADOUT_TEXTS.emptyHand,
      ),
    );
    return slot;
  }

  function activeShieldId(heroId, heroState) {
    if (heroState && Object.hasOwn(heroState, "shield")) {
      return typeof heroState.shield === "string" ? heroState.shield : null;
    }
    const own = rules?.own_shields?.[heroId];
    return typeof own === "string" ? own : null;
  }

  function renderWeaponCard(heroId, heroState, weapon) {
    const count = Number.isInteger(heroState.weapons[weapon.id])
      ? heroState.weapons[weapon.id]
      : 0;
    const maximum = Number.isFinite(weapon.max) ? weapon.max : 0;
    const shielded = activeShieldId(heroId, heroState) !== null;
    const card = element("article", "loadout-weapon-card");
    card.setAttribute("data-weapon", weapon.id);
    if (count > 0) {
      card.classList.add("is-selected");
    }
    if (heroState.main_hand === weapon.id) {
      card.classList.add("is-main-hand");
    }
    if (heroState.off_hand === weapon.id) {
      card.classList.add("is-off-hand");
    }
    const iconUrl = weaponIcon(weapon);
    if (typeof iconUrl === "string" && iconUrl !== "") {
      const image = element("img", "loadout-weapon-icon");
      image.src = iconUrl;
      image.alt = weapon.name ?? weapon.id;
      card.append(image);
    } else {
      card.append(
        element(
          "span",
          "loadout-weapon-icon-fallback",
          weaponFallbackSymbol(weapon),
        ),
      );
    }
    const body = element("div", "loadout-weapon-body");
    body.append(element("h4", "loadout-weapon-name", weapon.name ?? weapon.id));
    const stats = element("p", "loadout-weapon-stats", weaponStatsText(weapon));
    body.append(stats);
    if (typeof weapon.damage === "string" && weapon.damage !== "") {
      body.append(
        element("p", "loadout-weapon-damage", `Sebzés: ${weapon.damage}`),
      );
    }
    const stepper = element("div", "loadout-stepper");
    stepper.setAttribute("role", "group");
    stepper.setAttribute("aria-label", `${weapon.name ?? weapon.id} darabszáma`);
    const minus = button("loadout-stepper-minus", "−");
    minus.disabled = count <= 0;
    minus.setAttribute(
      "aria-label",
      `${LOADOUT_TEXTS.fewer}: ${weapon.name ?? weapon.id}`,
    );
    minus.addEventListener("click", () => {
      update(changeWeaponCount(state, rules, heroId, weapon.id, -1));
    });
    const countLabel = element(
      "span",
      "loadout-stepper-count",
      `${count} / ${maximum}`,
    );
    const plus = button("loadout-stepper-plus", "+");
    plus.disabled = count >= maximum;
    plus.setAttribute(
      "aria-label",
      `${LOADOUT_TEXTS.more}: ${weapon.name ?? weapon.id}`,
    );
    plus.addEventListener("click", () => {
      update(changeWeaponCount(state, rules, heroId, weapon.id, 1));
    });
    stepper.append(minus, countLabel, plus);
    body.append(stepper);

    const handActions = element("div", "loadout-hand-actions");
    const oneHandPossible = weapon.one_hand?.[heroId] !== false;
    const mainPossible =
      weapon.kind === "melee" &&
      (weapon.two_handed === true || oneHandPossible) &&
      !(shielded && weapon.two_handed === true);
    const mainButton = button(
      "loadout-hand-btn loadout-main-btn",
      LOADOUT_TEXTS.rightHandAction,
    );
    mainButton.disabled = count < 1 || !mainPossible;
    if (heroState.main_hand === weapon.id) {
      mainButton.classList.add("is-active");
      mainButton.setAttribute("aria-pressed", "true");
    } else {
      mainButton.setAttribute("aria-pressed", "false");
    }
    mainButton.addEventListener("click", () => {
      update(setHand(state, rules, heroId, "main", weapon.id));
    });
    const offButton = button(
      "loadout-hand-btn loadout-off-btn",
      LOADOUT_TEXTS.leftHandAction,
    );
    const sameMain = heroState.main_hand === weapon.id;
    const pairOk =
      heroState.main_hand !== null &&
      pairAllowed(rules, heroId, heroState.main_hand, weapon.id);
    offButton.disabled =
      count < 1 ||
      shielded ||
      weapon.kind !== "melee" ||
      heroState.main_hand === null ||
      (sameMain && count < 2) ||
      !pairOk;
    if (heroState.off_hand === weapon.id) {
      offButton.classList.add("is-active");
      offButton.setAttribute("aria-pressed", "true");
    } else {
      offButton.setAttribute("aria-pressed", "false");
    }
    offButton.addEventListener("click", () => {
      update(setHand(state, rules, heroId, "off", weapon.id));
    });
    handActions.append(mainButton, offButton);
    body.append(handActions);
    card.append(body);
    return card;
  }

  function renderArmorCard(heroId, heroState, armor) {
    const armorId = armor === null ? null : armor.id;
    const selected = heroState.armor === armorId;
    const label = element("label", "loadout-armor-card");
    if (selected) {
      label.classList.add("is-selected");
    }
    const input = document.createElement("input");
    input.type = "radio";
    input.name = `loadout-armor-${heroId}`;
    input.value = armorId ?? "none";
    input.checked = selected;
    input.setAttribute(
      "aria-label",
      armor === null ? LOADOUT_TEXTS.noArmor : armor.name,
    );
    input.addEventListener("change", () => {
      update(setArmor(state, rules, heroId, armorId));
    });
    const body = element("span", "loadout-armor-body");
    body.append(
      element(
        "span",
        "loadout-armor-name",
        armor === null ? LOADOUT_TEXTS.noArmor : armor.name,
      ),
    );
    if (armor !== null) {
      body.append(
        element(
          "span",
          "loadout-armor-stats",
          `SFÉ ${armor.sfe} · MGT ${armor.mgt}`,
        ),
      );
      const covers = armorCoversText(armor);
      if (covers !== "") {
        body.append(
          element("span", "loadout-armor-covers", `Fedett testrészek: ${covers}`),
        );
      }
    }
    label.append(input, body);
    return label;
  }

  function renderShieldCard(heroId, heroState, shield) {
    const shieldId = shield === null ? null : shield.id;
    const selected = activeShieldId(heroId, heroState) === shieldId;
    const label = element("label", "loadout-shield-card");
    if (selected) {
      label.classList.add("is-selected");
    }
    const input = document.createElement("input");
    input.type = "radio";
    input.name = `loadout-shield-${heroId}`;
    input.value = shieldId ?? "none";
    input.checked = selected;
    input.setAttribute(
      "aria-label",
      shield === null ? LOADOUT_TEXTS.noShield : shield.name,
    );
    input.addEventListener("change", () => {
      update(setShield(state, rules, heroId, shieldId));
    });
    const body = element("span", "loadout-shield-body");
    body.append(
      element(
        "span",
        "loadout-shield-name",
        shield === null ? LOADOUT_TEXTS.noShield : shield.name,
      ),
    );
    if (shield !== null) {
      body.append(
        element("span", "loadout-shield-stats", `VÉ ${shield.ve} · MGT ${shield.mgt}`),
      );
    }
    label.append(input, body);
    return label;
  }

  function renderHero(heroId) {
    const hero = heroEntry(heroId);
    const heroState = state[heroId] ?? { ...cloneHeroLoadout(null) };
    state[heroId] = heroState;
    const article = element("article", "loadout-hero");
    article.setAttribute("data-hero", heroId);
    const header = element("header", "loadout-hero-header");
    header.append(renderPortrait(hero, heroId));
    const titleBlock = element("div", "loadout-hero-title");
    titleBlock.append(element("h3", "loadout-hero-name", heroName(hero, heroId)));
    header.append(titleBlock);
    article.append(header);

    const hands = element("div", "loadout-hands");
    hands.append(
      renderHandSlot(heroId, "main", LOADOUT_TEXTS.rightHand, heroState.main_hand),
      renderHandSlot(heroId, "off", LOADOUT_TEXTS.leftHand, heroState.off_hand),
    );
    article.append(hands);

    const weaponsBlock = element("section", "loadout-weapons");
    weaponsBlock.append(
      element("h4", "loadout-section-title", LOADOUT_TEXTS.weaponsLabel),
    );
    const grid = element("div", "loadout-weapon-grid");
    const ownedWeapons = heroWeaponIds(rules, hero);
    for (const weapon of Array.isArray(rules?.weapons) ? rules.weapons : []) {
      if (!weapon || typeof weapon.id !== "string") {
        continue;
      }
      if (ownedWeapons !== null && !ownedWeapons.has(weapon.id)) {
        continue;
      }
      grid.append(renderWeaponCard(heroId, heroState, weapon));
    }
    weaponsBlock.append(grid);
    article.append(weaponsBlock);

    const allowedArmors = rules?.allowed_armors?.[heroId];
    const armors = (Array.isArray(rules?.armors) ? rules.armors : []).filter((armor) => {
      if (!Array.isArray(allowedArmors)) {
        return true;
      }
      const value = armor === null ? null : armor?.id;
      return allowedArmors.some((entry) => entry === value);
    });
    if (armors.length > 0) {
      const armorBlock = element("section", "loadout-armors");
      armorBlock.append(
        element("h4", "loadout-section-title", LOADOUT_TEXTS.armorLabel),
      );
      const armorGrid = element("div", "loadout-armor-grid");
      armorGrid.setAttribute("role", "radiogroup");
      armorGrid.setAttribute("aria-label", `${LOADOUT_TEXTS.armorLabel}: ${heroName(hero, heroId)}`);
      for (const armor of armors) {
        if (armor !== null && (!armor || typeof armor.id !== "string")) {
          continue;
        }
        armorGrid.append(renderArmorCard(heroId, heroState, armor));
      }
      armorBlock.append(armorGrid);
      article.append(armorBlock);
    }

    const allowedShields = rules?.allowed_shields?.[heroId];
    const shields = (Array.isArray(rules?.shields) ? rules.shields : []).filter((shield) => {
      if (!Array.isArray(allowedShields)) {
        return true;
      }
      const value = shield === null ? null : shield?.id;
      return allowedShields.some((entry) => entry === value);
    });
    if (shields.length > 0) {
      const shieldBlock = element("section", "loadout-shields");
      shieldBlock.append(
        element("h4", "loadout-section-title", LOADOUT_TEXTS.shieldLabel),
      );
      const shieldGrid = element("div", "loadout-shield-grid");
      shieldGrid.setAttribute("role", "radiogroup");
      shieldGrid.setAttribute(
        "aria-label",
        `${LOADOUT_TEXTS.shieldLabel}: ${heroName(hero, heroId)}`,
      );
      for (const shield of shields) {
        if (shield !== null && (!shield || typeof shield.id !== "string")) {
          continue;
        }
        shieldGrid.append(renderShieldCard(heroId, heroState, shield));
      }
      shieldBlock.append(shieldGrid);
      article.append(shieldBlock);
    }

    article.append(
      element(
        "p",
        "loadout-summary",
        heroLoadoutSummary(rules, heroId, heroState),
      ),
    );
    const heroErrors = heroLoadoutErrors(rules, hero, heroState);
    if (heroErrors.length > 0) {
      const list = element("ul", "loadout-errors");
      for (const message of heroErrors) {
        list.append(element("li", "loadout-error-item", message));
      }
      article.append(list);
    }
    return article;
  }

  function update(nextState) {
    state = nextState;
    engineError = "";
    render();
  }

  function render() {
    heroList.replaceChildren();
    for (const heroId of party) {
      heroList.append(renderHero(heroId));
    }
    const errors = loadoutErrors(
      rules,
      state,
      party.map((heroId) => heroEntry(heroId)),
    );
    errorsBox.textContent = engineError;
    startButton.disabled = errors.length > 0;
  }

  function showError(message) {
    engineError = typeof message === "string" ? message : "";
    errorsBox.textContent = engineError;
  }

  function setParty(nextParty, nextHeroes = heroes) {
    engineError = "";
    const nextIds = Array.isArray(nextParty)
      ? nextParty
          .map((hero) => (typeof hero === "string" ? hero : hero?.id))
          .filter(Boolean)
      : [];
    const previous = state;
    const nextState = createLoadoutState(rules, nextIds);
    for (const heroId of nextIds) {
      if (previous && Object.hasOwn(previous, heroId)) {
        nextState[heroId] = cloneHeroLoadout(previous[heroId]);
      }
    }
    party = nextIds;
    heroes = Array.isArray(nextHeroes) ? [...nextHeroes] : heroes;
    state = nextState;
    render();
  }

  render();

  return {
    element: section,
    showError,
    getState: cloneState,
    refresh: render,
    setParty,
    start() {
      if (!startButton.disabled) {
        startButton.click();
      }
    },
  };
}
