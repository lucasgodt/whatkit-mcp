import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { verifyWebhookSignature } from "../../src/webhooks.js";

/**
 * The most security-sensitive twenty lines in this package: it is what
 * stands between a tenant's handler and anyone who knows their URL.
 */
const SECRET = "whsec_test_secret";
const NOW = 1787054400;
const BODY = '{"id":"evt_1","type":"message.received"}';

function sign(body: string, secret = SECRET, timestamp = NOW): string {
  const digest = createHmac("sha256", secret)
    .update(`${String(timestamp)}.${body}`, "utf8")
    .digest("hex");
  return `t=${String(timestamp)},v1=${digest}`;
}

describe("verifyWebhookSignature", () => {
  it("accepts a signature we really produced", () => {
    expect(verifyWebhookSignature(BODY, sign(BODY), SECRET, { now: NOW })).toEqual({ valid: true });
  });

  it("refuses a body that changed by one byte", () => {
    const header = sign(BODY);
    const tampered = BODY.replace("message.received", "message.deleted");

    expect(verifyWebhookSignature(tampered, header, SECRET, { now: NOW })).toEqual({
      valid: false,
      reason: "signature does not match",
    });
  });

  it("refuses a signature made with another secret", () => {
    const header = sign(BODY, "whsec_someone_elses");

    expect(verifyWebhookSignature(BODY, header, SECRET, { now: NOW }).valid).toBe(false);
  });

  it("refuses a replay from outside the tolerance window, in either direction", () => {
    const old = sign(BODY, SECRET, NOW - 3600);
    expect(verifyWebhookSignature(BODY, old, SECRET, { now: NOW })).toEqual({
      valid: false,
      reason: "signature is outside the tolerance window",
    });

    // A clock ahead of ours is as suspicious as one behind it.
    const future = sign(BODY, SECRET, NOW + 3600);
    expect(verifyWebhookSignature(BODY, future, SECRET, { now: NOW }).valid).toBe(false);
  });

  it("accepts what is inside the window, boundary included, and honours a widened one", () => {
    const old = sign(BODY, SECRET, NOW - 299);
    expect(verifyWebhookSignature(BODY, old, SECRET, { now: NOW }).valid).toBe(true);

    // Exactly at the tolerance is inside it. Off by one here quietly
    // shortens every tenant's window by a second.
    const edge = sign(BODY, SECRET, NOW - 300);
    expect(verifyWebhookSignature(BODY, edge, SECRET, { now: NOW }).valid).toBe(true);
    const past = sign(BODY, SECRET, NOW - 301);
    expect(verifyWebhookSignature(BODY, past, SECRET, { now: NOW }).valid).toBe(false);

    const older = sign(BODY, SECRET, NOW - 3600);
    expect(
      verifyWebhookSignature(BODY, older, SECRET, { now: NOW, toleranceSeconds: 7200 }).valid,
    ).toBe(true);
  });

  it("refuses a header that is missing, empty or malformed, and says which", () => {
    // The reasons are asserted, not just the verdict: each names a distinct
    // branch, and a verdict-only test lets those branches collapse into one.
    const cases: [string | null | undefined, string][] = [
      [null, "no signature header"],
      [undefined, "no signature header"],
      ["", "no signature header"],
      ["nonsense", "malformed signature header"],
      ["v1=abc", "malformed signature header"],
      // A fresh timestamp, so this reaches the signature checks rather than
      // being turned away by the window.
      [`t=${String(NOW)}`, "malformed signature header"],
      [`t=${String(NOW)},v1=`, "malformed signature header"],
      [`t=abc,v1=${"a".repeat(64)}`, "malformed signature header"],
    ];

    for (const [header, reason] of cases) {
      expect(verifyWebhookSignature(BODY, header, SECRET, { now: NOW }), String(header)).toEqual({
        valid: false,
        reason,
      });
    }
  });

  it("refuses a signature of the right length that is simply wrong", () => {
    // Same length as a real digest, so this passes the length check and has
    // to be caught by the comparison itself.
    const header = `t=${String(NOW)},v1=${"a".repeat(64)}`;

    expect(verifyWebhookSignature(BODY, header, SECRET, { now: NOW })).toEqual({
      valid: false,
      reason: "signature does not match",
    });
  });

  it("refuses a truncated signature without throwing", () => {
    // timingSafeEqual throws on differing lengths; the length check exists
    // so a short signature is a "no", not a 500 in the tenant's handler.
    const header = `t=${String(NOW)},v1=abc`;

    expect(() => verifyWebhookSignature(BODY, header, SECRET, { now: NOW })).not.toThrow();
    // Same answer as a wrong signature of the right length: a caller must
    // not be able to learn the digest's length from the refusal.
    expect(verifyWebhookSignature(BODY, header, SECRET, { now: NOW })).toEqual({
      valid: false,
      reason: "signature does not match",
    });
  });

  it("ignores whitespace and extra parts a proxy may have added", () => {
    // The space before `v1` is the point: a header re-emitted by a proxy
    // often comes back as "t=…, v1=…", and reading " v1" as a key name
    // would reject every one of them.
    const spaced = sign(BODY).replace(",", ", ");
    expect(verifyWebhookSignature(BODY, spaced, SECRET, { now: NOW }).valid).toBe(true);

    const withExtras = `${sign(BODY)}, v0=legacy`;
    expect(verifyWebhookSignature(BODY, withExtras, SECRET, { now: NOW }).valid).toBe(true);
  });

  it("signs bytes, not characters: an accented body verifies", () => {
    // Portuguese is the first language on this platform. A body read as
    // latin1 anywhere in the chain produces a different digest for the
    // same text, and the tenant sees a signature failure they cannot debug.
    const accented = '{"text":"olá, seu pedido saiu para entrega 🚚"}';

    expect(verifyWebhookSignature(accented, sign(accented), SECRET, { now: NOW })).toEqual({
      valid: true,
    });
  });

  it("verifies the exact bytes, so a re-serialized body fails", () => {
    // The mistake this test exists to name: JSON.parse then JSON.stringify
    // produces different bytes, and the signature covers bytes.
    const spaced = '{ "id": "evt_1", "type": "message.received" }';
    const header = sign(spaced);

    expect(verifyWebhookSignature(spaced, header, SECRET, { now: NOW }).valid).toBe(true);
    expect(
      verifyWebhookSignature(JSON.stringify(JSON.parse(spaced)), header, SECRET, { now: NOW })
        .valid,
    ).toBe(false);
  });

  it("uses the wall clock when no time is given", () => {
    const fresh = sign(BODY, SECRET, Math.floor(Date.now() / 1000));
    expect(verifyWebhookSignature(BODY, fresh, SECRET).valid).toBe(true);
  });
});
