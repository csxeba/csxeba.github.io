import { campaignCustomReason, campaignHeroReason, campaignRestrictionText } from "./campaign-model.js";
import {
  campaignMetaParts,
  campaignTitle,
  campaignGroups,
  chronicleHeroChoices,
  chronicleLabel,
  chroniclesForImport,
  entryImports,
  missingRequiredImports
} from "./campaign-menu-model.js";

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) {
    node.className = className;
  }
  if (text !== undefined) {
    node.textContent = text;
  }
  return node;
}

function coverElement(entry) {
  if (typeof entry.cover !== "string" || entry.cover === "") {
    const fallback = el("div", "campaign-card-cover-fallback");
    fallback.setAttribute("aria-hidden", "true");
    return fallback;
  }
  const cover = el("img", "campaign-card-cover");
  cover.src = entry.cover;
  cover.alt =
    typeof entry.cover_alt === "string" && entry.cover_alt !== ""
      ? entry.cover_alt
      : (entry.title ?? entry.id ?? "");
  cover.decoding = "async";
  return cover;
}

function actionButton(className, text, handler, dataKey, dataValue) {
  const button = el("button", className, text);
  button.type = "button";
  if (dataKey) {
    button.setAttribute(dataKey, dataValue ?? "");
  }
  button.addEventListener("click", (event) => {
    event.stopPropagation();
    handler();
  });
  return button;
}

function chronicleOptions(entry, importEntry, state) {
  const choices = chroniclesForImport(entry, importEntry.campaign, state.chronicles);
  const select = el("select");
  select.className = "campaign-chronicle-select";
  select.setAttribute("data-chronicle-import", importEntry.campaign);
  select.setAttribute("aria-label", `${campaignTitle(state.campaigns, importEntry.campaign)} krónikája`);
  if (importEntry.required !== true) {
    select.append(el("option", "", "Krónika nélkül, új történettel"));
    select.firstElementChild.value = "";
  } else if (choices.length === 0) {
    const option = el("option", "", "Még nincs ilyen krónikád");
    option.value = "";
    select.append(option);
  } else {
    const option = el("option", "", "Válassz krónikát");
    option.value = "";
    select.append(option);
  }
  for (const chronicle of choices) {
    const option = el("option", "", chronicleLabel(chronicle, state.campaigns));
    option.value = chronicle.id;
    select.append(option);
  }
  const selected = state.chosen?.[entry.id]?.[importEntry.campaign] ?? "";
  select.value = choices.some((item) => item.id === selected) ? selected : "";
  select.addEventListener("change", () => state.onSelectChronicle(entry.id, importEntry.campaign, select.value));
  return select;
}

function renderCard(entry, state) {
  const card = el("article", "campaign-card-wrap");
  if (state.selectedId === entry.id) {
    card.classList.add("is-expanded");
  }
  if (entry.valid === false) {
    card.classList.add("is-invalid");
  }
  const button = el("button", "campaign-card");
  button.type = "button";
  button.setAttribute("data-campaign", entry.id);
  button.append(coverElement(entry));
  const body = el("div", "campaign-card-body");
  body.append(el("h3", "campaign-card-title", entry.title ?? entry.id ?? ""));
  if (typeof entry.description === "string" && entry.description !== "") {
    body.append(el("p", "campaign-card-description", entry.description));
  }
  const meta = campaignMetaParts(entry).join(" · ");
  if (meta !== "") {
    body.append(el("p", "campaign-card-meta", meta));
  }
  if (entry.valid === false) {
    body.append(
      el(
        "p",
        "campaign-card-validation",
        typeof entry.validation_error === "string" && entry.validation_error !== ""
          ? entry.validation_error
          : "Hibás kampánycsomag.",
      ),
    );
  }
  const save = entry.valid === false ? null : (state.latestSave?.(entry.id) ?? null);
  button.append(body);
  if (entry.valid !== false) {
    button.addEventListener("click", () => state.onToggle(entry.id));
  }
  card.append(button);
  if (save !== null) {
    card.append(
      actionButton(
        "campaign-resume",
        "Folytatás",
        () => state.onResume(save),
        "data-campaign-resume",
        entry.id,
      ),
    );
  }

  if (entry.source === "community") {
    const actions = el("div", "campaign-card-actions");
    if (entry.valid !== false) {
      actions.append(
        actionButton(
          "menu-action campaign-export",
          "Exportálás",
          () => state.onExport(entry.id),
          "data-campaign-export",
          entry.id,
        ),
      );
    }
    if (!state.isStatic) {
      actions.append(
        actionButton(
          "menu-action is-danger campaign-delete",
          "Törlés",
          () => state.onDelete(entry.id),
          "data-campaign-delete",
          entry.id,
        ),
      );
    }
    card.append(actions);
  }

  if (state.selectedId === entry.id && entry.valid !== false) {
    const panel = el("div", "campaign-start-heroes");
    const restriction = campaignRestrictionText(entry);
    if (restriction !== "") {
      panel.append(el("p", "campaign-start-note", restriction));
    }
    const imports = entryImports(entry);
    const chosen = state.chosen?.[entry.id] ?? {};
    if (imports.length > 0) {
      const block = el("div", "campaign-chronicles");
      for (const importEntry of imports) {
        const row = el("label", "campaign-chronicle-row");
        row.append(el("span", "", `Folytasd innen: ${campaignTitle(state.campaigns, importEntry.campaign)}`));
        row.append(chronicleOptions(entry, importEntry, state));
        block.append(row);
      }
      panel.append(block);
    }
    const missing = missingRequiredImports(entry, chosen);
    if (missing.length > 0) {
      const note = el(
        "p",
        "campaign-start-reason is-error",
        `Ehhez előbb be kell fejezned: ${missing.map((id) => campaignTitle(state.campaigns, id)).join(", ")}. Utána válaszd ki a krónikáját.`,
      );
      note.setAttribute("role", "alert");
      panel.append(note);
    }
    const startHeroes = Array.isArray(entry.start_heroes) ? [...entry.start_heroes] : [];
    const chronicleHeroes = chronicleHeroChoices(entry, chosen, state.chronicles);
    for (const hero of chronicleHeroes) {
      if (!startHeroes.some((item) => item?.id === hero.id)) {
        startHeroes.push({
          id: hero.id,
          name: hero.name,
          class: hero.className ? { name: hero.className } : null,
          level: hero.level,
        });
      }
    }
    for (const hero of startHeroes) {
      const heroButton = el("button", "campaign-start-hero");
      heroButton.type = "button";
      const className =
        hero?.class !== null && typeof hero?.class === "object" && typeof hero.class.name === "string"
          ? hero.class.name
          : "";
      const levelText = Number.isInteger(hero?.level) ? `${hero.level}. szint` : "";
      heroButton.textContent = [hero?.name ?? hero?.id ?? "", className, levelText]
        .filter((part) => typeof part === "string" && part !== "")
        .join(" · ");
      heroButton.setAttribute("data-hero", hero?.id ?? "");
      const heroReason = campaignHeroReason(entry, hero?.id ?? "");
      if (heroReason !== "" || missing.length > 0) {
        heroButton.disabled = true;
        heroButton.title = heroReason || "Előbb válaszd ki a kötelező krónikát.";
        heroButton.setAttribute("aria-disabled", "true");
        heroButton.classList.add("is-disabled");
        panel.append(heroButton);
        if (heroReason !== "") {
          panel.append(el("p", "campaign-start-reason", heroReason));
        }
        continue;
      }
      heroButton.addEventListener("click", () => state.onStart(entry, hero?.id ?? ""));
      panel.append(heroButton);
    }
    const customButton = el("button", "campaign-start-hero campaign-start-custom", "Saját karakter");
    customButton.type = "button";
    customButton.setAttribute("data-custom-hero", "sajat_hos");
    const customReason = campaignCustomReason(entry);
    if (customReason !== "" || missing.length > 0) {
      customButton.disabled = true;
      customButton.title = customReason || "Előbb válaszd ki a kötelező krónikát.";
      customButton.setAttribute("aria-disabled", "true");
      customButton.classList.add("is-disabled");
    }
    if (customReason !== "") {
      panel.append(el("p", "campaign-start-reason", customReason));
    }
    customButton.addEventListener("click", () => {
      if (!customButton.disabled) {
        state.onStartDraft(entry);
      }
    });
    panel.append(customButton);
    card.append(panel);
  }
  return card;
}

function renderGroup(section, picker, entries, state) {
  if (!section || !picker) {
    return;
  }
  section.hidden = !state.missionMode || entries.length === 0;
  picker.replaceChildren();
  for (const entry of entries) {
    picker.append(renderCard(entry, state));
  }
}

export function renderCampaignMenu(elements, state) {
  const groups = campaignGroups(state.campaigns);
  renderGroup(elements.officialSection, elements.officialPicker, groups.official, state);
  const testEntries = [...groups.test, ...groups.broken.filter((item) => item.source !== "community")];
  renderGroup(elements.campaignSection, elements.campaignPicker, testEntries, state);
  const communityEntries = [...groups.community, ...groups.broken.filter((item) => item.source === "community")];
  renderGroup(elements.communitySection, elements.communityPicker, communityEntries, state);
  if (elements.communitySection) {
    elements.communitySection.hidden =
      !state.missionMode || (state.isStatic && communityEntries.length === 0);
  }
  if (elements.communityImportButton) {
    elements.communityImportButton.hidden = state.isStatic;
  }
  if (elements.communityStatus) {
    elements.communityStatus.textContent = state.communityStatus ?? "";
    elements.communityStatus.classList.toggle("is-error", state.communityError === true);
  }
  if (elements.chronicleSection && elements.chronicleList) {
    const chronicles = Array.isArray(state.chronicles) ? state.chronicles : [];
    elements.chronicleSection.hidden = !state.missionMode;
    elements.chronicleList.replaceChildren();
    if (chronicles.length === 0) {
      elements.chronicleList.append(el("p", "chronicle-empty", "Még nincs krónika."));
    }
    for (const chronicle of chronicles) {
      const item = el("div", "chronicle-item");
      item.setAttribute("data-chronicle", chronicle.id ?? "");
      item.append(
        el(
          "span",
          "chronicle-label",
          `${campaignTitle(state.campaigns, chronicle.campaign)} · ${chronicleLabel(chronicle, state.campaigns)}`,
        ),
      );
      item.append(
        actionButton(
          "menu-action chronicle-download",
          "Letöltés",
          () => state.onChronicleDownload(chronicle),
          "data-chronicle-download",
          chronicle.id ?? "",
        ),
      );
      elements.chronicleList.append(item);
    }
  }
}
