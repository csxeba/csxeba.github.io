export const LOCK_PREFIX = 'magus-editor-project:';

export function lockName(projectId) {
  return `${LOCK_PREFIX}${projectId}`;
}

function webLock(projectId, locks) {
  let releaseHold = null;
  const acquired = new Promise((resolve) => {
    Promise.resolve(
      locks.request(lockName(projectId), { ifAvailable: true }, async (lock) => {
        if (!lock) {
          resolve(false);
          return false;
        }
        resolve(true);
        await new Promise((done) => {
          releaseHold = done;
        });
        return true;
      }),
    ).catch(() => resolve(false));
  });
  return acquired.then((ok) => ({
    acquired: ok,
    release() {
      releaseHold?.();
      releaseHold = null;
    },
  }));
}

function channelLock(projectId, factory, tabId, waitMs) {
  const channel = factory(lockName(projectId));
  const holders = new Set();
  let holding = false;
  let released = false;
  const acquired = new Promise((resolve) => {
    let settled = false;
    const finish = (value) => {
      if (settled) return;
      settled = true;
      resolve(value);
    };
    channel.onmessage = (event) => {
      const data = event?.data ?? event;
      if (!data || data.tabId === tabId) return;
      if (data.type === 'taken' && !settled) holders.add(data.tabId);
      if (data.type === 'claim' && holding && !released) {
        channel.postMessage({ type: 'taken', tabId });
      }
    };
    try {
      channel.postMessage({ type: 'claim', tabId });
    } catch {
      finish(true);
      return;
    }
    setTimeout(() => {
      if (holders.size === 0) {
        holding = true;
        finish(true);
      } else {
        channel.close?.();
        finish(false);
      }
    }, waitMs);
  });
  return acquired.then((ok) => ({
    acquired: ok,
    release() {
      if (!ok || released) return;
      released = true;
      holding = false;
      try {
        channel.postMessage({ type: 'release', tabId });
        channel.close?.();
      } catch {
        return;
      }
    },
  }));
}

export async function acquireProjectLock(projectId, {
  locks = globalThis.navigator?.locks,
  channelFactory = typeof globalThis.BroadcastChannel === 'function'
    ? (name) => new BroadcastChannel(name)
    : null,
  tabId = globalThis.crypto?.randomUUID?.() ?? String(Math.random()),
  waitMs = 160
} = {}) {
  if (locks && typeof locks.request === 'function') {
    return webLock(projectId, locks);
  }
  if (typeof channelFactory === 'function') {
    return channelLock(projectId, channelFactory, tabId, waitMs);
  }
  return { acquired: true, release() {} };
}
