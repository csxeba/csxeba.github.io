import { renderCampaignMenu } from "./campaign-menu-view.js";
import { campaignTitle, chronicleImportValues, deleteEntryTitle } from "./campaign-menu-model.js";
import {
  deleteCampaign,
  deletePack,
  downloadChronicle,
  exportCampaignBytes,
  importChronicle,
  postCommunityPackage,
} from "./campaign-actions.js";
import { downloadBlob, loadChronicleEntries } from "./chronicle-store.js";
import {
  deleteStaticEntry,
  fileToBase64,
  importStaticPack,
  restoreStaticPacks,
} from "./community-packs.js";

export function createCampaignMenuController(host) {
  let campaignList = [];
  let chronicleList = [];
  let chosenChronicles = {};
  let communityStatusText = "";
  let communityStatusError = false;
  let campaignsLoading = false;
  let selectedCampaignId = null;
  let restored = false;

  const staticMode = () => host.isStatic();

  function render(visible = true) {
    renderCampaignMenu(host.elements, {
      campaigns: campaignList,
      chronicles: chronicleList,
      selectedId: selectedCampaignId,
      chosen: chosenChronicles,
      isStatic: staticMode(),
      missionMode: visible,
      communityStatus: communityStatusText,
      communityError: communityStatusError,
      onToggle: (id) => {
        host.sound?.play?.("ui_click");
        selectedCampaignId = selectedCampaignId === id ? null : id;
        render(host.missionModeSelected());
      },
      onSelectChronicle: (entryId, campaign, value) => {
        chosenChronicles = {
          ...chosenChronicles,
          [entryId]: { ...(chosenChronicles[entryId] ?? {}), [campaign]: value },
        };
        render(host.missionModeSelected());
      },
      onStart: (entry, heroId) => host.onStart(entry, heroId),
      onStartDraft: (entry) => host.onStartDraft(entry),
      onExport: (id) => exportEntry(id),
      onDelete: (entry) => deleteEntry(entry),
      onChronicleDownload: (chronicle) => downloadChronicleEntry(chronicle),
      latestSave: (id) => host.latestSave(id),
      onResume: (save) => host.onResume(save),
    });
  }

  async function restorePacks() {
    if (!staticMode() || restored) {
      return { restored: [], failed: [] };
    }
    restored = true;
    if (typeof host.packStore !== "function" || host.packStore() === null) {
      return { restored: [], failed: [] };
    }
    const engine = host.engine();
    if (engine === null) {
      return { restored: [], failed: [] };
    }
    const result = await restoreStaticPacks({ engine, store: host.packStore() });
    if (result.failed.length > 0) {
      communityStatusText = `Néhány korábbi csomag nem tölthető be: ${result.failed
        .map((item) => item.record?.title ?? item.record?.id ?? "")
        .filter(Boolean)
        .join(", ")}`;
      communityStatusError = true;
    }
    return result;
  }

  async function loadCampaignList() {
    if (campaignList.length > 0) {
      render(host.missionModeSelected());
      return;
    }
    if (campaignsLoading) {
      return;
    }
    campaignsLoading = true;
    try {
      let data;
      if (staticMode()) {
        const engine = host.engine();
        if (engine === null) {
          throw new Error("A játékmotor nem érhető el.");
        }
        data = await engine.campaigns();
      } else {
        const response = await fetch("/api/campaigns", { cache: "no-store" });
        if (!response.ok) {
          throw new Error(`A kampányok listáját nem sikerült betölteni (${response.status}).`);
        }
        data = await response.json();
      }
      if (!Array.isArray(data)) {
        throw new Error("A kampányok listája hibás formátumú.");
      }
      campaignList = data;
      render(host.missionModeSelected());
    } catch (error) {
      campaignList = [];
      render(host.missionModeSelected());
      host.setMissionStatus?.(error.message, true);
    } finally {
      campaignsLoading = false;
    }
  }

  async function loadChronicleList() {
    chronicleList = await loadChronicleEntries(staticMode(), host.storage());
    render(host.missionModeSelected());
  }

  async function loadAll() {
    if (staticMode()) {
      await restorePacks();
    }
    await Promise.all([loadCampaignList(), loadChronicleList()]);
  }

  function campaigns() {
    return campaignList;
  }

  function chronicles() {
    return chronicleList;
  }

  function chronicleValues(entry) {
    return chronicleImportValues(
      entry,
      chosenChronicles[entry?.id] ?? {},
      chronicleList,
      staticMode(),
    );
  }

  function addChronicle(chronicle) {
    const id = `${chronicle.campaign}-${chronicle.ending}`;
    if (!chronicleList.some((item) => item.id === id)) {
      chronicleList = [...chronicleList, { ...chronicle, id, source: "local" }];
    }
  }

  async function exportEntry(campaignId) {
    const entry = campaignList.find((item) => item?.id === campaignId);
    try {
      const result = await exportCampaignBytes(campaignId, {
        isStatic: staticMode(),
        version: entry?.version,
        engine: host.engine(),
      });
      downloadBlob(result.blob, result.filename);
    } catch (error) {
      host.setMissionStatus?.(
        error instanceof Error ? error.message : "Az export nem sikerült.",
        true,
      );
    }
  }

  function deleteEntry(entry) {
    const title = deleteEntryTitle(entry);
    const isPack = Boolean(entry?.pack);
    host.showConfirmDialog({
      titleText: isPack ? "Kampánycsomag törlése" : "Kampány törlése",
      questionText: isPack
        ? `Biztosan törlöd ezt a kampánycsomagot: ${title}? A csomag minden kampánya törlődik.`
        : `Biztosan törlöd ezt a kampányt: ${title}?`,
      confirmText: "Törlés",
      cancelText: "Mégse",
      onConfirm: () => {
        void (async () => {
          try {
            if (staticMode()) {
              await deleteStaticEntry({ engine: host.engine(), store: host.packStore(), entry });
            } else if (isPack) {
              await deletePack(entry.pack.id);
            } else {
              await deleteCampaign(entry.id);
            }
            communityStatusText = `Törölve: ${title}`;
            communityStatusError = false;
            campaignList = [];
            selectedCampaignId = null;
            await loadCampaignList();
          } catch (error) {
            communityStatusText =
              error instanceof Error ? error.message : "A törlés nem sikerült.";
            communityStatusError = true;
            render(host.missionModeSelected());
          }
        })();
      },
      onCancel: () => {},
    });
  }

  async function downloadChronicleEntry(chronicle) {
    try {
      await downloadChronicle(chronicle);
    } catch (error) {
      host.setMissionStatus?.(
        error instanceof Error ? error.message : "A krónika letöltése nem sikerült.",
        true,
      );
    }
  }

  async function importCommunityFile(file, confirm = false) {
    communityStatusText = "Csomag importálása…";
    communityStatusError = false;
    render(host.missionModeSelected());
    try {
      let result;
      if (staticMode()) {
        const encoded = await fileToBase64(file);
        result = await importStaticPack({
          engine: host.engine(),
          store: host.packStore(),
          encoded,
          confirm,
        });
      } else {
        result = await postCommunityPackage(file, confirm);
      }
      if (result.status === "confirm") {
        communityStatusText = "";
        render(host.missionModeSelected());
        host.showConfirmDialog({
          titleText: "Kampány lecserélése",
          questionText: result.body?.error ?? "Már van ilyen kampány. Lecseréled?",
          confirmText: "Lecserélem",
          cancelText: "Mégse",
          onConfirm: () => {
            void importCommunityFile(file, true);
          },
          onCancel: () => {},
        });
        return;
      }
      const body = result.body;
      communityStatusText = `Telepítve: ${body?.title ?? body?.imported ?? "kampány"}${
        body?.version ? ` (${body.version})` : ""
      }`;
      communityStatusError = false;
      campaignList = [];
      selectedCampaignId = null;
      await loadCampaignList();
      await loadChronicleList();
    } catch (error) {
      communityStatusText =
        error instanceof Error ? error.message : "Az import nem sikerült.";
      communityStatusError = true;
      render(host.missionModeSelected());
    }
  }

  async function importChronicleFile(file) {
    try {
      await importChronicle(file, staticMode(), host.storage());
      await loadChronicleList();
    } catch (error) {
      host.setMissionStatus?.(
        error instanceof Error ? error.message : "A krónika betöltése nem sikerült.",
        true,
      );
    }
  }

  function installControls() {
    if (host.elements.communityImportButton !== null && host.elements.communityImportInput !== null) {
      host.elements.communityImportButton.addEventListener("click", () => {
        host.sound?.play?.("ui_click");
        host.elements.communityImportInput.click();
      });
      host.elements.communityImportInput.addEventListener("change", () => {
        const file = host.elements.communityImportInput.files?.[0];
        host.elements.communityImportInput.value = "";
        if (file) {
          void importCommunityFile(file, false);
        }
      });
    }
    if (host.elements.chronicleLoadInput !== null) {
      host.elements.chronicleLoadInput.addEventListener("change", () => {
        const file = host.elements.chronicleLoadInput.files?.[0];
        host.elements.chronicleLoadInput.value = "";
        if (file) {
          void importChronicleFile(file);
        }
      });
    }
  }

  return {
    render,
    restorePacks,
    loadCampaignList,
    loadChronicleList,
    loadAll,
    campaigns,
    chronicles,
    chronicleValues,
    addChronicle,
    exportEntry,
    deleteEntry,
    downloadChronicleEntry,
    importCommunityFile,
    importChronicleFile,
    installControls,
  };
}

export function campaignTitleIn(list, id) {
  return campaignTitle(list, id);
}
