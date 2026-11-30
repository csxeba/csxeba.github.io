// Feature-detect native Popover API and load polyfill only when missing
if (!Object.hasOwn(HTMLElement.prototype, "popover")) {
  import("https://unpkg.com/@oddbird/popover-polyfill@latest/dist/popover.min.js");
}

// Two-state color-scheme toggle synced with <meta name="color-scheme">
(function initThemeToggle() {
  const meta = document.querySelector('meta[name="color-scheme"]');
  const toggleBtn = document.getElementById("theme-toggle");
  if (!meta || !toggleBtn) return;

  const darkQuery = window.matchMedia("(prefers-color-scheme: dark)");

  function getStoredScheme() {
    try {
      const val = localStorage.getItem("color-scheme");
      return val === "light" || val === "dark" ? val : null;
    } catch {
      return null;
    }
  }

  function applyScheme(stored) {
    meta.content = stored ?? "light dark";
  }

  toggleBtn.addEventListener("click", () => {
    const systemScheme = darkQuery.matches ? "dark" : "light";
    const stored = getStoredScheme();
    const currentRendered = stored ?? systemScheme;
    const target = currentRendered === "dark" ? "light" : "dark";

    let nextStored = null;
    if (target !== systemScheme) {
      nextStored = target;
      try {
        localStorage.setItem("color-scheme", target);
      } catch {}
    } else {
      try {
        localStorage.removeItem("color-scheme");
      } catch {}
    }
    applyScheme(nextStored);
  });

  window.addEventListener("storage", (event) => {
    if (event.key === "color-scheme") {
      applyScheme(getStoredScheme());
    }
  });
})();

// Responsive single-tree site navigation (inline when fits, popover when narrow)
(function initResponsiveNav() {
  const header = document.querySelector(".site-header");
  const inner = header?.querySelector(".header-inner");
  const menu = document.getElementById("site-menu");
  if (!header || !inner || !menu) return;

  let lastCollapsedWidth = 0;

  function updateNavLayout(forceMeasure = false) {
    const isCurrentlyWide = header.classList.contains("is-wide");
    const headerWidth = header.clientWidth;

    if (!isCurrentlyWide && !forceMeasure && headerWidth <= lastCollapsedWidth) {
      return;
    }

    const wasOpen = !isCurrentlyWide && (menu.matches(":popover-open") || menu.classList.contains(":popover-open"));

    header.classList.add("is-measuring");
    header.classList.add("is-wide");
    menu.removeAttribute("popover");

    const fitsInline = inner.scrollWidth <= inner.clientWidth + 1;

    if (fitsInline) {
      lastCollapsedWidth = 0;
    } else {
      header.classList.remove("is-wide");
      menu.setAttribute("popover", "auto");
      lastCollapsedWidth = headerWidth;
      if (wasOpen && typeof menu.showPopover === "function") {
        try {
          menu.showPopover();
        } catch {}
      }
    }

    requestAnimationFrame(() => {
      header.classList.remove("is-measuring");
    });
  }

  const ro = new ResizeObserver(() => updateNavLayout(false));
  ro.observe(header);
  ro.observe(menu);

  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => updateNavLayout(true));
  }
  updateNavLayout(true);
})();
