import { PROTOCOL_VERSION } from "./protocol.js";

export const UNEXPECTED_ERROR_REASON =
  "Váratlan hiba történt. A legutóbbi mentésedtől folytathatod.";

export function serverErrorReply() {
  return {
    protocolVersion: PROTOCOL_VERSION,
    type: "server_error",
    reason: UNEXPECTED_ERROR_REASON,
  };
}

export function engineReply(run) {
  try {
    return run();
  } catch {
    return JSON.stringify([serverErrorReply()]);
  }
}
