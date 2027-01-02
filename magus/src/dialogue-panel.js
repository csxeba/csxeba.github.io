export const DIALOGUE_LAYER_CLASS = "dialogue-layer";
export const DIALOGUE_BUBBLE_CLASS = "dialogue-bubble";
export const DIALOGUE_BAR_CLASS = "dialogue-choice-bar";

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

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function dialogueView(dialogue, context = {}) {
  const isHeroSpeaker = context.isHeroSpeaker === true;
  const speakerName =
    typeof dialogue?.speaker_name === "string" && dialogue.speaker_name !== ""
      ? dialogue.speaker_name
      : typeof dialogue?.speaker === "string"
        ? dialogue.speaker
        : "";
  return {
    speakerName,
    heroName: typeof context.heroName === "string" ? context.heroName : "",
    text: typeof dialogue?.text === "string" ? dialogue.text : "",
    isHeroSpeaker,
    showBubble: !isHeroSpeaker,
    showTextInBar: isHeroSpeaker,
    choices: (Array.isArray(dialogue?.choices) ? dialogue.choices : [])
      .filter((choice) => choice !== null && choice !== undefined)
      .map((choice) => {
        const entry = {
          id: choice.id,
          label: typeof choice.label === "string" ? choice.label : "",
        };
        if (choice.once === true) {
          entry.once = true;
        }
        if (typeof choice.warning === "string" && choice.warning !== "") {
          entry.warning = choice.warning;
        }
        return entry;
      }),
  };
}

export function createDialoguePanel(dialogue, context, onChoose) {
  const view = dialogueView(dialogue, context);
  const layer = element("div", DIALOGUE_LAYER_CLASS);
  const bubble = view.showBubble ? element("section", DIALOGUE_BUBBLE_CLASS) : null;
  if (bubble !== null) {
    bubble.setAttribute("role", "status");
    bubble.append(element("h2", "dialogue-bubble-speaker", view.speakerName));
    bubble.append(element("p", "dialogue-bubble-text", view.text));
    layer.append(bubble);
  }
  const bar = element("section", DIALOGUE_BAR_CLASS);
  bar.setAttribute("role", "region");
  bar.setAttribute("aria-label", "Párbeszéd válaszlehetőségek");
  bar.append(element("span", "dialogue-hero", view.heroName));
  if (view.showTextInBar) {
    bar.append(element("p", "dialogue-hero-line", view.text));
  }
  const now =
    typeof context?.now === "function"
      ? context.now
      : () =>
          typeof performance !== "undefined" && typeof performance.now === "function"
            ? performance.now()
            : Date.now();
  const guardMs = Number.isFinite(context?.guardMs) ? context.guardMs : 400;
  const createdAt = now();
  const choices = element("div", "dialogue-choices");
  let armingTimer = null;
  if (guardMs > 0) {
    choices.classList.add("is-arming");
    if (typeof setTimeout === "function") {
      armingTimer = setTimeout(() => {
        armingTimer = null;
        choices.classList.remove("is-arming");
      }, guardMs);
    }
  }
  for (const choice of view.choices) {
    const button = element("button", "dialogue-choice", choice.label);
    if (typeof choice.warning === "string" && choice.warning !== "") {
      button.classList.add("has-warning");
      button.append(element("span", "dialogue-choice-warning", choice.warning));
    }
    button.type = "button";
    button.addEventListener("click", (event) => {
      if ((event?.detail ?? 0) > 1) {
        return;
      }
      if (guardMs > 0 && now() - createdAt < guardMs) {
        return;
      }
      onChoose(choice.id);
    });
    choices.append(button);
  }
  bar.append(choices);
  layer.append(bar);

  let measured = null;
  let lastLeft = null;
  let lastTop = null;
  let lastTail = null;

  function measurements() {
    if (measured === null) {
      measured = {
        width: bubble.offsetWidth || 320,
        height: bubble.offsetHeight || 120,
        barHeight: bar.offsetHeight || 96,
      };
    }
    return measured;
  }

  function setAnchor(point) {
    if (bubble === null) {
      return;
    }
    const windowRef =
      layer.ownerDocument?.defaultView ?? (typeof window === "undefined" ? null : window);
    const viewWidth = windowRef?.innerWidth ?? 1024;
    const viewHeight = windowRef?.innerHeight ?? 768;
    const { width, height, barHeight } = measurements();
    const margin = 12;
    const anchorX = Number.isFinite(point?.x) ? point.x : viewWidth / 2;
    const anchorY = Number.isFinite(point?.y) ? point.y - 14 : viewHeight * 0.3;
    const anchored = Number.isFinite(point?.x) && Number.isFinite(point?.y);
    bubble.classList.toggle("is-unanchored", !anchored);
    const minLeft = margin + width / 2;
    const maxLeft = viewWidth - margin - width / 2;
    const minTop = margin + height;
    const maxTop = viewHeight - barHeight - margin;
    const left = minLeft > maxLeft ? viewWidth / 2 : clamp(anchorX, minLeft, maxLeft);
    const top =
      minTop > maxTop ? Math.max(margin, maxTop) : clamp(anchorY, minTop, maxTop);
    const roundedLeft = Math.round(left);
    const roundedTop = Math.round(top);
    if (roundedLeft !== lastLeft) {
      bubble.style.left = `${roundedLeft}px`;
      lastLeft = roundedLeft;
    }
    if (roundedTop !== lastTop) {
      bubble.style.top = `${roundedTop}px`;
      lastTop = roundedTop;
    }
    const maxTail = Math.max(14, Math.round(width - 14));
    const tail = Math.round(clamp(width / 2 + (anchorX - left), 14, maxTail));
    if (tail !== lastTail) {
      bubble.style.setProperty("--dialogue-tail-x", `${tail}px`);
      lastTail = tail;
    }
  }

  function dispose() {
    if (armingTimer !== null) {
      clearTimeout(armingTimer);
      armingTimer = null;
    }
  }

  return { element: layer, bubble, bar, setAnchor, dispose };
}