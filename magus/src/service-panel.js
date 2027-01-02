const TEXT = {
  silver: (value) => `${value} ezüst`,
  close: "Bezárás",
  free: "Ingyenes",
  potionPrice: (value) =>
    `A legolcsóbb gyógyital Ép-nként: ${formatNumber(value)} ezüst.`,
};

function formatNumber(value) {
  if (!Number.isFinite(value)) {
    return "";
  }
  return Number.isInteger(value) ? String(value) : value.toFixed(2).replace(/0+$/, "").replace(/\.$/, "");
}

function node(tag, className, text) {
  const element = document.createElement(tag);
  if (className) {
    element.className = className;
  }
  if (text !== undefined) {
    element.textContent = text;
  }
  return element;
}

function button(className, text) {
  const element = node("button", className, text);
  element.type = "button";
  return element;
}

function priceText(price) {
  if (price === null || price === undefined) {
    return "";
  }
  if (price === 0) {
    return TEXT.free;
  }
  return TEXT.silver(price);
}

export function serviceSignature(service) {
  if (service === null || service === undefined) {
    return "null";
  }
  return JSON.stringify(service);
}

export function createServicePanel(service, { onOffer = () => {}, onClose = () => {} } = {}) {
  const titleId = "service-panel-title";
  const section = node("section", "mission-card mission-service mission-overlay");
  section.setAttribute("role", "dialog");
  section.setAttribute("aria-modal", "true");
  section.setAttribute("aria-labelledby", titleId);
  const header = node("div", "service-header");
  const heading = node("h2", "mission-card-title service-title", service?.title ?? "Szolgáltatás");
  heading.id = titleId;
  header.append(
    heading,
    node("p", "service-name", service?.name ?? ""),
  );
  const silver = node("p", "service-silver", TEXT.silver(service?.silver ?? 0));
  silver.setAttribute("role", "status");
  section.append(header, silver);
  if (service?.kind === "healer" && typeof service?.potion_price_per_ep === "number") {
    section.append(
      node("p", "service-potion-price", TEXT.potionPrice(service.potion_price_per_ep)),
    );
  }
  if (typeof service?.notice === "string" && service.notice !== "") {
    const notice = node("p", "service-notice", service.notice);
    notice.setAttribute("role", "status");
    section.append(notice);
  }
  const list = node("div", "service-offers");
  for (const offer of Array.isArray(service?.offers) ? service.offers : []) {
    const item = button("service-offer", undefined);
    item.dataset.offer = typeof offer?.id === "string" ? offer.id : "";
    item.disabled = offer?.enabled !== true;
    const top = node("span", "service-offer-head");
    top.append(
      node("span", "service-offer-label", offer?.label ?? ""),
      node("span", "service-offer-price", priceText(offer?.price)),
    );
    item.append(top);
    if (typeof offer?.description === "string" && offer.description !== "") {
      item.append(node("span", "service-offer-description", offer.description));
    }
    if (typeof offer?.reason === "string" && offer.reason !== "") {
      item.append(node("span", "service-offer-reason", offer.reason));
    }
    item.addEventListener("click", () => {
      if (offer?.enabled !== true || typeof offer?.id !== "string") {
        return;
      }
      onOffer(offer.id);
    });
    list.append(item);
  }
  section.append(list);
  const actions = node("div", "service-actions");
  const close = button("service-close", TEXT.close);
  close.addEventListener("click", () => onClose());
  actions.append(close);
  section.append(actions);
  return { element: section, focus: () => close.focus() };
}

export function createServiceController({ isOpen, present, hide, requestId, decide }) {
  let shownKey = null;

  function close() {
    shownKey = null;
    hide();
  }

  function sync(service) {
    if (!service) {
      if (isOpen()) {
        close();
      }
      return;
    }
    const nextKey = serviceSignature(service);
    if (isOpen() && nextKey === shownKey) {
      return;
    }
    hide();
    const id = requestId();
    if (id === undefined) {
      shownKey = null;
      return;
    }
    shownKey = nextKey;
    present(
      createServicePanel(service, {
        onOffer: (offerId) => decide(requestId(), { type: "service", action: "offer", offer: offerId }),
        onClose: () => decide(requestId(), { type: "service", action: "close" }),
      }),
    );
  }

  return { sync, close };
}
