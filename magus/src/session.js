import { PROTOCOL_VERSION, checkFightResponse, validate } from "./protocol.js";

const SHOWN_ERRORS = 3;

async function fetchJson(url) {
  const response = await fetch(url, { cache: "no-store" });
  if (!response.ok) {
    throw new Error(`A protokollséma betöltése nem sikerült (${response.status}).`);
  }
  return response.json();
}

export async function loadSchemas(baseUrl = "./protocol") {
  const [session, fight] = await Promise.all([
    fetchJson(`${baseUrl}/session-messages.schema.json`),
    fetchJson(`${baseUrl}/fight-response.schema.json`),
  ]);
  return { session, fight };
}

function schemaRegistry(schemas) {
  return {
    "session-messages.schema.json": schemas.session,
    "fight-response.schema.json": schemas.fight,
  };
}

export function createSession(transport, providedSchemas) {
  const handlers = new Map();
  let schemas = providedSchemas ?? null;
  let pending = [];
  let loading = null;

  function emit(type, payload) {
    const registered = handlers.get(type);
    if (registered === undefined) {
      return;
    }
    for (const handler of registered) {
      handler(payload);
    }
  }

  function fail(reason) {
    emit("error", new Error(reason));
  }

  function handle(raw) {
    let message = raw;
    if (typeof raw === "string") {
      try {
        message = JSON.parse(raw);
      } catch {
        fail("A munkamenet üzenete érvénytelen JSON.");
        return;
      }
    }
    if (typeof message !== "object" || message === null || Array.isArray(message)) {
      fail("A munkamenet üzenete nem objektum.");
      return;
    }
    if (message.protocolVersion !== PROTOCOL_VERSION) {
      const shown =
        typeof message.protocolVersion === "string" ? message.protocolVersion : "nincs megadva";
      fail(`Nem támogatott protokollverzió: ${shown} (a kliens a ${PROTOCOL_VERSION} verziót ismeri).`);
      return;
    }
    const errors = validate(schemas.session, message, schemaRegistry(schemas));
    if (errors.length > 0) {
      const rest =
        errors.length > SHOWN_ERRORS
          ? ` (és további ${errors.length - SHOWN_ERRORS} hiba)`
          : "";
      fail(
        `A munkamenet üzenete nem felel meg a protokollsémának: ${errors
          .slice(0, SHOWN_ERRORS)
          .join("; ")}${rest}.`,
      );
      return;
    }
    if (message.type === "end") {
      try {
        checkFightResponse(schemas.fight, message.fight);
      } catch (error) {
        fail(error.message);
        return;
      }
    }
    emit(message.type, message);
  }

  function receive(raw) {
    if (schemas === null) {
      pending.push(raw);
      if (loading === null) {
        loading = loadSchemas().then(
          (loaded) => {
            schemas = loaded;
            const queue = pending;
            pending = [];
            for (const item of queue) {
              handle(item);
            }
          },
          (error) => {
            pending = [];
            loading = null;
            fail(error.message);
          },
        );
      }
      return;
    }
    handle(raw);
  }

  transport.onMessage(receive);
  transport.onClose?.(() => {
    emit("disconnect", new Error("A harci szerver kapcsolata lezárult."));
    fail("A harci szerver kapcsolata lezárult.");
  });
  transport.onError?.(() => {
    emit("disconnect", new Error("A harci szerver kapcsolata megszakadt."));
    fail("A harci szerver kapcsolata megszakadt.");
  });

  return {
    start({ scene, seed, playerSide }) {
      const message = { protocolVersion: PROTOCOL_VERSION, type: "start", scene, seed };
      if (playerSide !== undefined) {
        message.player_side = playerSide;
      }
      transport.send(message);
    },
    decide(requestId, intent) {
      transport.send({
        protocolVersion: PROTOCOL_VERSION,
        type: "decide",
        request_id: requestId,
        intent,
      });
    },
    selectActor(requestId, actor) {
      transport.send({
        protocolVersion: PROTOCOL_VERSION,
        type: "select_actor",
        request_id: requestId,
        actor,
      });
    },
    abort() {
      transport.send({ protocolVersion: PROTOCOL_VERSION, type: "abort" });
    },
    missionStart({ mission, party, scout, seed }) {
      transport.send({
        protocolVersion: PROTOCOL_VERSION,
        type: "mission_start",
        mission,
        party,
        scout,
        seed,
      });
    },
    briefingAccept() {
      transport.send({ protocolVersion: PROTOCOL_VERSION, type: "briefing_accept" });
    },
    hintAck(requestId) {
      transport.send({
        protocolVersion: PROTOCOL_VERSION,
        type: "hint_ack",
        request_id: requestId,
      });
    },
    exploreDecide(requestId, intent) {
      transport.send({
        protocolVersion: PROTOCOL_VERSION,
        type: "explore_decide",
        request_id: requestId,
        intent,
      });
    },
    exploreDrink(requestId, actor, tier) {
      transport.send({
        protocolVersion: PROTOCOL_VERSION,
        type: "explore_drink",
        request_id: requestId,
        actor,
        tier,
      });
    },
    dialogueChoose(choice) {
      transport.send({ protocolVersion: PROTOCOL_VERSION, type: "dialogue_choose", choice });
    },
    missionAbort() {
      transport.send({ protocolVersion: PROTOCOL_VERSION, type: "mission_abort" });
    },
    guideEvent(event) {
      transport.send({ protocolVersion: PROTOCOL_VERSION, type: "guide_event", event });
    },
    on(type, handler) {
      if (!handlers.has(type)) {
        handlers.set(type, new Set());
      }
      handlers.get(type).add(handler);
      return () => {
        const registered = handlers.get(type);
        if (registered !== undefined) {
          registered.delete(handler);
        }
      };
    },
  };
}

export function webSocketUrl() {
  const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
  return `${protocol}//${window.location.host}/api/ws`;
}

export function webSocketTransport(url) {
  const socket = new WebSocket(url);
  const queue = [];
  const closeHandlers = [];
  const errorHandlers = [];
  let closed = false;
  socket.addEventListener("open", () => {
    for (const message of queue.splice(0)) {
      socket.send(JSON.stringify(message));
    }
  });
  socket.addEventListener("close", () => {
    if (closed) {
      return;
    }
    for (const handler of closeHandlers) {
      handler();
    }
  });
  socket.addEventListener("error", () => {
    if (closed) {
      return;
    }
    for (const handler of errorHandlers) {
      handler();
    }
  });
  return {
    send(message) {
      if (socket.readyState === WebSocket.OPEN) {
        socket.send(JSON.stringify(message));
      } else {
        queue.push(message);
      }
    },
    onMessage(handler) {
      socket.addEventListener("message", (event) => {
        handler(event.data);
      });
    },
    onClose(handler) {
      closeHandlers.push(handler);
    },
    onError(handler) {
      errorHandlers.push(handler);
    },
    close() {
      closed = true;
      queue.length = 0;
      socket.close();
    },
  };
}
