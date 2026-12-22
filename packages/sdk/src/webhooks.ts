import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Verifying what we send you.
 *
 * Every WhatKit webhook carries `X-WhatKit-Signature: t=…,v1=…`, where the
 * signature is HMAC-SHA256 over `"<timestamp>.<raw body>"` under the secret
 * shown once when the endpoint was configured. Two details decide whether
 * this is worth anything:
 *
 * - **Verify the RAW body.** Re-serializing parsed JSON changes bytes —
 *   key order, spacing, number formatting — and the signature covers bytes.
 *   Frameworks that hand you a parsed body have already destroyed the
 *   evidence; read the raw one.
 * - **The timestamp is inside the signed string**, so a captured request
 *   cannot be replayed forever. `toleranceSeconds` is what makes that
 *   true — without a freshness check, the timestamp is decoration.
 */
export interface VerifyOptions {
  /** How old a signature may be. Default five minutes. */
  readonly toleranceSeconds?: number;
  /** Seconds since the epoch. Injectable so tests are not clock-dependent. */
  readonly now?: number;
}

export type VerifyResult =
  | { readonly valid: true }
  | { readonly valid: false; readonly reason: string };

const DEFAULT_TOLERANCE_SECONDS = 300;

export function verifyWebhookSignature(
  rawBody: string,
  signatureHeader: string | null | undefined,
  secret: string,
  options: VerifyOptions = {},
): VerifyResult {
  if (signatureHeader === null || signatureHeader === undefined || signatureHeader === "") {
    return { valid: false, reason: "no signature header" };
  }

  const parts = new Map(
    signatureHeader.split(",").map((part) => {
      // `trim` matters: a proxy that re-emits the header often writes
      // "t=…, v1=…", and reading " v1" as a key name would reject it.
      const [key = "", ...rest] = part.trim().split("=");
      return [key, rest.join("=")] as const;
    }),
  );

  const timestamp = Number(parts.get("t"));
  const presented = parts.get("v1");
  if (!Number.isFinite(timestamp) || presented === undefined || presented === "") {
    return { valid: false, reason: "malformed signature header" };
  }

  const tolerance = options.toleranceSeconds ?? DEFAULT_TOLERANCE_SECONDS;
  const now = options.now ?? Math.floor(Date.now() / 1000);
  if (Math.abs(now - timestamp) > tolerance) {
    return { valid: false, reason: "signature is outside the tolerance window" };
  }

  // For whoever runs `pnpm run mutation`: dropping any "utf8" argument in
  // this function survives, and all of them are EQUIVALENT mutants — Node
  // falls back to utf8 for an unrecognized encoding, including for accented
  // bodies, which was the case worth checking before writing this down.
  // They stay because they state the intent, not because a test sees them.
  const expected = createHmac("sha256", secret)
    .update(`${String(timestamp)}.${rawBody}`, "utf8")
    .digest("hex");

  // Length first: timingSafeEqual throws on a mismatch, and comparing
  // lengths with === leaks nothing an attacker cannot already see.
  if (presented.length !== expected.length) {
    return { valid: false, reason: "signature does not match" };
  }
  // Constant time, because a fast "no" tells an attacker which prefix was
  // right and turns forgery into sixty-four cheap questions.
  if (!timingSafeEqual(Buffer.from(presented, "utf8"), Buffer.from(expected, "utf8"))) {
    return { valid: false, reason: "signature does not match" };
  }

  return { valid: true };
}

/** The envelope every WhatKit webhook delivers. */
export interface WhatKitEvent {
  /**
   * Stable across our retries: dedupe on it. A message, status or template
   * notification Meta sends twice keeps its id too; number and account
   * notifications carry no identity from Meta, so a repeat gets a new one.
   */
  readonly id: string;
  readonly type: WhatKitEventType;
  readonly created_at: string;
  readonly channel_id: string;
  readonly data: Record<string, unknown>;
}

/**
 * `webhook.unrecognized` is not an error: it is a notification Meta sent in
 * a shape this version of WhatKit does not model yet, forwarded rather than
 * dropped, with Meta's own payload under `data.value`. Handle it or ignore
 * it, but know that dropping it silently was our alternative and we refused.
 */
export type WhatKitEventType =
  | "message.received"
  | "message.button_reply"
  | "message.audio"
  | "message.sent"
  | "message.delivered"
  | "message.read"
  | "message.failed"
  | "template.status_updated"
  | "template.category_updated"
  | "template.quality_updated"
  | "channel.quality_updated"
  | "channel.account_updated"
  | "approval.answered"
  | "webhook.unrecognized";
