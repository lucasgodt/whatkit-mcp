import { describe, expect, it, vi } from "vitest";
import { WhatKit } from "../../src/client.js";

/**
 * The transport, against a fetch double. Nothing here reaches the network:
 * a test suite that can call production is a test suite that will.
 */
function stubFetch(answer: { status: number; body?: unknown; text?: string } | (() => never)) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fetch = (async (url: string | URL, init: RequestInit = {}) => {
    calls.push({ url: String(url), init });
    if (typeof answer === "function") return answer();
    const body = answer.text ?? (answer.body === undefined ? "" : JSON.stringify(answer.body));
    return new Response(body, { status: answer.status });
  }) as unknown as typeof globalThis.fetch;
  return { fetch, calls };
}

function client(answer: Parameters<typeof stubFetch>[0], options: Record<string, unknown> = {}) {
  const stub = stubFetch(answer);
  return {
    whatkit: new WhatKit("zk_live_key", { fetch: stub.fetch, ...options }),
    calls: stub.calls,
  };
}

describe("WhatKit", () => {
  it("sends the key as a bearer token and asks for JSON", async () => {
    const { whatkit, calls } = client({ status: 200, body: { data: [] } });

    await whatkit.channels.list();

    const headers = calls[0]?.init.headers as Record<string, string>;
    expect(headers["authorization"]).toBe("Bearer zk_live_key");
    expect(headers["accept"]).toBe("application/json");
    // No body, so no content-type: declaring one on a GET is noise a strict
    // proxy is entitled to reject.
    expect(headers["content-type"]).toBeUndefined();
  });

  it("returns the parsed body with a null error", async () => {
    const { whatkit } = client({ status: 200, body: { data: [{ id: "ch_1" }] } });

    const { data, error } = await whatkit.channels.list();

    expect(error).toBeNull();
    expect(data?.data[0]?.id).toBe("ch_1");
  });

  it("serializes a body, declares its type, and carries the idempotency key", async () => {
    const { whatkit, calls } = client({ status: 202, body: { id: "msg_1", status: "QUEUED" } });

    await whatkit.messages.send(
      { channel_id: "ch_1", to: "+5511999999999", content: { type: "text", body: "oi" } },
      "order-42",
    );

    const [call] = calls;
    expect(call?.init.method).toBe("POST");
    expect(JSON.parse(String(call?.init.body))).toEqual({
      channel_id: "ch_1",
      to: "+5511999999999",
      content: { type: "text", body: "oi" },
    });
    const headers = call?.init.headers as Record<string, string>;
    expect(headers["content-type"]).toBe("application/json");
    expect(headers["Idempotency-Key"]).toBe("order-42");
  });

  it("puts a query parameter on the URL under its wire name", async () => {
    const { whatkit, calls } = client({ status: 200, body: { data: [] } });

    await whatkit.templates.list("ch_1");

    expect(calls[0]?.url).toBe("https://whatkit.dev/v1/templates?channel_id=ch_1");
  });

  it("escapes a path parameter rather than pasting it in", async () => {
    const { whatkit, calls } = client({ status: 200, body: { data: [] } });

    await whatkit.channels.deliveries("ch 1/../admin");

    expect(calls[0]?.url).toBe("https://whatkit.dev/v1/channels/ch%201%2F..%2Fadmin/deliveries");
  });

  it("returns the API's own error code, not one of its own invention", async () => {
    const { whatkit } = client({
      status: 422,
      body: { error: { code: "WEBHOOK_ENDPOINT_INVALID", message: "only https is accepted" } },
    });

    const { data, error } = await whatkit.channels.configureWebhook("ch_1", {
      url: "http://x/y",
    });

    expect(data).toBeNull();
    expect(error).toEqual({
      code: "WEBHOOK_ENDPOINT_INVALID",
      message: "only https is accepted",
      status: 422,
    });
  });

  it("falls back to the status when something between us answered instead", async () => {
    // A gateway's HTML error page is not our error shape, and inventing a
    // code for it would hand the caller one that came from nowhere.
    const { whatkit } = client({ status: 502, text: "<html>Bad Gateway</html>" });

    const { error } = await whatkit.channels.list();

    expect(error?.code).toBe("HTTP_502");
    expect(error?.status).toBe(502);
    expect(error?.message).toContain("502");
  });

  it("reports a network failure as one, with no status to report", async () => {
    const { whatkit } = client(() => {
      throw new Error("getaddrinfo ENOTFOUND whatkit.dev");
    });

    const { data, error } = await whatkit.channels.list();

    expect(data).toBeNull();
    expect(error?.code).toBe("NETWORK_ERROR");
    expect(error?.message).toContain("ENOTFOUND");
    expect(error?.status).toBeUndefined();
  });

  it("honours a base URL override, trailing slash or not", async () => {
    for (const baseUrl of ["http://localhost:3000", "http://localhost:3000/"]) {
      const { whatkit, calls } = client({ status: 200, body: { data: [] } }, { baseUrl });
      await whatkit.channels.list();
      expect(calls[0]?.url).toBe("http://localhost:3000/v1/channels");
    }
  });

  it("treats an empty body as no data rather than failing to parse it", async () => {
    const { whatkit } = client({ status: 200, text: "" });

    const { data, error } = await whatkit.sessions.close();

    expect(error).toBeNull();
    expect(data).toBeNull();
  });

  it("gives up on a request that never answers", async () => {
    const slow = (async (_url: string, init: RequestInit = {}) =>
      new Promise<Response>((_resolve, reject) => {
        init.signal?.addEventListener("abort", () => {
          reject(new Error("This operation was aborted"));
        });
      })) as unknown as typeof globalThis.fetch;

    const whatkit = new WhatKit("zk_live_key", { fetch: slow, timeoutMs: 5 });
    const { error } = await whatkit.channels.list();

    expect(error?.code).toBe("TIMEOUT");
  });

  it("clears its timeout when the answer arrives", async () => {
    // Without this, a finished request leaves a live timer and a CLI that
    // ran one call sits there for thirty seconds before exiting.
    vi.useFakeTimers();
    try {
      const { whatkit } = client({ status: 200, body: { data: [] } });
      await whatkit.channels.list();
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it("reports a 200 that is not JSON as no data rather than crashing", async () => {
    const { whatkit } = client({ status: 200, text: "<html>hello</html>" });

    const { data, error } = await whatkit.channels.list();

    expect(error).toBeNull();
    expect(data).toBeNull();
  });

  it("survives a rejection that is not an Error", async () => {
    const { whatkit } = client(() => {
      // Some fetch polyfills reject with a string, and `cause.message`
      // would be undefined in a field the caller reads.
      throw "connection reset";
    });

    const { error } = await whatkit.channels.list();

    expect(error?.code).toBe("NETWORK_ERROR");
    expect(error?.message).toBe("the request could not be sent");
  });

  it("calls the transport from a method that shares its name", async () => {
    // `approvals.request` is the one operation whose name collides with the
    // transport's. A parameter property called `request` would shadow this
    // method on the instance and silently call the transport with a body
    // where a RequestSpec belongs — which is what the first generated
    // version did.
    const { whatkit, calls } = client({ status: 202, body: { id: "apr_1", status: "PENDING" } });

    const { data, error } = await whatkit.approvals.request(
      {
        channel_id: "ch_1",
        to: "+5511999999999",
        question: "Aprovar reembolso?",
        options: [
          { id: "yes", label: "Aprovar" },
          { id: "no", label: "Recusar" },
        ],
      },
      "refund-240",
    );

    expect(error).toBeNull();
    expect(data?.id).toBe("apr_1");
    expect(calls[0]?.url).toBe("https://whatkit.dev/v1/approvals");
    expect(calls[0]?.init.method).toBe("POST");
    expect((calls[0]?.init.headers as Record<string, string>)["Idempotency-Key"]).toBe("refund-240");
  });
});
