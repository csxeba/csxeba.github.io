import { createDisclaimerModal, createLegalMenu, shouldAutoShowLegal } from "./legal-modal.js";
import { createCreditsModal } from "./credits-modal.js";

const CONTROL_IDS = [
  ["title-disclaimer", "disclaimer"],
  ["mission-disclaimer", "disclaimer"],
  ["title-credits", "credits"],
  ["mission-credits", "credits"],
  ["scene-legal-button", "menu"],
];

export function createLegalUi({
  documentRef = globalThis.document,
  storage = null,
  search = "",
  onModalChange = null,
} = {}) {
  let active = null;

  function notify(open) {
    if (typeof onModalChange === "function") {
      onModalChange(open);
    }
  }

  function openWith(build) {
    if (active !== null) {
      const previous = active;
      active = null;
      previous.close();
    }
    let modal = null;
    modal = build(() => {
      if (active === modal) {
        active = null;
        notify(false);
      }
    });
    active = modal;
    notify(true);
    return modal;
  }

  function openDisclaimer() {
    return openWith((onClose) =>
      createDisclaimerModal({
        documentRef,
        container: documentRef?.body ?? null,
        storage,
        onClose,
        onCredits: openCredits,
      }),
    );
  }

  function openCredits() {
    return openWith((onClose) =>
      createCreditsModal({
        documentRef,
        container: documentRef?.body ?? null,
        onClose,
      }),
    );
  }

  function openMenu() {
    return openWith((onClose) =>
      createLegalMenu({
        documentRef,
        container: documentRef?.body ?? null,
        onClose,
        onDisclaimer: openDisclaimer,
        onCredits: openCredits,
      }),
    );
  }

  function maybeOpenStartupDisclaimer() {
    if (!shouldAutoShowLegal({ storage, search })) {
      return null;
    }
    return openDisclaimer();
  }

  function bindControls() {
    const handlers = { disclaimer: openDisclaimer, credits: openCredits, menu: openMenu };
    for (const [id, kind] of CONTROL_IDS) {
      const node =
        typeof documentRef?.getElementById === "function" ? documentRef.getElementById(id) : null;
      node?.addEventListener?.("click", handlers[kind]);
    }
  }

  function close() {
    if (active === null) {
      return false;
    }
    const current = active;
    current.close();
    if (active === current) {
      active = null;
      notify(false);
    }
    return true;
  }

  return {
    openDisclaimer,
    openCredits,
    openMenu,
    maybeOpenStartupDisclaimer,
    bindControls,
    close,
    isOpen: () => active !== null,
  };
}
