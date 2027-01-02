import { reportCrash } from "./feedback/crash.js";

export function createBrowserEngine(worker) {
  let nextId = 1;
  let nextSession = 1;
  const pending = new Map();
  const progressHandlers = new Set();
  let active = null;

  function fail(message) {
    reportCrash(message);
    for (const request of pending.values()) {
      request.reject(new Error(message));
    }
    pending.clear();
    if (active === null) {
      return;
    }
    const { errorHandlers, closeHandlers } = active;
    active = null;
    for (const handler of errorHandlers) {
      handler();
    }
    for (const handler of closeHandlers) {
      handler();
    }
  }

  worker.addEventListener("message", (event) => {
    const data = event.data;
    if (data.op === "result") {
      const request = pending.get(data.id);
      if (request === undefined) {
        return;
      }
      pending.delete(data.id);
      request.resolve(data.value);
      return;
    }
    if (data.op === "error") {
      const request = pending.get(data.id);
      if (request === undefined) {
        return;
      }
      pending.delete(data.id);
      request.reject(new Error(data.message));
      return;
    }
    if (data.op === "progress") {
      for (const handler of progressHandlers) {
        handler({ percent: data.percent, stage: data.stage });
      }
      return;
    }
    if (data.op === "message") {
      if (active === null || data.session !== active.session) {
        return;
      }
      for (const handler of active.messageHandlers) {
        handler(data.text);
      }
      return;
    }
    if (data.op === "crash") {
      reportCrash(data.message);
      return;
    }
    if (data.op === "fatal") {
      fail(data.message);
    }
  });

  worker.addEventListener("error", () => {
    fail("A játékmotor váratlanul leállt.");
  });

  function missions() {
    return new Promise((resolve, reject) => {
      const id = nextId;
      nextId += 1;
      pending.set(id, { resolve, reject });
      worker.postMessage({ op: "missions", id });
    });
  }

  function campaigns() {
    return new Promise((resolve, reject) => {
      const id = nextId;
      nextId += 1;
      pending.set(id, { resolve, reject });
      worker.postMessage({ op: "campaigns", id });
    });
  }

  function exportCampaign(campaignId) {
    return new Promise((resolve, reject) => {
      const id = nextId;
      nextId += 1;
      pending.set(id, { resolve, reject });
      worker.postMessage({ op: "export_campaign", id, campaign: campaignId });
    });
  }

  function importPackage(encoded, confirm = false) {
    return new Promise((resolve, reject) => {
      const id = nextId;
      nextId += 1;
      pending.set(id, { resolve, reject });
      worker.postMessage({ op: "import_package", id, package: encoded, confirm: Boolean(confirm) });
    });
  }

  function deleteCampaign(campaignId) {
    return new Promise((resolve, reject) => {
      const id = nextId;
      nextId += 1;
      pending.set(id, { resolve, reject });
      worker.postMessage({ op: "delete_campaign", id, campaign: campaignId });
    });
  }

  function deletePack(packId) {
    return new Promise((resolve, reject) => {
      const id = nextId;
      nextId += 1;
      pending.set(id, { resolve, reject });
      worker.postMessage({ op: "delete_pack", id, pack: packId });
    });
  }

  function installedPackages() {
    return new Promise((resolve, reject) => {
      const id = nextId;
      nextId += 1;
      pending.set(id, { resolve, reject });
      worker.postMessage({ op: "installed_packages", id });
    });
  }

  function loadPreview(encoded) {
    return new Promise((resolve, reject) => {
      const id = nextId;
      nextId += 1;
      pending.set(id, { resolve, reject });
      worker.postMessage({ op: "load_preview", id, package: encoded });
    });
  }

  function warmup() {
    return new Promise((resolve, reject) => {
      const id = nextId;
      nextId += 1;
      pending.set(id, { resolve, reject });
      worker.postMessage({ op: "warmup", id });
    });
  }

  function onProgress(handler) {
    progressHandlers.add(handler);
    return () => {
      progressHandlers.delete(handler);
    };
  }

  function transport() {
    let closed = false;
    const session = nextSession;
    nextSession += 1;
    const state = {
      session,
      messageHandlers: [],
      closeHandlers: [],
      errorHandlers: [],
    };
    active = state;
    return {
      send(message) {
        if (closed) {
          return;
        }
        worker.postMessage({ op: "send", session, text: JSON.stringify(message) });
      },
      onMessage(handler) {
        state.messageHandlers.push(handler);
      },
      onClose(handler) {
        state.closeHandlers.push(handler);
      },
      onError(handler) {
        state.errorHandlers.push(handler);
      },
      close() {
        if (closed) {
          return;
        }
        closed = true;
        worker.postMessage({ op: "close", session });
        state.messageHandlers.length = 0;
        state.closeHandlers.length = 0;
        state.errorHandlers.length = 0;
        if (active === state) {
          active = null;
        }
      },
    };
  }

  return {
    missions,
    campaigns,
    exportCampaign,
    importPackage,
    deleteCampaign,
    deletePack,
    installedPackages,
    loadPreview,
    warmup,
    onProgress,
    transport,
  };
}

let sharedEngine = null;

export function getBrowserEngine() {
  if (sharedEngine === null) {
    sharedEngine = createBrowserEngine(
      new Worker(new URL("./engine-worker.js", import.meta.url), { type: "module" }),
    );
  }
  return sharedEngine;
}
