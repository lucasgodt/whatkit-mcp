import { afterEach, describe, expect, it } from "vitest";
import type { WhatKit } from "@whatkit/sdk";
import { NOT_EXPOSED, SIGNUP_TOOL, TOOLS } from "../../src/tools.js";

/**
 * The tools, driven against a stub client. Nothing reaches the network, and
 * what is asserted is mostly the TEXT: an agent acts on the sentence, so a
 * sentence that says the wrong thing IS the bug.
 */
function tool(name: string) {
  const found = TOOLS.find((t) => t.name === name);
  if (found === undefined) throw new Error(`no tool named ${name}`);
  return found;
}

function stub(overrides: Record<string, unknown>): WhatKit {
  return overrides as unknown as WhatKit;
}

const okResult = <T>(data: T) => Promise.resolve({ data, error: null });
const errResult = (code: string, message: string) =>
  Promise.resolve({ data: null, error: { code, message, status: 422 } });

describe("tool descriptions", () => {
  it("names the 24-hour rule wherever it applies", () => {
    // A model that does not know this generates a send that fails and then
    // guesses at why. Every sending tool has to carry it.
    expect(tool("whatsapp_send_message").description).toMatch(/24 hours/);
    expect(tool("whatsapp_ask_person").description).toMatch(/24-hour/);
    expect(tool("whatsapp_send_template").description).toMatch(/24 hours/);
  });

  it("tells the model that sending is asynchronous", () => {
    expect(tool("whatsapp_send_message").description).toMatch(/accepted, not delivered/);
  });

  it("tells the model not to read pending as consent", () => {
    expect(tool("whatsapp_ask_person").description).toMatch(/does NOT wait/);
    expect(tool("whatsapp_check_answer").description).toMatch(/do not act/i);
  });

  it("gives every tool a description long enough to choose by", () => {
    // The same rule `pnpm run mcp` enforces, asserted here too: the gate
    // runs in CI and this runs in a watch loop, and a description reduced
    // to nothing is a tool a model cannot pick.
    for (const definition of TOOLS) {
      expect(definition.description.length, definition.name).toBeGreaterThan(80);
      expect(definition.title.length, definition.name).toBeGreaterThan(3);
    }
  });

  it("gives every tool a distinct name and title", () => {
    expect(new Set(TOOLS.map((t) => t.name)).size).toBe(TOOLS.length);
    expect(new Set(TOOLS.map((t) => t.title)).size).toBe(TOOLS.length);
  });

  it("tells a model what an idempotency key is for, wherever it asks for one", () => {
    for (const definition of TOOLS) {
      const key = definition.inputSchema["idempotency_key"] as { description?: string } | undefined;
      if (key === undefined) continue;
      expect(key.description, definition.name).toMatch(/Unique per intended|unique/i);
    }
  });

  it("claims the operations it covers, and claims each of them once", () => {
    // `pnpm run mcp` compares these against the client; this asserts they
    // are worth comparing. An emptied `covers` would make that gate pass by
    // claiming nothing, which is the failure mode of a coverage check.
    const claimed = TOOLS.flatMap((t) => t.covers);

    expect(claimed.length).toBeGreaterThan(0);
    for (const operation of claimed) {
      expect(operation, "shaped group.name").toMatch(/^[a-z]+\.[a-zA-Z]+$/);
    }
    expect(new Set(claimed).size, "two tools claim the same operation").toBe(claimed.length);
  });

  it("never both exposes and refuses the same operation", () => {
    for (const operation of TOOLS.flatMap((t) => t.covers)) {
      expect(NOT_EXPOSED[operation], operation).toBeUndefined();
    }
    for (const operation of Object.keys(NOT_EXPOSED)) {
      expect(operation).toMatch(/^[a-z]+\.[a-zA-Z]+$/);
    }
  });

  it("keeps every refusal in NOT_EXPOSED explained", () => {
    for (const [operation, reason] of Object.entries(NOT_EXPOSED)) {
      expect(reason.length, operation).toBeGreaterThan(20);
    }
  });
});

describe("whatsapp_list_channels", () => {
  it("says plainly when there is nothing to send from", async () => {
    const result = await tool("whatsapp_list_channels").run(
      stub({ channels: { list: () => okResult({ data: [] }) } }),
      {},
    );

    // Not an error: no channel is a state a person fixes, not a fault.
    expect(result.isError).toBeUndefined();
    expect(result.content[0]?.text).toMatch(/A person has to connect a number/);
  });

  it("lists what can be sent from, with the status that decides it", async () => {
    const result = await tool("whatsapp_list_channels").run(
      stub({
        channels: {
          list: () =>
            okResult({
              data: [
                { id: "ch_1", verified_name: "Loja", status: "ACTIVE", quality_rating: "GREEN" },
                { id: "ch_2", verified_name: null, status: "TOKEN_EXPIRED", quality_rating: null },
              ],
            }),
        },
      }),
      {},
    );

    expect(result.content[0]?.text).toContain("ch_1 — Loja (ACTIVE, quality GREEN)");
    expect(result.content[0]?.text).toContain("ch_2 — unnamed (TOKEN_EXPIRED, quality unknown)");
  });
});

describe("whatsapp_send_message", () => {
  it("passes the idempotency key through rather than inventing one", async () => {
    const calls: unknown[][] = [];
    const result = await tool("whatsapp_send_message").run(
      stub({
        messages: {
          send: (...args: unknown[]) => {
            calls.push(args);
            return okResult({ id: "msg_1", status: "QUEUED" });
          },
        },
      }),
      { channel_id: "ch_1", to: "+5511999999999", text: "oi", idempotency_key: "task-7" },
    );

    expect(calls[0]?.[0]).toEqual({
      channel_id: "ch_1",
      to: "+5511999999999",
      content: { type: "text", body: "oi" },
    });
    expect(calls[0]?.[1]).toBe("task-7");
    expect(result.content[0]?.text).toBe("Queued as msg_1 (QUEUED).");
  });

  it("hands the API's refusal to the model as a sentence it can act on", async () => {
    const result = await tool("whatsapp_send_message").run(
      stub({
        messages: {
          send: () =>
            errResult("CHANNEL_UNHEALTHY", "channel cannot send while its status is TOKEN_EXPIRED"),
        },
      }),
      { channel_id: "ch_1", to: "+55", text: "oi", idempotency_key: "k" },
    );

    expect(result.isError).toBe(true);
    expect(result.content[0]?.text).toBe(
      "CHANNEL_UNHEALTHY: channel cannot send while its status is TOKEN_EXPIRED",
    );
  });
});

describe("whatsapp_send_template", () => {
  it("omits variables entirely when none were given", async () => {
    const calls: unknown[][] = [];
    await tool("whatsapp_send_template").run(
      stub({
        messages: {
          send: (...args: unknown[]) => {
            calls.push(args);
            return okResult({ id: "msg_1", status: "QUEUED" });
          },
        },
      }),
      { channel_id: "ch_1", to: "+55", name: "hello_world", language: "en_US", idempotency_key: "k" },
    );

    expect(calls[0]?.[0]).toEqual({
      channel_id: "ch_1",
      to: "+55",
      content: { type: "template", name: "hello_world", language: "en_US" },
    });
  });

  it("passes variables in the order the placeholders read", async () => {
    const calls: unknown[][] = [];
    await tool("whatsapp_send_template").run(
      stub({
        messages: {
          send: (...args: unknown[]) => {
            calls.push(args);
            return okResult({ id: "msg_1", status: "QUEUED" });
          },
        },
      }),
      {
        channel_id: "ch_1",
        to: "+55",
        name: "pedido",
        language: "pt_BR",
        variables: ["Ana", "4471"],
        idempotency_key: "k",
      },
    );

    expect((calls[0]?.[0] as { content: { variables: string[] } }).content.variables).toEqual([
      "Ana",
      "4471",
    ]);
  });
});

describe("whatsapp_list_messages", () => {
  it("says so when nothing has been sent", async () => {
    const result = await tool("whatsapp_list_messages").run(
      stub({ messages: { list: () => okResult({ data: [] }) } }),
      {},
    );
    expect(result.content[0]?.text).toBe("No messages yet.");
  });

  it("puts the delivery status where a model reading one line will see it", async () => {
    const result = await tool("whatsapp_list_messages").run(
      stub({
        messages: {
          list: () =>
            okResult({
              data: [
                { id: "msg_1", to: "+5511999999999", status: "DELIVERED", kind: "text", reference: "seu pedido saiu" },
                { id: "msg_2", to: "+5511888888888", status: "FAILED", kind: "template", reference: "pedido_a_caminho" },
              ],
            }),
        },
      }),
      {},
    );

    expect(result.content[0]?.text).toBe(
      "msg_1 → +5511999999999 · DELIVERED · text: seu pedido saiu\n" +
        "msg_2 → +5511888888888 · FAILED · template: pedido_a_caminho",
    );
  });
});

describe("whatsapp_list_templates", () => {
  it("says so when a channel has none", async () => {
    const result = await tool("whatsapp_list_templates").run(
      stub({ templates: { list: () => okResult({ data: [] }) } }),
      { channel_id: "ch_1" },
    );
    expect(result.content[0]?.text).toBe("No templates on that channel.");
  });

  it("carries Meta's rejection reason, and omits the separator when there is none", async () => {
    const result = await tool("whatsapp_list_templates").run(
      stub({
        templates: {
          list: () =>
            okResult({
              data: [
                { name: "hello_world", language: "en_US", status: "APPROVED", rejection_reason: null },
                { name: "pedido", language: "pt_BR", status: "REJECTED", rejection_reason: "INVALID_FORMAT" },
              ],
            }),
        },
      }),
      { channel_id: "ch_1" },
    );

    expect(result.content[0]?.text).toBe(
      "hello_world (en_US) — APPROVED\npedido (pt_BR) — REJECTED: INVALID_FORMAT",
    );
  });

  it("passes the channel through rather than listing everything", async () => {
    const asked: unknown[] = [];
    await tool("whatsapp_list_templates").run(
      stub({
        templates: {
          list: (id: unknown) => {
            asked.push(id);
            return okResult({ data: [] });
          },
        },
      }),
      { channel_id: "ch_7" },
    );
    expect(asked).toEqual(["ch_7"]);
  });
});

describe("whatsapp_create_template", () => {
  it("tells a model the two rules Meta refuses on without explaining", () => {
    // Both are INVALID_FORMAT when broken, hours later, with the template
    // already rejected. A model that does not know them writes one that
    // fails and then guesses.
    const description = tool("whatsapp_create_template").description;
    expect(description).toMatch(/no gaps/);
    expect(description).toMatch(/example value/);
    expect(description).toMatch(/PENDING/);
  });

  it("passes examples and buttons through, and omits them when absent", async () => {
    const calls: unknown[][] = [];
    const client = stub({
      templates: {
        create: (...args: unknown[]) => {
          calls.push(args);
          return okResult({ name: "boas_vindas", status: "PENDING", rejection_reason: null });
        },
      },
    });
    const base = {
      channel_id: "ch_1",
      name: "boas_vindas",
      category: "UTILITY",
      language: "pt_BR",
      body: "Olá {{1}}, tudo certo.",
    };

    await tool("whatsapp_create_template").run(client, {
      ...base,
      example_values: ["Ana"],
      buttons: [{ text: "Continuar" }],
    });
    expect(calls[0]?.[0]).toMatchObject({
      example_values: ["Ana"],
      buttons: [{ text: "Continuar" }],
    });

    await tool("whatsapp_create_template").run(client, base);
    expect(calls[1]?.[0]).not.toHaveProperty("example_values");
    expect(calls[1]?.[0]).not.toHaveProperty("buttons");
  });

  it("says the verdict is asynchronous rather than implying it is done", async () => {
    const result = await tool("whatsapp_create_template").run(
      stub({
        templates: {
          create: () => okResult({ name: "boas_vindas", status: "PENDING", rejection_reason: null }),
        },
      }),
      { channel_id: "ch_1", name: "x", category: "UTILITY", language: "pt_BR", body: "oi" },
    );

    expect(result.content[0]?.text).toMatch(/Meta decides asynchronously/);
  });

  it("carries Meta's stated reason when it refused on the spot", async () => {
    const result = await tool("whatsapp_create_template").run(
      stub({
        templates: {
          create: () =>
            okResult({ name: "x", status: "REJECTED", rejection_reason: "INVALID_FORMAT" }),
        },
      }),
      { channel_id: "ch_1", name: "x", category: "UTILITY", language: "pt_BR", body: "oi" },
    );

    expect(result.content[0]?.text).toContain("INVALID_FORMAT");
  });
});

describe("whatsapp_check_deliveries", () => {
  it("reports what the endpoint answered, parked ones included", async () => {
    const result = await tool("whatsapp_check_deliveries").run(
      stub({
        channels: {
          deliveries: () =>
            okResult({
              data: [
                { type: "message.received", status: "DELIVERED", attempts: 1, last_error: null },
                {
                  type: "message.failed",
                  status: "DEAD_LETTER",
                  attempts: 6,
                  last_error: "endpoint answered 500",
                },
              ],
            }),
        },
      }),
      { channel_id: "ch_1" },
    );

    expect(result.content[0]?.text).toBe(
      "message.received · DELIVERED · attempt 1\n" +
        "message.failed · DEAD_LETTER · attempt 6 · endpoint answered 500",
    );
  });

  it("says so when nothing has been delivered yet", async () => {
    const result = await tool("whatsapp_check_deliveries").run(
      stub({ channels: { deliveries: () => okResult({ data: [] }) } }),
      { channel_id: "ch_1" },
    );
    expect(result.content[0]?.text).toBe("No deliveries on that channel yet.");
  });
});

describe("whatsapp_ask_person", () => {
  const options = [
    { id: "yes", label: "Sim" },
    { id: "no", label: "Não" },
  ];

  it("asks, and says out loud that nothing is waiting", async () => {
    const result = await tool("whatsapp_ask_person").run(
      stub({ approvals: { request: () => okResult({ id: "apr_1", status: "PENDING" }) } }),
      { channel_id: "ch_1", to: "+55", question: "Aprovar?", options, idempotency_key: "k" },
    );

    expect(result.content[0]?.text).toContain("apr_1");
    expect(result.content[0]?.text).toMatch(/nobody is waiting on you here/);
  });

  it("sends the deadline only when one was given", async () => {
    const calls: unknown[][] = [];
    const client = stub({
      approvals: {
        request: (...args: unknown[]) => {
          calls.push(args);
          return okResult({ id: "apr_1", status: "PENDING" });
        },
      },
    });
    const base = { channel_id: "ch_1", to: "+55", question: "Q?", options, idempotency_key: "k" };

    await tool("whatsapp_ask_person").run(client, base);
    expect(calls[0]?.[0]).not.toHaveProperty("expires_at");

    await tool("whatsapp_ask_person").run(client, { ...base, expires_at: "2026-08-19T12:00:00Z" });
    expect(calls[1]?.[0]).toHaveProperty("expires_at", "2026-08-19T12:00:00Z");
  });
});

describe("whatsapp_check_answer", () => {
  const approval = {
    id: "apr_1",
    question: "Aprovar reembolso?",
    options: [
      { id: "yes", label: "Aprovar" },
      { id: "no", label: "Recusar" },
    ],
  };

  it("refuses to let pending read as consent", async () => {
    const result = await tool("whatsapp_check_answer").run(
      stub({
        approvals: { get: () => okResult({ ...approval, status: "PENDING", chosen_option_id: null }) },
      }),
      { approval_id: "apr_1" },
    );

    expect(result.content[0]?.text).toMatch(/Do not assume consent/);
  });

  it("says an expired question is neither a yes nor a no", async () => {
    const result = await tool("whatsapp_check_answer").run(
      stub({
        approvals: { get: () => okResult({ ...approval, status: "EXPIRED", chosen_option_id: null }) },
      }),
      { approval_id: "apr_1" },
    );

    expect(result.content[0]?.text).toMatch(/not a yes and not a no/);
  });

  it("says a question that never arrived is not an answer, and where the reason is", async () => {
    const result = await tool("whatsapp_check_answer").run(
      stub({
        approvals: {
          get: () =>
            okResult({ ...approval, status: "FAILED", message_id: "msg_1", chosen_option_id: null }),
        },
      }),
      { approval_id: "apr_1" },
    );

    expect(result.content[0]?.text).toMatch(/Nobody was asked/);
    expect(result.content[0]?.text).toContain("msg_1");
  });

  it("gives back the label the person actually saw", async () => {
    const result = await tool("whatsapp_check_answer").run(
      stub({
        approvals: {
          get: () =>
            okResult({
              ...approval,
              status: "ANSWERED",
              chosen_option_id: "yes",
              answered_by: "5511999999999",
              answered_at: "2026-08-19T10:00:00.000Z",
            }),
        },
      }),
      { approval_id: "apr_1" },
    );

    expect(result.content[0]?.text).toBe(
      'Answered "Aprovar" (yes) by 5511999999999 at 2026-08-19T10:00:00.000Z.',
    );
  });

  it("still answers when the chosen option is one it does not recognize", async () => {
    // An option removed since the question was asked. Reporting the raw id
    // beats reporting nothing.
    const result = await tool("whatsapp_check_answer").run(
      stub({
        approvals: {
          get: () =>
            okResult({
              ...approval,
              status: "ANSWERED",
              chosen_option_id: "gone",
              answered_by: null,
              answered_at: null,
            }),
        },
      }),
      { approval_id: "apr_1" },
    );

    expect(result.content[0]?.text).toContain("gone");
    expect(result.content[0]?.text).toContain("unknown");
  });
});

describe("whatsapp_read_events", () => {
  it("caps what it pours into a model's context", async () => {
    const events = Array.from({ length: 50 }, (_, i) => ({
      id: `ev_${String(i)}`,
      type: "WebhookReceived",
      occurred_at: "2026-08-19T10:00:00.000Z",
      payload: { i },
    }));

    const result = await tool("whatsapp_read_events").run(
      stub({ events: { list: () => okResult({ data: events }) } }),
      { channel_id: "ch_1" },
    );

    // Twenty, not fifty: a tool that returns everything is a tool that fills
    // a context window with a payload nobody asked for.
    expect(result.content[0]?.text.split("\n\n")).toHaveLength(20);
  });

  it("says so when a channel has no events rather than answering blank", async () => {
    const result = await tool("whatsapp_read_events").run(
      stub({ events: { list: () => okResult({ data: [] }) } }),
      { channel_id: "ch_1" },
    );
    expect(result.content[0]?.text).toBe("No events on that channel yet.");
  });
});

describe("every tool", () => {
  it("reports a failure as content rather than throwing", async () => {
    // A thrown error reaches the model as a protocol fault it cannot reason
    // about; this reaches it as a sentence it can act on.
    const failing = stub(
      Object.fromEntries(
        // Derived from what the tools say they cover, not listed by hand.
        // A hand-written copy of this went stale the moment a tool reached
        // a new resource group, and the symptom was this test throwing on
        // `undefined` rather than reporting the missing group.
        [...new Set(TOOLS.flatMap((one) => one.covers).map((covered) => covered.split(".")[0]))].map(
          (group) => [
            group,
            new Proxy({}, { get: () => () => errResult("BOOM", "it broke") }),
          ],
        ),
      ),
    );

    for (const definition of TOOLS) {
      const result = await definition.run(failing, {
        channel_id: "ch_1",
        approval_id: "apr_1",
        to: "+55",
        text: "x",
        name: "n",
        language: "pt_BR",
        question: "q",
        options: [],
        idempotency_key: "k",
        label: "Padaria do João",
        invite_id: "inv_1",
        contact: "5511999999999",
        // So whatsapp_update_profile reaches the client instead of refusing
        // first with NOTHING_TO_CHANGE: this test is about what a tool does
        // with the client's error, and a tool that never called it proves
        // nothing either way.
        about: "uma linha",
      });
      expect(result.isError, definition.name).toBe(true);
      expect(result.content[0]?.text, definition.name).toBe("BOOM: it broke");
    }
  });
});

/**
 * Every tool's happy path, and what it actually SAYS.
 *
 * The suite above proves no tool throws when the client errors. Nothing
 * proved what a tool renders when the call succeeds, and that is where the
 * mutation score lived: `tools.ts` sat at 49.75% with 173 survivors, almost
 * all of them string literals and conditionals inside `run()` that no test
 * ever read.
 *
 * One row per tool. The payload is the smallest shape that reaches the
 * interesting branch, and the assertion is a phrase a person would miss if
 * it vanished — not a snapshot, which would turn every wording change into
 * a failing test and teach the next person to delete the assertion.
 */
describe("every tool, on success", () => {
  /** Stubs one resource method and leaves the rest absent. */
  const only = (group: string, method: string, data: unknown): WhatKit =>
    stub({ [group]: { [method]: () => okResult(data) } });

  const CASES: readonly {
    readonly tool: string;
    readonly group: string;
    readonly method: string;
    readonly data: unknown;
    readonly args?: Record<string, unknown>;
    /** Phrases the answer must carry. */
    readonly says: readonly (string | RegExp)[];
  }[] = [
    {
      tool: "whatsapp_list_channels",
      group: "channels",
      method: "list",
      data: { data: [{ id: "ch_1", display_number: "+55 11 90000-0000", status: "ACTIVE" }] },
      says: ["ch_1"],
    },
    {
      tool: "whatsapp_check_number_health",
      group: "channels",
      method: "health",
      data: { channel_id: "ch_1", can_send: true, problems: [], quality_rating: "GREEN" },
      says: [/nothing in the way/i],
    },
    {
      tool: "whatsapp_read_profile",
      group: "channels",
      method: "profile",
      data: {
        channel_id: "ch_1",
        about: "Loja de exemplo",
        description: null,
        email: null,
        websites: ["https://example.com/"],
        vertical: "PROF_SERVICES",
        picture_url: "https://pps.whatsapp.net/x.jpg",
      },
      says: ["Loja de exemplo", "PROF_SERVICES", "https://example.com/"],
    },
    {
      tool: "whatsapp_update_profile",
      group: "channels",
      method: "updateProfile",
      data: {
        channel_id: "ch_1",
        about: "nova linha",
        description: null,
        email: null,
        websites: [],
        vertical: null,
        picture_url: null,
      },
      args: { about: "nova linha" },
      says: ["nova linha"],
    },
    {
      tool: "whatsapp_request_display_name",
      group: "channels",
      method: "requestDisplayName",
      data: { channel_id: "ch_1", requested: "Loja Exemplo", new_name_status: "AVAILABLE_WITHOUT_REVIEW" },
      args: { name: "Loja Exemplo" },
      // The status, and the fact that no review was required — the two
      // things a caller must not read as "renamed".
      says: ["Loja Exemplo", "AVAILABLE_WITHOUT_REVIEW", /did not require a review/i],
    },
    {
      tool: "whatsapp_check_onboarding",
      group: "onboarding",
      method: "get",
      data: {
        channel_id: "ch_1",
        remaining: 1,
        steps: [
          { id: "channel_connected", state: "done", optional: false, reason: null, detail: null },
          { id: "template_approved", state: "todo", optional: false, reason: "NO_TEMPLATE", detail: null },
          {
            id: "meta_payment_method",
            state: "unknown",
            optional: false,
            reason: "NOT_VERIFIABLE_WITHOUT_BSP",
            detail: "only to a Business Solution Provider",
          },
        ],
      },
      says: ["template_approved", "NO_TEMPLATE", /next: template_approved/i],
    },
    {
      tool: "whatsapp_check_window",
      group: "conversations",
      method: "get",
      data: { contact: "+5511999999999", channel_id: "ch_1", window_open: true, last_inbound_at: "2026-10-16T10:00:00.000Z" },
      says: [/whatsapp_send_message/],
    },
    {
      tool: "whatsapp_list_conversations",
      group: "conversations",
      method: "list",
      data: { data: [{ contact: "+5511999999999", window_open: false, last_inbound_at: null }] },
      says: ["+5511999999999"],
    },
    {
      tool: "whatsapp_send_message",
      group: "messages",
      method: "send",
      data: { id: "msg_1", status: "QUEUED" },
      args: { text: "oi" },
      says: ["msg_1"],
    },
    {
      tool: "whatsapp_send_template",
      group: "messages",
      method: "send",
      data: { id: "msg_2", status: "QUEUED" },
      args: { name: "boas_vindas", language: "pt_BR" },
      says: ["msg_2"],
    },
    {
      tool: "whatsapp_get_message",
      group: "messages",
      method: "get",
      data: { id: "msg_1", status: "SENT", to: "+5511999999999", channel_id: "ch_1", failure: null },
      says: ["msg_1", "SENT"],
    },
    {
      tool: "whatsapp_list_messages",
      group: "messages",
      method: "list",
      data: { data: [{ id: "msg_1", status: "SENT", to: "+5511999999999", channel_id: "ch_1", failure: null }] },
      says: ["msg_1"],
    },
    {
      tool: "whatsapp_list_templates",
      group: "templates",
      method: "list",
      data: { data: [{ id: "tpl_1", name: "boas_vindas", language: "pt_BR", status: "APPROVED", category: "UTILITY" }] },
      says: ["boas_vindas"],
    },
    {
      tool: "whatsapp_list_account_templates",
      group: "templates",
      method: "account",
      data: { data: [{ name: "boas_vindas", language: "pt_BR", status: "APPROVED", category: "UTILITY" }] },
      says: ["boas_vindas"],
    },
    {
      tool: "whatsapp_browse_template_library",
      group: "templates",
      method: "library",
      data: {
        data: [
          {
            name: "lib_tpl",
            language: "pt_BR",
            category: "UTILITY",
            body: "Olá {{1}}",
            body_param_types: ["TEXT"],
            button_types: [],
            adoptable: true,
          },
        ],
      },
      // The parameter types are the point of this tool: an agent that
      // cannot see what {{1}} wants guesses.
      says: ["lib_tpl", "{{1}} TEXT"],
    },
    {
      tool: "whatsapp_adopt_template",
      group: "templates",
      method: "adopt",
      data: { id: "tpl_2", name: "lib_tpl", language: "pt_BR", status: "PENDING", category: "UTILITY" },
      args: { name: "lib_tpl" },
      says: ["lib_tpl"],
    },
    {
      tool: "whatsapp_create_template",
      group: "templates",
      method: "create",
      data: { id: "tpl_3", name: "novo", language: "pt_BR", status: "PENDING", category: "UTILITY" },
      args: { name: "novo", language: "pt_BR", body: "Olá {{1}}" },
      says: ["novo"],
    },
    {
      tool: "whatsapp_check_deliveries",
      group: "channels",
      method: "deliveries",
      data: {
        data: [{ id: "dl_1", type: "message.sent", status: "DELIVERED", attempts: 1, last_error: null }],
      },
      says: ["message.sent", "DELIVERED", "attempt 1"],
    },
    {
      tool: "whatsapp_invite_business",
      group: "invites",
      method: "create",
      data: { id: "inv_1", label: "Padaria do João", url: "https://whatkit.dev/i/abc", status: "PENDING" },
      args: { label: "Padaria do João" },
      says: ["https://whatkit.dev/i/abc"],
    },
    {
      tool: "whatsapp_list_invites",
      group: "invites",
      method: "list",
      data: { data: [{ id: "inv_1", label: "Padaria do João", status: "PENDING", url: "https://whatkit.dev/i/abc" }] },
      says: ["Padaria do João"],
    },
    {
      tool: "whatsapp_revoke_invite",
      group: "invites",
      method: "revoke",
      data: { id: "inv_1", status: "REVOKED" },
      // No id in the answer: the tool says the link stopped working, which
      // is the fact that matters to whoever asked.
      says: [/no longer works/i],
    },
    {
      tool: "whatsapp_ask_person",
      group: "approvals",
      method: "request",
      data: { id: "apr_1", status: "PENDING", question: "Aprovar?" },
      args: { question: "Aprovar?", options: ["sim", "nao"] },
      says: ["apr_1"],
    },
    {
      tool: "whatsapp_check_answer",
      group: "approvals",
      method: "get",
      data: {
        id: "apr_1",
        status: "ANSWERED",
        question: "Aprovar?",
        options: [{ id: "opt_1", label: "sim" }],
        chosen_option_id: "opt_1",
        answered_by: "+5511999999999",
        answered_at: "2026-10-16T10:00:00.000Z",
      },
      // The LABEL, not the id: an agent acting on "opt_1" has learned
      // nothing about what the person agreed to.
      says: ["sim", "opt_1"],
    },
    {
      tool: "whatsapp_read_events",
      group: "events",
      method: "list",
      data: { data: [{ id: "ev_1", type: "message.sent", occurred_at: "2026-10-16T10:00:00.000Z", payload: {} }] },
      says: ["message.sent"],
    },
  ];

  it("covers every tool, so a new one cannot slip past this table", () => {
    // Without this, adding a tool silently leaves its run() unread — which
    // is how tools.ts reached 173 survivors.
    //
    // SIGNUP_TOOL is deliberately NOT in this list: it takes no client and
    // has its own tests below. It is named here so the assertion cannot be
    // read as "every tool in the package" when it means "every tool in
    // TOOLS" — the first version of this test asserted completeness while
    // silently excluding the one tool an agent without a key ever sees.
    expect(CASES.map((one) => one.tool).sort()).toEqual(TOOLS.map((one) => one.name).sort());
    expect(TOOLS.map((one) => one.name)).not.toContain(SIGNUP_TOOL.name);
  });

  for (const row of CASES) {
    it(`${row.tool} says what happened`, async () => {
      const definition = tool(row.tool);
      const result = await definition.run(only(row.group, row.method, row.data), {
        channel_id: "ch_1",
        contact: "5511999999999",
        approval_id: "apr_1",
        invite_id: "inv_1",
        message_id: "msg_1",
        template_name: "boas_vindas",
        idempotency_key: "k",
        to: "+5511999999999",
        ...row.args,
      });

      // `ok()` omits isError rather than setting it false, so this asserts
      // "not an error" rather than a literal false.
      expect(result.isError, row.tool).not.toBe(true);
      const text = result.content[0]?.text ?? "";
      for (const phrase of row.says) {
        if (typeof phrase === "string") expect(text, row.tool).toContain(phrase);
        else expect(text, row.tool).toMatch(phrase);
      }
    });
  }
});

/**
 * The tool an agent meets before it has a key.
 *
 * `server.ts` serves SIGNUP_TOOL alone while bootstrapping, so this is the
 * entire product surface for somebody who has not signed up — and it had no
 * test at all. The table above asserted it covered "every tool" and meant
 * every tool in TOOLS, which this one is not in.
 */
describe("SIGNUP_TOOL", () => {
  const original = process.env["WHATKIT_SIGNUP_URL"];
  afterEach(() => {
    if (original === undefined) delete process.env["WHATKIT_SIGNUP_URL"];
    else process.env["WHATKIT_SIGNUP_URL"] = original;
  });

  it("hands over a link and tells the agent what to say", async () => {
    delete process.env["WHATKIT_SIGNUP_URL"];
    const result = await SIGNUP_TOOL.run(stub({}), {});

    expect(result.isError).not.toBe(true);
    const text = result.content[0]?.text ?? "";
    expect(text).toContain("https://whatkit.dev/app");
    // The two facts that stop an agent from inventing its own flow: the key
    // is shown once, and it comes back from the person.
    expect(text).toMatch(/shown once/i);
    expect(text).toMatch(/WHATKIT_API_KEY/);
  });

  it("uses the configured signup URL when there is one", async () => {
    process.env["WHATKIT_SIGNUP_URL"] = "https://staging.example.test/app";
    const result = await SIGNUP_TOOL.run(stub({}), {});

    expect(result.content[0]?.text ?? "").toContain("https://staging.example.test/app");
  });

  it("takes no client, and so cannot fail the way the others do", () => {
    expect(SIGNUP_TOOL.covers).toEqual([]);
  });
});

/**
 * Meta's failure, turned into the one sentence a person can act on.
 *
 * Driven through `whatsapp_get_message`, because `failureLine` is private —
 * and testing it through the tool is the right level anyway: what matters is
 * that the sentence reaches the caller, not that a helper returns it.
 */
describe("the sentence from a Meta failure", () => {
  const withFailure = (failure: unknown) =>
    tool("whatsapp_get_message").run(
      stub({
        messages: {
          get: () =>
            okResult({
              id: "msg_1",
              status: "FAILED",
              to: "+5511999999999",
              channel_id: "ch_1",
              failure,
            }),
        },
      }),
      { message_id: "msg_1" },
    );

  const textOf = async (failure: unknown): Promise<string> =>
    (await withFailure(failure)).content[0]?.text ?? "";

  it("prefers error_data.details, which is where Meta puts the useful sentence", async () => {
    // Meta's `message` is a category — "Message Undeliverable" — and the
    // sentence worth reading is buried one level down. Preferring the
    // category is the mistake this order exists to prevent.
    const text = await textOf({
      code: 131026,
      message: "Message Undeliverable",
      error_data: { details: "Message failed to send because more than 24 hours have passed" },
    });
    expect(text).toContain("more than 24 hours have passed");
    expect(text).toContain("#131026");
  });

  it("falls back through message, title and reason, in that order", async () => {
    expect(await textOf({ code: 1, message: "só a mensagem" })).toContain("só a mensagem");
    expect(await textOf({ title: "só o título" })).toContain("só o título");
    expect(await textOf({ reason: "só o motivo" })).toContain("só o motivo");
  });

  it("prefixes the code only when Meta sent a number", async () => {
    // A code is what somebody searches for. A string code would read as
    // "#undefined" if this did not check the type.
    expect(await textOf({ code: 131042, message: "payment issue" })).toContain("#131042 payment issue");
    const noCode = await textOf({ message: "sem código" });
    expect(noCode).toContain("sem código");
    expect(noCode).not.toContain("#");
  });

  it("says nothing rather than something empty", async () => {
    // Whitespace-only is the case that would otherwise render a bare "#131026"
    // with no sentence after it.
    for (const failure of [null, undefined, {}, { message: "   " }]) {
      expect(await textOf(failure)).not.toMatch(/#\s*$/);
    }
  });
});

/**
 * Every refusal in NOT_EXPOSED carries a reason.
 *
 * The MCP gate makes an operation either a tool or an entry here. An entry
 * with an empty reason passes the gate and tells the next reader nothing,
 * which is the failure mode this guards: refused, and nobody remembers why.
 */
describe("NOT_EXPOSED", () => {
  it("gives a reason for every operation it keeps out", () => {
    const empty = Object.entries(NOT_EXPOSED).filter(([, why]) => why.trim().length === 0);
    expect(empty).toEqual([]);
  });

  it("explains rather than labels", () => {
    // A reason short enough to be a label is a reason nobody can evaluate.
    for (const [operation, why] of Object.entries(NOT_EXPOSED)) {
      expect(why.length, operation).toBeGreaterThan(30);
    }
  });
});
