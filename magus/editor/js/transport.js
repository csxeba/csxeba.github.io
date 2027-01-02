import { reportCrash } from '../../src/feedback/crash.js';

export class TransportError extends Error {
  constructor(message, status, body = null) {
    super(message);
    this.name = 'TransportError';
    this.status = status;
    this.body = body;
  }
}

export function createTransport({
  clientId,
  fetchImpl = (...args) => globalThis.fetch(...args),
  WebSocketImpl = globalThis.WebSocket,
  location = globalThis.location,
  timers = globalThis
}) {
  let socket = null;
  let delay = 500;

  async function request(method, url, body) {
    let response;
    try {
      response = await fetchImpl(url, {
        method,
        cache: 'no-store',
        credentials: 'same-origin',
        headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body)
      });
    } catch {
      throw new TransportError('A szerkesztőszerver nem érhető el.', 0);
    }
    let data = null;
    try {
      data = await response.json();
    } catch {
      data = null;
    }
    if (response.status >= 500) reportCrash(data?.error ?? `HTTP ${response.status}`);
    if (!response.ok) throw new TransportError(data?.error ?? `HTTP ${response.status}`, response.status, data);
    if (data === null) throw new TransportError('A szerver hibás választ adott.', response.status);
    return data;
  }

  const query = (params) => new URLSearchParams(params).toString();

  return {
    clientId,
    docs: () => request('GET', '/api/docs'),
    commit: (body) => request('POST', '/api/commit', { ...body, client: clientId }),
    undo: (group) => request('POST', '/api/undo', { group, client: clientId }),
    redo: () => request('POST', '/api/redo', { client: clientId }),
    history: () => request('GET', '/api/history'),
    reference: () => request('GET', '/api/reference'),
    issues: (scope) => request('GET', `/api/issues?${query({ scope })}`),
    flow: (scope) => request('GET', `/api/flow?${query({ scope })}`),
    refs: (scope, kind, id) => request('GET', `/api/refs?${query({ scope, kind, id })}`),
    tool: (name, args) => request('POST', `/api/tools/${encodeURIComponent(name)}`, { arguments: args, client: clientId }),
    connect(onMessage) {
      const open = () => {
        const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
        const current = new WebSocketImpl(`${protocol}//${location.host}/api/ws`);
        socket = current;
        current.onopen = () => {
          delay = 500;
          onMessage({ type: 'open' });
        };
        current.onmessage = (event) => {
          let message;
          try {
            message = JSON.parse(event.data);
          } catch {
            return;
          }
          onMessage(message);
        };
        current.onclose = () => {
          onMessage({ type: 'close' });
          timers.setTimeout(open, delay);
          delay = Math.min(delay * 2, 5000);
        };
      };
      open();
    },
    send(message) {
      if (socket && socket.readyState === 1) socket.send(JSON.stringify(message));
    }
  };
}
