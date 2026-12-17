import { MAX_ZOOM, MIN_ZOOM, zoomGaugeRatio, zoomPercent } from "./camera-model.js";

export function createZoomGauge(root, fill, label) {
  root.setAttribute("aria-valuemin", String(Math.round(MIN_ZOOM * 100)));
  root.setAttribute("aria-valuemax", String(Math.round(MAX_ZOOM * 100)));
  let lastPercent = null;

  function update(zoom) {
    const percent = zoomPercent(zoom);
    if (percent === lastPercent) {
      return;
    }
    lastPercent = percent;
    fill.style.height = `${(zoomGaugeRatio(zoom) * 100).toFixed(1)}%`;
    label.textContent = `${percent}%`;
    root.setAttribute("aria-valuenow", String(percent));
    root.setAttribute("aria-valuetext", `${percent}%`);
  }

  return { update };
}
