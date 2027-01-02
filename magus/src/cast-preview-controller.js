import {
  castApplyPreview,
  castPreviewIntensity,
  castPreviewMatches,
} from "./cast-target-model.js";

export function createCastPreviewController({
  getCast,
  setCast,
  getActor,
  isAnswerable,
  getSession,
  notify,
}) {
  let timer = null;
  let key = null;

  function clear() {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
    key = null;
  }

  function selector(flow) {
    if (flow === null || flow === undefined) {
      return null;
    }
    if (flow.step === "cell" && Array.isArray(flow.hover) && flow.hover.length === 2) {
      return {
        selector: { cell: [flow.hover[0], flow.hover[1]] },
        key: `cell:${flow.hover[0]},${flow.hover[1]}`,
      };
    }
    if (flow.step === "target" && typeof flow.hoverTarget === "string" && flow.hoverTarget !== "") {
      return { selector: { target: flow.hoverTarget }, key: `target:${flow.hoverTarget}` };
    }
    return null;
  }

  function schedule() {
    const flow = getCast();
    const actor = getActor();
    const pick = selector(flow);
    const session = getSession();
    if (
      pick === null ||
      typeof actor !== "string" ||
      actor === "" ||
      !isAnswerable() ||
      typeof session.castPreview !== "function"
    ) {
      clear();
      return;
    }
    const power = flow.option.power;
    const intensity = castPreviewIntensity(flow);
    const nextKey = `${actor}|${power}|${intensity}|${pick.key}`;
    if (nextKey === key) {
      return;
    }
    clear();
    key = nextKey;
    timer = setTimeout(() => {
      timer = null;
      const current = getCast();
      if (
        current === null ||
        current.option.power !== power ||
        castPreviewIntensity(current) !== intensity ||
        getActor() !== actor ||
        key !== nextKey
      ) {
        return;
      }
      getSession().castPreview({
        actor,
        power,
        intensity,
        ...pick.selector,
      });
    }, 80);
  }

  function handle(message) {
    const flow = getCast();
    const actor = getActor();
    if (
      flow === null ||
      typeof message?.actor !== "string" ||
      actor === null ||
      message.actor !== actor ||
      !castPreviewMatches(flow, message)
    ) {
      return;
    }
    setCast(castApplyPreview(flow, message));
    notify();
  }

  return { clear, schedule, handle };
}
