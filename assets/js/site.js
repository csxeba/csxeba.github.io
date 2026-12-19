if (!Object.hasOwn(HTMLElement.prototype, "popover")) {
  import("https://unpkg.com/@oddbird/popover-polyfill@latest/dist/popover.min.js");
}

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

(function initContactForm() {
  const form = document.getElementById("ws-contact-form");
  const statusEl = document.getElementById("ws-form-status");
  if (!form || !statusEl) return;

  const fields = Array.from(form.querySelectorAll("input[required], textarea[required]"));
  const submitBtn = form.querySelector('button[type="submit"]');
  const dirty = new WeakSet();

  function linkError(el, shown) {
    const errorId = el.dataset.error;
    if (!errorId) return;
    const ids = (el.getAttribute("aria-describedby") || "")
      .split(/\s+/)
      .filter((id) => id && id !== errorId);
    if (shown) ids.push(errorId);
    if (ids.length) {
      el.setAttribute("aria-describedby", ids.join(" "));
    } else {
      el.removeAttribute("aria-describedby");
    }
  }

  function validateField(el, force) {
    const value = el.value.trim();
    const isValid = el.type === "email"
      ? value.length > 0 && el.checkValidity() && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)
      : value.length > 0 && el.checkValidity();
    const shouldShow = !isValid && (force || dirty.has(el));
    el.classList.toggle("user-invalid-fallback", shouldShow);
    el.setAttribute("aria-invalid", shouldShow ? "true" : "false");
    linkError(el, shouldShow);
    return isValid;
  }

  for (const field of fields) {
    field.addEventListener("blur", () => {
      if (field.value.trim().length > 0 || dirty.has(field)) {
        dirty.add(field);
        validateField(field, true);
      }
    });
    field.addEventListener("input", () => {
      if (dirty.has(field)) {
        validateField(field, true);
      }
    });
  }

  function buildPlainText(payload) {
    return [
      `Name: ${payload.name}`,
      `Email: ${payload.email}`,
      `Format: ${payload.track}`,
      "",
      payload.message,
    ].join("\n");
  }

  function buildMailtoHref(payload) {
    const email = form.dataset.email || "";
    const subject = `${form.dataset.subject || "Workshop"} — ${payload.name}`;
    const body = buildPlainText(payload);
    return `mailto:${email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  }

  function renderStatus(message, kind, payload) {
    statusEl.hidden = false;
    statusEl.className = `ws-form-status${kind ? ` is-${kind}` : ""}`;
    statusEl.textContent = "";

    const msg = document.createElement("p");
    msg.style.margin = "0";
    msg.textContent = message;
    statusEl.appendChild(msg);

    if (payload) {
      const actions = document.createElement("div");
      actions.className = "ws-status-actions";

      const mailLink = document.createElement("a");
      mailLink.className = "ws-status-btn";
      mailLink.href = buildMailtoHref(payload);
      mailLink.textContent = form.dataset.labelMail || "Open in email app";

      const copyBtn = document.createElement("button");
      copyBtn.type = "button";
      copyBtn.className = "ws-status-btn";
      copyBtn.textContent = form.dataset.labelCopy || "Copy message";
      copyBtn.addEventListener("click", async () => {
        try {
          await navigator.clipboard.writeText(buildPlainText(payload));
          copyBtn.textContent = form.dataset.labelCopied || "Copied";
        } catch {}
      });

      actions.appendChild(mailLink);
      actions.appendChild(copyBtn);
      statusEl.appendChild(actions);
    }
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();

    const honeypot = form.querySelector('input[name="website"]');
    if (honeypot && honeypot.value.trim() !== "") {
      return;
    }

    let firstInvalid = null;
    for (const field of fields) {
      dirty.add(field);
      const ok = validateField(field, true);
      if (!ok && !firstInvalid) {
        firstInvalid = field;
      }
    }

    if (firstInvalid) {
      firstInvalid.focus();
      return;
    }

    const data = new FormData(form);
    const payload = {
      name: String(data.get("name") || "").trim(),
      email: String(data.get("email") || "").trim(),
      track: String(data.get("track") || "").trim(),
      message: String(data.get("message") || "").trim(),
    };

    const endpoint = (form.dataset.endpoint || "").trim();
    if (!endpoint) {
      renderStatus(form.dataset.msgPreview || "Ready to send.", "ok", payload);
      return;
    }

    if (submitBtn) submitBtn.disabled = true;
    renderStatus(form.dataset.msgSending || "Sending...", "", null);

    try {
      const isAppsScript = endpoint.includes("script.google.com/macros/");
      const isFormSubmit = endpoint.includes("formsubmit.co/");
      const bodyPayload = isFormSubmit
        ? {
            name: payload.name,
            email: payload.email,
            _replyto: payload.email,
            _subject: `${form.dataset.subject || "Workshop"} — ${payload.name}`,
            _template: "table",
            _captcha: "false",
            _honey: "",
            track: payload.track,
            message: payload.message,
          }
        : payload;

      if (isAppsScript) {
        await fetch(endpoint, {
          method: "POST",
          mode: "no-cors",
          headers: { "Content-Type": "text/plain;charset=utf-8" },
          body: JSON.stringify(bodyPayload),
        });
      } else {
        const response = await fetch(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json", Accept: "application/json" },
          body: JSON.stringify(bodyPayload),
        });
        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }
        if (isFormSubmit) {
          const result = await response.json();
          if (result.success !== true && result.success !== "true") {
            throw new Error(result.message || "Submission failed");
          }
        }
      }

      form.reset();
      for (const field of fields) {
        dirty.delete(field);
        field.classList.remove("user-invalid-fallback");
        field.setAttribute("aria-invalid", "false");
        linkError(field, false);
      }
      renderStatus(form.dataset.msgSent || "Sent.", "ok", null);
    } catch {
      renderStatus(form.dataset.msgError || "Could not send.", "error", payload);
    } finally {
      if (submitBtn) submitBtn.disabled = false;
    }
  });
})();
