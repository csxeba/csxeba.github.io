export function hubPackUrl(hubUrl) {
  const base = String(hubUrl ?? '').replace(/\/+$/, '');
  if (base === '') throw new Error('Nincs beállítva közösségi tár cím.');
  return `${base}/api/packs`;
}

export function normalizePublishResponse(body) {
  const status = typeof body?.status === 'string' ? body.status : body?.published === true ? 'published' : 'pending';
  const message =
    typeof body?.message === 'string' && body.message !== ''
      ? body.message
      : status === 'published'
        ? 'A csomag megjelent a közösségi tárban.'
        : 'A csomag beküldve, jóváhagyásra vár.';
  const token =
    typeof body?.edit_token === 'string' && body.edit_token !== ''
      ? body.edit_token
      : typeof body?.editToken === 'string' && body.editToken !== ''
        ? body.editToken
        : null;
  return { status: status === 'published' ? 'published' : 'pending', message, editToken: token };
}

export async function publishPack({
  hubUrl,
  bytes,
  filename = 'csomag.maguspack',
  nick = '',
  acceptLicense = false,
  editToken = null,
  fetchImpl = (...args) => globalThis.fetch(...args)
}) {
  if (!acceptLicense) throw new Error('A közzétételhez el kell fogadnod a jogi nyilatkozatot.');
  const name = String(nick ?? '').trim();
  if (name.length > 64) throw new Error('A becenév legfeljebb 64 karakter lehet.');
  const url = new URL(hubPackUrl(hubUrl));
  url.searchParams.set('nick', name);
  url.searchParams.set('accept_license', 'true');
  const headers = { 'Content-Type': 'application/zip' };
  if (typeof editToken === 'string' && editToken !== '') headers['X-Edit-Token'] = editToken;
  let response;
  try {
    response = await fetchImpl(url.toString(), {
      method: 'POST',
      headers,
      body: bytes,
      cache: 'no-store'
    });
  } catch {
    throw new Error('A közösségi tár nem érhető el.');
  }
  const body = await response.json().catch(() => null);
  if (!response.ok) {
    const detail =
      typeof body?.error === 'string'
        ? body.error
        : typeof body?.detail === 'string'
          ? body.detail
          : `A közzététel nem sikerült (${response.status}).`;
    throw new Error(detail);
  }
  return normalizePublishResponse(body);
}
