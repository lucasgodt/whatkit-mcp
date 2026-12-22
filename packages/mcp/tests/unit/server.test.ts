import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { WhatKit } from "@whatkit/sdk";
import { SERVER_NAME, createServer } from "../../src/server.js";
import { TOOLS } from "../../src/tools.js";

/**
 * The server spoken to the way a real client speaks to it — over the
 * protocol, through a paired transport, not by calling handlers directly.
 * Registration is where a tool schema is accepted or rejected, and calling
 * `tool.run` in a test would never find out.
 */
describe("the MCP server", () => {
  let client: Client;
  let sent: unknown[][];

  beforeEach(async () => {
    sent = [];
    const whatkit = {
      channels: { list: () => Promise.resolve({ data: { data: [] }, error: null }) },
      messages: {
        send: (...args: unknown[]) => {
          sent.push(args);
          return Promise.resolve({ data: { id: "msg_1", status: "QUEUED" }, error: null });
        },
      },
    } as unknown as WhatKit;

    const server = createServer({ apiKey: "zk_live_test", client: whatkit });
    client = new Client({ name: "test", version: "0" });
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    await Promise.all([client.connect(clientTransport), server.connect(serverTransport)]);
  });

  afterEach(async () => {
    await client.close();
  });

  it("introduces itself by name", () => {
    expect(client.getServerVersion()?.name).toBe(SERVER_NAME);
  });

  it("advertises every tool, with the description a model chooses by", async () => {
    const { tools } = await client.listTools();

    expect(tools.map((t) => t.name).sort()).toEqual(TOOLS.map((t) => t.name).sort());
    for (const tool of tools) {
      expect(tool.description, tool.name).toBeTruthy();
      expect(tool.inputSchema, tool.name).toBeTruthy();
    }
  });

  it("publishes a schema a client can validate against", async () => {
    const { tools } = await client.listTools();
    const send = tools.find((t) => t.name === "whatsapp_send_message");

    expect(send?.inputSchema).toMatchObject({
      type: "object",
      required: expect.arrayContaining(["channel_id", "to", "text", "idempotency_key"]) as unknown,
    });
  });

  it("describes every argument, since the schema is all a model has", async () => {
    // An argument with a bare `string` type tells a model nothing about
    // what belongs in it, and it guesses.
    const { tools } = await client.listTools();

    for (const tool of tools) {
      const properties = (tool.inputSchema as { properties?: Record<string, { description?: string }> })
        .properties;
      for (const [name, schema] of Object.entries(properties ?? {})) {
        expect(schema.description, `${tool.name}.${name}`).toBeTruthy();
      }
    }
  });

  it("runs a tool and returns what the client can read", async () => {
    const result = await client.callTool({
      name: "whatsapp_send_message",
      arguments: {
        channel_id: "ch_1",
        to: "+5511999999999",
        text: "oi",
        idempotency_key: "task-7",
      },
    });

    expect(sent[0]?.[1]).toBe("task-7");
    expect((result.content as { text: string }[])[0]?.text).toBe("Queued as msg_1 (QUEUED).");
    expect(result.isError).toBeFalsy();
  });

  it("refuses a call missing a required argument, before any send happens", async () => {
    // The schema is the guard. Without it a model's omission would reach
    // the API as `undefined` and fail somewhere far less legible.
    const result = await client.callTool({
      name: "whatsapp_send_message",
      arguments: { channel_id: "ch_1", to: "+5511999999999" },
    });

    expect(result.isError).toBe(true);
    expect(sent).toHaveLength(0);
  });

  it("refuses a tool it does not have", async () => {
    const result = await client.callTool({ name: "whatsapp_delete_everything", arguments: {} });
    expect(result.isError).toBe(true);
  });

  it("carries a tool's failure across the protocol as an error", async () => {
    // The whole error contract: a model must be able to tell "it broke"
    // from "it worked and said nothing".
    const failing = createServer({
      apiKey: "zk_live_test",
      client: {
        channels: {
          list: () =>
            Promise.resolve({ data: null, error: { code: "UNAUTHENTICATED", message: "no" } }),
        },
      } as unknown as WhatKit,
    });
    const other = new Client({ name: "test", version: "0" });
    const [a, b] = InMemoryTransport.createLinkedPair();
    await Promise.all([other.connect(a), failing.connect(b)]);

    const result = await other.callTool({ name: "whatsapp_list_channels", arguments: {} });

    expect(result.isError).toBe(true);
    const text = (result.content as { text: string }[])[0]?.text ?? "";
    expect(text).toContain("UNAUTHENTICATED: no");
    // The one refusal with an obvious next step says what it is. A bare
    // code tells a model nothing it can act on, and this is the failure a
    // brand-new install hits first.
    expect(text).toContain("whatsapp_get_started");
    await other.close();
  });
});

describe("createServer without an injected client", () => {
  it("builds a real client and honours the base URL it was given", async () => {
    const urls: string[] = [];
    const stubFetch = (async (url: string | URL) => {
      urls.push(String(url));
      return new Response(JSON.stringify({ data: [] }), { status: 200 });
    }) as unknown as typeof globalThis.fetch;

    const server = createServer({
      apiKey: "zk_live_test",
      baseUrl: "http://localhost:3999",
      fetch: stubFetch,
    });
    const client = new Client({ name: "test", version: "0" });
    const [a, b] = InMemoryTransport.createLinkedPair();
    await Promise.all([client.connect(a), server.connect(b)]);

    await client.callTool({ name: "whatsapp_list_channels", arguments: {} });

    expect(urls[0]).toBe("http://localhost:3999/v1/channels");
    await client.close();
  });

  it("defaults to production when no base URL is given", async () => {
    const urls: string[] = [];
    const stubFetch = (async (url: string | URL) => {
      urls.push(String(url));
      return new Response(JSON.stringify({ data: [] }), { status: 200 });
    }) as unknown as typeof globalThis.fetch;

    const server = createServer({ apiKey: "zk_live_test", fetch: stubFetch });
    const client = new Client({ name: "test", version: "0" });
    const [a, b] = InMemoryTransport.createLinkedPair();
    await Promise.all([client.connect(a), server.connect(b)]);

    await client.callTool({ name: "whatsapp_list_channels", arguments: {} });

    expect(urls[0]).toBe("https://whatkit.dev/v1/channels");
    await client.close();
  });
});

/**
 * The first minute of a brand-new install: an agent, no key, and a person
 * in front of it.
 */
describe("the MCP server without a key", () => {
  let client: Client;

  beforeEach(async () => {
    // No apiKey at all. It used to exit(1) before reaching here.
    const server = createServer({});
    client = new Client({ name: "test", version: "0" });
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    await Promise.all([client.connect(clientTransport), server.connect(serverTransport)]);
  });

  afterEach(async () => {
    await client.close();
  });

  it("offers exactly one tool, so a model cannot try eleven that cannot work", async () => {
    const { tools } = await client.listTools();

    expect(tools.map((tool) => tool.name)).toEqual(["whatsapp_get_started"]);
  });

  it("tells the agent what to say and where to send the person", async () => {
    const result = (await client.callTool({
      name: "whatsapp_get_started",
      arguments: {},
    })) as { content: { text: string }[] };

    const text = result.content[0]?.text ?? "";
    expect(text).toContain("https://whatkit.dev/app");
    expect(text).toContain("WHATKIT_API_KEY");
    // The instruction that matters most: a model that invents a key wastes
    // a person's time proving it does not work.
    expect(text).toContain("Do not invent a key");
  });

  it("hands the whole set over once a key exists", async () => {
    const withKey = createServer({ apiKey: "zk_live_test" });
    const keyed = new Client({ name: "test", version: "0" });
    const [a, b] = InMemoryTransport.createLinkedPair();
    await Promise.all([keyed.connect(a), withKey.connect(b)]);

    const { tools } = await keyed.listTools();

    expect(tools.length).toBe(TOOLS.length);
    expect(tools.map((tool) => tool.name)).not.toContain("whatsapp_get_started");
    await keyed.close();
  });
});
