let cached = null;

export async function loadStaticConfig({
  fetchImpl = (...args) => globalThis.fetch(...args),
  baseUrl = globalThis.document?.baseURI
} = {}) {
  if (cached !== null) return cached;
  try {
    const response = await fetchImpl(new URL('../static.json', baseUrl), { cache: 'no-store' });
    if (!response.ok) {
      cached = { available: false, communityHubUrl: null, bugReportUrl: null, editorPackUrl: null };
      return cached;
    }
    const data = await response.json();
    const hub = typeof data?.community_hub_url === 'string' && data.community_hub_url.trim() !== ''
      ? data.community_hub_url.trim()
      : null;
    const pack = typeof data?.editor_pack_url === 'string' && data.editor_pack_url.trim() !== ''
      ? data.editor_pack_url.trim()
      : null;
    cached = {
      available: true,
      communityHubUrl: hub,
      bugReportUrl: typeof data?.bug_report_url === 'string' ? data.bug_report_url : null,
      editorPackUrl: pack
    };
    return cached;
  } catch {
    cached = { available: false, communityHubUrl: null, bugReportUrl: null, editorPackUrl: null };
    return cached;
  }
}

export function resetStaticConfigCache() {
  cached = null;
}
