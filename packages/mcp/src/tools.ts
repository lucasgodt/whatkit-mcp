import { z } from "zod";
import type { WhatKit } from "@whatkit/sdk";

/**
 * What an agent may do with somebody's WhatsApp number.
 *
 * Descriptions here are prompts, not documentation: a model reads them to
 * decide whether to call the tool, and the sentence that matters most is
 * usually the constraint rather than the capability. "Sends a message" is
 * useless; "reaches only people who wrote to you in the last 24 hours" is
 * what stops a wasted call and a confused retry.
 *
 * Every operation the SDK exposes appears here or in NOT_EXPOSED, and
 * `pnpm run mcp` fails when one appears in neither — the same shape of gate
 * as the three before it in the chain (ADR-0011).
 */
export interface ToolResult {
  readonly content: { readonly type: "text"; readonly text: string }[];
  readonly isError?: boolean;
}

export interface ToolDefinition {
  readonly name: string;
  readonly title: string;
  readonly description: string;
  /** The SDK method this covers, as `group.name`, for the coverage gate. */
  readonly covers: readonly string[];
  readonly inputSchema: z.ZodRawShape;
  readonly run: (whatkit: WhatKit, args: Record<string, unknown>) => Promise<ToolResult>;
}

/**
 * Operations deliberately absent, with the reason. An agent holding an API
 * key should not be able to do these, and the list is here rather than in a
 * comment so the gate can read it.
 */
/**
 * Operations deliberately absent, with the reason.
 *
 * The rule is not "an agent might do something irreversible" — plenty of
 * what an agent does here is irreversible, starting with sending a message
 * to a real person. The rule is narrower and firmer: **an agent may do
 * anything Meta allows on the workspace's own WhatsApp Business Account.**
 *
 * What stays out is our platform's own account management — signing up,
 * credentials, billing — and anything a person must do with their own hands,
 * which an agent cannot do for them.
 */
export const NOT_EXPOSED: Readonly<Record<string, string>> = {
  "tenants.create": "creating a workspace on this platform is a person signing up, not a WhatsApp operation",
  "sessions.open":
    "trades a password for a browser cookie; an agent already holds an API key and has no use for a second credential",
  "sessions.close":
    "ends a person's dashboard session, which is our platform's account management rather than anything on their WABA",
  "sessions.me":
    "answers who is signed in to the dashboard; an agent acts for a workspace, not for a browser tab",
  "channels.connect":
    "pastes Meta credentials, which an agent does not have and should not be handed",
  "channels.webhookSetup":
    "hands back a verify token, which is a secret shared with Meta — putting a credential into a model's context to be echoed later is a poor trade for a value a human pastes once into Meta's console",
  "channels.configureWebhook":
    "not a WhatsApp operation at all: it changes where OUR platform delivers a workspace's events, and an agent that can redirect them can exfiltrate them",
  // These three are refused twice over: the API itself rejects an API key
  // on those routes, so a tool would be a tool that cannot work. Kept here
  // anyway, because the reason is the interesting part.
  "keys.issue":
    "an agent holding one key could mint the key that outlives its revocation, which turns a leaked credential into a permanent one",
  "keys.revoke":
    "revocation is permanent and un-undoable, and locking a workspace out of its own API is our account management rather than anything on their WABA",
  "invites.resolve":
    "the endpoint the invitation page calls on behalf of a stranger holding a link; an agent has no link to resolve and probing tokens is the only thing it could do with this",
  "onboarding.completeEmbeddedSignup":
    "a person clicking through Meta's own consent dialog; the code it produces lives thirty seconds and is not something an agent can be handed",
  "keys.list":
    "names and prefixes of a workspace's credentials are reconnaissance; an agent already holds the one key it needs and gains nothing from knowing the others exist",
};

/** Everything a tool answers with is text: an agent reads, it does not parse. */
function ok(text: string): ToolResult {
  return { content: [{ type: "text", text }] };
}

/**
 * Failure is returned as content with `isError`, not thrown. A thrown error
 * reaches the model as a protocol fault it cannot reason about; this reaches
 * it as a sentence it can act on — usually by fixing the argument.
 */
function failed(code: string, message: string): ToolResult {
  // A bare "UNAUTHENTICATED" tells a model nothing it can act on. This is
  // the one refusal with an obvious next step, so it says what it is.
  const hint =
    code === "UNAUTHENTICATED"
      ? "\n\nThe API key is wrong or revoked. Ask the person you are talking to for a current one from the dashboard (https://whatkit.dev/app), set WHATKIT_API_KEY to it and restart this server. whatsapp_get_started, which has the signup link, is offered only when the server starts with no key at all."
      : "";
  return { content: [{ type: "text", text: `${code}: ${message}${hint}` }], isError: true };
}

/**
 * Meta's refusal of one message, as a sentence a model can repeat to a
 * person, or null when nothing failed.
 *
 * The field is served verbatim and two shapes arrive in it — a send Meta
 * refused outright carries `{ reason, meta }`, a `failed` status webhook
 * carries Meta's own error object — so it is read by asking, most specific
 * answer first, never by index. The code goes in front when there is one:
 * it is the part a person can look up in Meta's error reference, and #131047
 * or #131037 is often the whole answer.
 */
function failureLine(failure: Readonly<Record<string, unknown>> | null | undefined): string | null {
  if (failure === null || failure === undefined) return null;

  const data = failure["error_data"];
  const details =
    typeof data === "object" && data !== null
      ? (data as Record<string, unknown>)["details"]
      : undefined;

  for (const candidate of [details, failure["message"], failure["title"], failure["reason"]]) {
    if (typeof candidate === "string" && candidate.trim().length > 0) {
      const code = failure["code"];
      return typeof code === "number" ? `#${String(code)} ${candidate}` : candidate;
    }
  }

  // An unrecognised shape is shown whole rather than swallowed. Guessing
  // which field Meta put the sentence in is exactly what storing it
  // verbatim was meant to avoid having to do.
  return JSON.stringify(failure);
}

/**
 * The one tool a server with no API key offers.
 *
 * Without this, an agent installing `@whatkit/mcp` for the first time meets
 * a process that exited: the client reports a dead server and the model has
 * nothing to work with. But the agent is already in a conversation with a
 * person — which IS the human-in-the-loop channel, before any WhatsApp
 * exists. So the fix is to tell it what to say.
 *
 * It covers no client operation on purpose, and the gate is fine with that:
 * coverage runs the other way, from operations to tools.
 */
export const SIGNUP_TOOL: ToolDefinition = {
  name: "whatsapp_get_started",
  title: "Get a WhatKit account",
  description:
    "Call this when you have no WhatKit API key — it is the only thing this server can do until you have one. It returns a signup link and what to say to the person you are talking to. WhatKit sends and receives WhatsApp messages through Meta's official API, using that person's own WhatsApp Business number.",
  covers: [],
  inputSchema: {},
  run: async () => {
    const url = process.env["WHATKIT_SIGNUP_URL"] ?? "https://whatkit.dev/app";
    return ok(
      [
        "This server has no API key yet, so nothing else here will work.",
        "",
        "Say this to the person you are talking to, and give them the link:",
        "",
        `  ${url}`,
        "",
        "  They create an account there and connect their own WhatsApp",
        "  Business number.",
        "  The key is shown once, on that page. They paste it back to you.",
        "",
        "Then set WHATKIT_API_KEY to what they give you and restart this server.",
        "Call whatsapp_check_onboarding first: an account can exist with no",
        "number connected, and it says what is left.",
        "",
        "After that you can send WhatsApp messages, read replies, ask a person",
        "for a decision — and invite other businesses with whatsapp_invite_business.",
        "",
        "Do not invent a key. There is no trial key and no default one.",
      ].join("\n"),
    );
  },
};

export const TOOLS: readonly ToolDefinition[] = [
  {
    name: "whatsapp_list_channels",
    title: "List WhatsApp numbers",
    description:
      "The WhatsApp numbers connected to this workspace, each with its status. ACTIVE means we accept sends from it; TOKEN_EXPIRED cannot send until a person reconnects that same number in the dashboard. Call this first when you do not already have a channel_id — most other tools need one.",
    covers: ["channels.list"],
    inputSchema: {},
    run: async (whatkit) => {
      const { data, error } = await whatkit.channels.list();
      if (error) return failed(error.code, error.message);
      if (data.data.length === 0) {
        return ok("No channels connected. A person has to connect a number before anything can be sent.");
      }
      return ok(
        data.data
          .map(
            (channel) =>
              `${channel.id} — ${channel.verified_name ?? "unnamed"} (${channel.status}, quality ${channel.quality_rating ?? "unknown"})`,
          )
          .join("\n"),
      );
    },
  },
  {
    name: "whatsapp_check_number_health",
    title: "Why can this number not send?",
    description:
      "Ask this when a send was refused, or when messages are accepted and never arrive. A WhatsApp number can be perfectly configured and still send nothing, and Meta says why in a field nobody reads: most often the display name is waiting for approval, and every send comes back (#131037) while the channel itself looks fine.\n\ncan_send true means nothing is standing in the way. False comes with reasons: NAME_PENDING is a wait, nothing to do. NAME_DECLINED needs a different display name: agree one with the person, then submit it with whatsapp_request_display_name. NOT_VERIFIED needs the number's verification code. NOT_REGISTERED means the number was never registered for Cloud API — a separate step from verifying it, missing from most descriptions of the setup, and the reason a number with an approved name and a verified code can still send nothing. TOKEN_EXPIRED means Meta no longer accepts this number's authorization: every send is refused until a person who administers the WhatsApp account reconnects the same number from the dashboard, and retrying does nothing. META_UNREACHABLE is our problem, not the number's — try again. UNCONFIRMED means Meta reported something we do not model, and the detail carries its own word for it.\n\nApart from a declined name, none of these are yours to fix from here; telling the person which one it is IS the fix.",
    covers: ["channels.health"],
    inputSchema: { channel_id: z.string().describe("From whatsapp_list_channels.") },
    run: async (whatkit, args) => {
      const { data, error } = await whatkit.channels.health(String(args["channel_id"]));
      if (error) return failed(error.code, error.message);
      if (data.can_send) return ok("Nothing in the way: this number can send.");
      return ok(
        `This number cannot send.\n\n` +
          data.problems.map((one) => `${one.code} — ${one.detail}`).join("\n"),
      );
    },
  },
  {
    name: "whatsapp_read_profile",
    title: "What does this number say about itself?",
    description:
      "The photo, About line, description, website and category somebody sees before they read a word of your message. Read from Meta as you ask, never from a cache, so it matches the phone the person is holding.\n\nAsk this before whatsapp_update_profile: that tool leaves alone what you do not mention, so you need to know what is there to decide what to touch. It only reads, and it says whether a photo is set rather than showing it. The verified name and the number's status are not here; those are in whatsapp_list_channels. An empty profile is common and is not an error — a number connected through Embedded Signup starts with nothing but a category of OTHER.",
    covers: ["channels.profile"],
    inputSchema: { channel_id: z.string().describe("From whatsapp_list_channels.") },
    run: async (whatkit, args) => {
      const { data, error } = await whatkit.channels.profile(String(args["channel_id"]));
      if (error) return failed(error.code, error.message);
      const line = (label: string, value: string | null) =>
        `${label}: ${value === null || value === "" ? "(vazio)" : value}`;
      return ok(
        [
          line("about", data.about),
          line("description", data.description),
          line("email", data.email),
          `websites: ${data.websites.length === 0 ? "(vazio)" : data.websites.join(", ")}`,
          line("vertical", data.vertical),
          `photo: ${data.picture_url === null ? "(nenhuma)" : "set"}`,
        ].join("\n"),
      );
    },
  },
  {
    name: "whatsapp_update_profile",
    title: "Change this number's photo, About line or description",
    description:
      "Takes effect at once and is reversible. Use it to make a number look like the business it belongs to rather than like the platform that connected it.\n\n**A field you leave out is left alone. A field you send as null is cleared.** This matters: send only what you mean to change. There is no way to ask for \"everything else as it was\" because that is already what leaving it out does.\n\nphoto: give picture_url, an https link to a square image of at least 192×192. We fetch it and hand it to Meta; we never store it. WhatsApp crops to a circle, so keep the subject centred.\n\nThis tool CANNOT change the display name — the name shown above the messages. That is whatsapp_request_display_name, and it is separate because it can stop the number sending.\n\nMeta judges the lengths and formats. If it refuses you get its own words back, not a guess of ours.",
    covers: ["channels.updateProfile"],
    inputSchema: {
      channel_id: z.string().describe("From whatsapp_list_channels."),
      about: z.string().nullish().describe("Short line under the name. Null clears it."),
      description: z.string().nullish().describe("Longer text on the business page. Null clears it."),
      email: z.string().nullish().describe("Visible to everyone who writes. Null clears it."),
      website: z.string().nullish().describe("One https URL. Null clears it."),
      vertical: z
        .string()
        .nullish()
        .describe("Meta's category, e.g. PROF_SERVICES, BEAUTY, RETAIL. Null clears it."),
      picture_url: z.string().optional().describe("https link to a square image, min 192×192."),
    },
    run: async (whatkit, args) => {
      // Only the keys the caller actually sent. Passing the rest as
      // undefined would read as "clear it" by the time it reached Meta.
      const body: Record<string, unknown> = {};
      for (const key of ["about", "description", "email", "website", "vertical", "picture_url"]) {
        if (args[key] !== undefined) body[key] = args[key];
      }
      if (Object.keys(body).length === 0) {
        return failed("NOTHING_TO_CHANGE", "name at least one field to change");
      }
      const { data, error } = await whatkit.channels.updateProfile(
        String(args["channel_id"]),
        body as never,
      );
      if (error) return failed(error.code, error.message);
      return ok(
        `Updated. Meta now holds:\nabout: ${data.about ?? "(vazio)"}\n` +
          `websites: ${data.websites.join(", ") || "(vazio)"}\n` +
          `vertical: ${data.vertical ?? "(vazio)"}\n` +
          `photo: ${data.picture_url === null ? "(nenhuma)" : "set"}`,
      );
    },
  },
  {
    name: "whatsapp_request_display_name",
    title: "Ask Meta for a different display name",
    description:
      "The display name is what appears above the messages. Changing it is a REQUEST to Meta, not a rename, and this tool reports what Meta did with the request rather than claiming the name changed — because usually it has not yet. Observed on a real number: the request succeeded, the status moved from NONE to AVAILABLE_WITHOUT_REVIEW, and the name in use stayed the same.\n\n**This can take the number off the air, so do not do it casually.** If Meta routes the name into review, every send is refused with (#131037) until it clears, and the person will see messages simply not arrive. Run whatsapp_check_number_health afterwards: if it reports NAME_PENDING, the number is waiting on Meta and there is nothing to do but wait; NAME_DECLINED means submitting a different name.\n\nMeta checks the name against the business, and a name that appears on the website given in the profile is the one that passes most reliably — so set the website with whatsapp_update_profile FIRST if it is not already there.\n\nIf you only want to change the photo or the About line, use whatsapp_update_profile. It cannot do this and carries none of this risk.",
    covers: ["channels.requestDisplayName"],
    inputSchema: {
      channel_id: z.string().describe("From whatsapp_list_channels."),
      name: z.string().describe("Exactly as it should appear above the messages."),
    },
    run: async (whatkit, args) => {
      const { data, error } = await whatkit.channels.requestDisplayName(
        String(args["channel_id"]),
        { name: String(args["name"]) },
      );
      if (error) return failed(error.code, error.message);
      const warning =
        data.new_name_status === "PENDING_REVIEW"
          ? "\n\nMeta put this into REVIEW. The number may refuse every send until it clears — check whatsapp_check_number_health."
          : "\n\nAVAILABLE_WITHOUT_REVIEW means Meta did not require a review, and APPROVED that it said yes. Any other status here is not a yes: run whatsapp_check_number_health before sending. The name in use may still take a while to change; that same check refreshes our copy, and whatsapp_list_channels then shows it.";
      return ok(
        `Asked Meta for "${data.requested}". Status: ${data.new_name_status}.${warning}`,
      );
    },
  },
  {
    name: "whatsapp_check_onboarding",
    title: "What is left before this workspace can work?",
    description:
      "Ask this FIRST, before trying to send anything, and again whenever something does not work and you do not know why. It is the whole setup in one answer: a number connected, that number cleared by Meta to send, a template approved, the first message out, a payment method on Meta, and — optional — a card on file here and a webhook pointed at you.\n\nEvery answer is worked out as you ask, never stored. A step that was done can stop being done: if Meta pauses or disables the only approved template, template_approved goes back to todo. That is correct, not a bug. template_approved looks only at templates submitted or adopted through this API: one made in WhatsApp Manager does not count here, so check whatsapp_list_account_templates before asking anybody to create another.\n\nFour states, and the difference between two of them matters more than it looks. done is done. todo means somebody can act NOW, and the reason says what to do. waiting means Meta is reviewing and there is nothing to do but wait — resubmitting is worse than waiting. unknown means we could not find out, so do not act on it: telling somebody to fix what may not be broken is a wrong instruction, not a careful one.\n\nmeta_payment_method is ALWAYS unknown, and that is the true answer rather than a missing feature. Meta shows a WhatsApp account's funding source only to a Business Solution Provider, which this platform deliberately is not, so nobody here can check it. Treat it as a reminder to the person: without a payment method on their Meta account, Meta itself stops their sends, and the first sign will be a refusal rather than a warning.\n\nremaining counts only required steps that are neither done nor unknown — so remaining 0 means nothing is known to be missing, not that everything works. Still read any step marked unknown, number_can_send above all.",
    covers: ["onboarding.get"],
    inputSchema: {
      channel_id: z
        .string()
        .optional()
        .describe(
          "From whatsapp_list_channels. Omit it and the number-specific steps speak about the most recently connected number.",
        ),
    },
    run: async (whatkit, args) => {
      const channelId = args["channel_id"];
      const { data, error } = await whatkit.onboarding.get(
        channelId === undefined ? undefined : String(channelId),
      );
      if (error) return failed(error.code, error.message);

      const lines = data.steps.map((step) => {
        const mark = { done: "done", todo: "TODO", waiting: "waiting on Meta", unknown: "unknown" }[
          step.state
        ];
        const why = step.reason === null ? "" : ` — ${step.reason}`;
        const said = step.detail === null ? "" : ` (${step.detail})`;
        const extra = step.optional ? " [optional]" : "";
        return `${step.id}: ${mark}${extra}${why}${said}`;
      });

      // The next thing somebody can actually do, named separately: a list of
      // seven states is a report, and what an agent needs is an instruction.
      const next = data.steps.find((step) => !step.optional && step.state === "todo");
      const closing =
        data.remaining === 0
          ? "Nothing is known to be missing. Steps marked unknown are not counted: meta_payment_method is never checkable, and any other unknown above is still an open question."
          : `Next: ${next?.id ?? "see the waiting steps above"}.`;

      return ok(
        `${String(data.remaining)} required step(s) left` +
          `${data.channel_id === null ? "" : ` for channel ${data.channel_id}`}.\n\n` +
          `${lines.join("\n")}\n\n${closing}`,
      );
    },
  },
  {
    name: "whatsapp_check_window",
    title: "Can I write freely to this person right now?",
    description:
      "Ask this BEFORE sending anything. WhatsApp delivers free-form text only to somebody who wrote to this number in the last 24 hours. Outside that window nothing arrives except an approved template, and trying anyway spends a refusal instead of reaching anyone.\n\nwindow_open true: send whatever you like with whatsapp_send_message. False: your only way through is whatsapp_send_template, with a template that is already APPROVED.\n\nThe answer is computed against the clock as you ask, so one from ten minutes ago may already be wrong. A contact who has never written is not an error — it is the ordinary state of most people, and it means the window is closed.",
    covers: ["conversations.get"],
    inputSchema: {
      channel_id: z.string().describe("From whatsapp_list_channels."),
      contact: z
        .string()
        .describe("Who you want to write to, E.164. Both Brazilian spellings find the same person."),
    },
    run: async (whatkit, args) => {
      const { data, error } = await whatkit.conversations.get(
        String(args["contact"]),
        String(args["channel_id"]),
      );
      if (error) return failed(error.code, error.message);
      if (data.window_open) {
        return ok(
          `OPEN. ${data.contact} wrote at ${data.last_inbound_at ?? "unknown"}, so plain text ` +
            `will be delivered — no template, no approval. Send it with whatsapp_send_message.`,
        );
      }
      return ok(
        data.last_inbound_at === null
          ? `CLOSED. ${data.contact} has never written to this number, so free-form text will ` +
              `not arrive. Reaching them needs an APPROVED template, via whatsapp_send_template.`
          : `CLOSED. ${data.contact} last wrote at ${data.last_inbound_at}, more than 24 hours ` +
              `ago. Free-form text will not arrive; use an APPROVED template instead.`,
      );
    },
  },
  {
    name: "whatsapp_list_conversations",
    title: "Who has written to this number",
    description:
      "Every contact this number has heard from, most recent first, and whether each one's 24-hour window is still open. Use it to see who you can still talk to freely before deciding what to do. It carries when each person last wrote, not what they wrote — read whatsapp_read_events for the messages themselves.",
    covers: ["conversations.list"],
    inputSchema: { channel_id: z.string().describe("From whatsapp_list_channels.") },
    run: async (whatkit, args) => {
      const { data, error } = await whatkit.conversations.list(String(args["channel_id"]));
      if (error) return failed(error.code, error.message);
      if (data.data.length === 0) {
        return ok("Nobody has written to this number yet, so every window is closed.");
      }
      return ok(
        data.data
          .map(
            (one) =>
              `${one.contact} · ${one.window_open ? "OPEN" : "closed"} · last wrote ${one.last_inbound_at ?? "never"}`,
          )
          .join("\n"),
      );
    },
  },
  {
    name: "whatsapp_send_message",
    title: "Send a WhatsApp message",
    description:
      "Send text to a phone number. IMPORTANT: plain text only reaches someone who messaged this number in the last 24 hours; outside that window Meta refuses it and you must use a template Meta has approved. The message is queued and delivered asynchronously — a successful call means accepted, not delivered, and the status will not tell you the difference (see whatsapp_list_messages). One trap in Brazil: Meta resolves the number you give it to its own wa_id and may drop the extra 9 from a mobile number, so the message can be addressed to a number that is not quite the one you asked for. CHANNEL_UNHEALTHY means Meta stopped accepting this number's authorization: do not retry, a person has to reconnect the same number in the dashboard. ALLOWANCE_EXHAUSTED, UPGRADE_REQUIRED and NEGOTIATION_REQUIRED mean the workspace's plan does not cover another message: retrying does nothing, so tell the person.",
    covers: ["messages.send"],
    inputSchema: {
      channel_id: z.string().describe("From whatsapp_list_channels."),
      to: z.string().describe("Recipient in E.164, e.g. +5511999999999."),
      text: z.string().describe("What to say. Plain text; no markdown."),
      idempotency_key: z
        .string()
        .describe(
          "Unique per intended message — an order id, a task id. Reusing one returns the original message instead of sending a second one to a real person's phone.",
        ),
    },
    run: async (whatkit, args) => {
      const { data, error } = await whatkit.messages.send(
        {
          channel_id: String(args["channel_id"]),
          to: String(args["to"]),
          content: { type: "text", body: String(args["text"]) },
        },
        String(args["idempotency_key"]),
      );
      if (error) return failed(error.code, error.message);
      return ok(`Queued as ${data.id} (${data.status}).`);
    },
  },
  {
    name: "whatsapp_send_template",
    title: "Send an approved template",
    description:
      "Send a template Meta has approved. This is the only way to reach someone who has not messaged you in the last 24 hours. Use whatsapp_list_templates to see which exist and which are APPROVED — sending an unapproved one fails. CHANNEL_UNHEALTHY, ALLOWANCE_EXHAUSTED, UPGRADE_REQUIRED and NEGOTIATION_REQUIRED mean what they mean in whatsapp_send_message: retrying does nothing, tell the person.",
    covers: [],
    inputSchema: {
      channel_id: z.string().describe("From whatsapp_list_channels."),
      to: z.string().describe("Recipient in E.164."),
      name: z.string().describe("The template's name, e.g. hello_world."),
      language: z.string().describe("The template's language code, e.g. pt_BR or en_US."),
      variables: z
        .array(z.string())
        .optional()
        .describe("One value per {{1}}, {{2}} placeholder, in order."),
      idempotency_key: z
        .string()
        .describe(
          "Unique per intended message — an order id, a task id. Reusing one returns the original instead of sending a second one to a real person's phone.",
        ),
    },
    run: async (whatkit, args) => {
      const variables = args["variables"];
      const { data, error } = await whatkit.messages.send(
        {
          channel_id: String(args["channel_id"]),
          to: String(args["to"]),
          content: {
            type: "template",
            name: String(args["name"]),
            language: String(args["language"]),
            ...(Array.isArray(variables) && { variables: variables.map(String) }),
          },
        },
        String(args["idempotency_key"]),
      );
      if (error) return failed(error.code, error.message);
      return ok(`Queued as ${data.id} (${data.status}).`);
    },
  },
  {
    name: "whatsapp_get_message",
    title: "What happened to one message",
    description:
      "Everything known about one send: how far it got, Meta's own reason if it failed, and the wamid — which exists only once Meta accepted it.\n\nUse this after whatsapp_send_message when you need to know the outcome of that particular send. whatsapp_list_messages stops at the two hundred most recent, so in a busy workspace the one you are asking about may not be in it.\n\nThe same honest limit applies: a status only advances when Meta's delivery webhook reaches us, so SENT means Meta accepted it and not that a phone received it.",
    covers: ["messages.get"],
    inputSchema: {
      id: z.string().describe("The id whatsapp_send_message returned."),
    },
    run: async (whatkit, args) => {
      const { data, error } = await whatkit.messages.get(String(args["id"]));
      if (error) return failed(error.code, error.message);
      const why = failureLine(data.failure);
      return ok(
        [
          `${data.id} → ${data.to} · ${data.status} · ${data.kind}: ${data.reference}`,
          `wamid: ${data.wamid ?? "none yet — Meta has not accepted it"}`,
          ...(why === null ? [] : [`failed: ${why}`]),
        ].join("\n"),
      );
    },
  },
  {
    name: "whatsapp_list_messages",
    title: "Read what was sent and what happened to it",
    description:
      "The 200 most recent outbound messages of the whole workspace, across every number, newest first: how far each got, and on a FAILED one Meta's own reason in Meta's own words — the error code included, so it can be looked up in Meta's error reference.\n\nSENT means Meta accepted the message, NOT that it reached a phone. DELIVERED and READ do mean a phone. HONEST LIMIT: a status only advances when Meta's delivery webhook reaches us, and where it does not — an app Meta has not published receives none — everything stays SENT for ever. So SENT is never evidence a message arrived, and a list of nothing but SENT may mean the reports are not arriving rather than that the messages did. Meta's reports also land verbatim in the event log (whatsapp_read_events), as entries typed WebhookReceived.\n\nFor one message whose id you have, whatsapp_get_message is the shorter answer. What people wrote back is not here: whatsapp_list_conversations says who wrote and when, whatsapp_read_events carries the messages.",
    covers: ["messages.list"],
    inputSchema: {},
    run: async (whatkit) => {
      const { data, error } = await whatkit.messages.list();
      if (error) return failed(error.code, error.message);
      if (data.data.length === 0) return ok("No messages yet.");
      return ok(
        data.data
          .map((m) => {
            const line = `${m.id} → ${m.to} · ${m.status} · ${m.kind}: ${m.reference}`;
            const why = failureLine(m.failure);
            // Appended rather than replacing anything: a model explaining a
            // failure to a person needs the recipient and the content as
            // much as the reason.
            return why === null ? line : `${line}\n    ↳ ${why}`;
          })
          .join("\n"),
      );
    },
  },
  {
    name: "whatsapp_list_templates",
    title: "List templates and what Meta decided",
    description:
      "The templates submitted through this API on one channel, newest first: name, language, status, and Meta's stated reason on a REJECTED one. Use it to follow up a template you created with whatsapp_create_template, above all to learn why it was refused.\n\nIt reads our own record and changes nothing. PENDING is still with Meta, APPROVED can be sent, and REJECTED, PAUSED and DISABLED cannot. It misses templates made in WhatsApp Manager, so to decide what can be sent use whatsapp_list_account_templates, which asks Meta.",
    covers: ["templates.list"],
    inputSchema: { channel_id: z.string().describe("From whatsapp_list_channels.") },
    run: async (whatkit, args) => {
      const { data, error } = await whatkit.templates.list(String(args["channel_id"]));
      if (error) return failed(error.code, error.message);
      if (data.data.length === 0) return ok("No templates on that channel.");
      return ok(
        data.data
          .map(
            (t) =>
              `${t.name} (${t.language}) — ${t.status}${t.rejection_reason === null ? "" : `: ${t.rejection_reason}`}`,
          )
          .join("\n"),
      );
    },
  },
  {
    name: "whatsapp_list_account_templates",
    title: "List what the WhatsApp account actually holds",
    description:
      "The templates on the business's own WhatsApp Business Account, read from Meta as you ask: name, language, category, status, and `sendable` on the ones whatsapp_send_template can use now. Prefer this over whatsapp_list_templates when deciding what can be sent: that one lists what was submitted through this API, and misses anything the business created in WhatsApp Manager or already had before it arrived here. A brand-new account legitimately returns nothing — that is the case for whatsapp_browse_template_library.",
    covers: ["templates.account"],
    inputSchema: { channel_id: z.string().describe("From whatsapp_list_channels.") },
    run: async (whatkit, args) => {
      const { data, error } = await whatkit.templates.account(String(args["channel_id"]));
      if (error) return failed(error.code, error.message);
      if (data.data.length === 0) {
        return ok(
          "This account holds no templates. Nothing can be sent to someone outside the 24-hour window until one exists — use whatsapp_browse_template_library to find a ready one and whatsapp_adopt_template to create it.",
        );
      }
      return ok(
        data.data
          .map(
            (t) =>
              `${t.name} (${t.language}, ${t.category}) — ${t.status}${t.sendable ? " — sendable" : ""}`,
          )
          .join("\n"),
      );
    },
  },
  {
    name: "whatsapp_browse_template_library",
    title: "Browse Meta's ready-made templates",
    description:
      "Meta publishes a catalogue of pre-written UTILITY and AUTHENTICATION templates. Adopting one means the business never writes copy and never gets rejected for what it wrote. It does NOT skip review: an adopted template arrives PENDING and cannot be sent until Meta approves it. What the library removes is the writing and the rejection, not the wait. `language` is required and is half the key: unfiltered, one page is the same template repeated in twenty-five languages. Only entries with `adoptable: true` can be created today — the rest carry buttons that need a URL or a phone number this API does not yet collect.",
    covers: ["templates.library"],
    inputSchema: {
      channel_id: z.string().describe("From whatsapp_list_channels."),
      language: z.string().describe("Locale such as pt_BR or en_US. Required."),
      search: z.string().optional().describe("Substring of the name or body."),
      topic: z
        .string()
        .optional()
        .describe("Meta's topic enum, e.g. ORDER_MANAGEMENT, PAYMENTS, EVENT_REMINDER."),
    },
    run: async (whatkit, args) => {
      const { data, error } = await whatkit.templates.library(
        String(args["channel_id"]),
        String(args["language"]),
        args["search"] === undefined ? undefined : String(args["search"]),
        args["topic"] === undefined ? undefined : String(args["topic"]),
      );
      if (error) return failed(error.code, error.message);
      if (data.data.length === 0) {
        return ok("Nothing in the library matched. Try a different language or drop the filters.");
      }
      return ok(
        data.data
          .map((t) => {
            // The parameter types are Meta's, and they are the difference
            // between an agent guessing what {{2}} wants and knowing.
            const params =
              t.body_param_types.length === 0
                ? "no variables"
                : t.body_param_types.map((type, index) => `{{${String(index + 1)}}} ${type}`).join(", ");
            const blocked = t.adoptable ? "" : ` — NOT adoptable yet (${t.button_types.join("/")} button)`;
            return `${t.name} (${t.category}) — ${params}${blocked}\n  ${t.body.replace(/\n+/g, " ")}`;
          })
          .join("\n\n"),
      );
    },
  },
  {
    name: "whatsapp_adopt_template",
    title: "Create a library template in the account",
    description:
      "Takes an entry from whatsapp_browse_template_library and creates it on the business's own WhatsApp Business Account. Nothing is written and nothing is reviewed for copy — but library content is pre-written, not pre-approved: expect PENDING and a decision shortly after. Check whatsapp_list_account_templates for the verdict before trying to send it.",
    covers: ["templates.adopt"],
    inputSchema: {
      channel_id: z.string().describe("From whatsapp_list_channels."),
      library_name: z.string().describe("The entry name from whatsapp_browse_template_library."),
      language: z.string().describe("The same language you browsed. Half of the key."),
      name: z
        .string()
        .optional()
        .describe("What to call it in this account. Defaults to the library name."),
    },
    run: async (whatkit, args) => {
      const { data, error } = await whatkit.templates.adopt({
        channel_id: String(args["channel_id"]),
        library_name: String(args["library_name"]),
        language: String(args["language"]),
        ...(args["name"] === undefined ? {} : { name: String(args["name"]) }),
      });
      if (error) return failed(error.code, error.message);
      return ok(
        `Created ${data.name} (${data.category}) as ${data.status}. Library content is pre-written, not pre-approved — check whatsapp_list_account_templates before sending it.`,
      );
    },
  },
  {
    name: "whatsapp_create_template",
    title: "Create a message template",
    description:
      "Submit a template to Meta for approval on this workspace's own WhatsApp Business Account. This is how you reach someone outside the 24-hour window, so an agent that needs to start conversations needs this. Meta reviews asynchronously: you get PENDING back and the verdict arrives later — check whatsapp_list_templates. Two rules Meta enforces and does not explain when it refuses: placeholders must run {{1}}, {{2}} with no gaps, and every placeholder needs one example value.",
    covers: ["templates.create"],
    inputSchema: {
      channel_id: z.string().describe("From whatsapp_list_channels."),
      name: z
        .string()
        .describe("Lowercase letters, digits and underscores. Anything else is normalized for you."),
      category: z
        .string()
        .describe(
          "UTILITY for transactional messages the person expects, MARKETING for promotion, AUTHENTICATION for codes. Picking the wrong one is a common rejection.",
        ),
      language: z.string().describe("Language code, e.g. pt_BR or en_US."),
      body: z
        .string()
        .describe("The text. Use {{1}}, {{2}} for variables, running from 1 with no gaps."),
      example_values: z
        .array(z.string())
        .optional()
        .describe(
          "One per placeholder, in order. Meta rejects a template without them as INVALID_FORMAT — an error that never says the word example.",
        ),
      buttons: z
        .array(z.object({ text: z.string() }))
        .optional()
        .describe(
          "Up to three quick replies, 25 characters each. A tap on one is an inbound message, so it opens the 24-hour window exactly as a typed reply does.",
        ),
    },
    run: async (whatkit, args) => {
      const examples = args["example_values"];
      const buttons = args["buttons"];
      const { data, error } = await whatkit.templates.create({
        channel_id: String(args["channel_id"]),
        name: String(args["name"]),
        category: String(args["category"]),
        language: String(args["language"]),
        body: String(args["body"]),
        ...(Array.isArray(examples) && { example_values: examples.map(String) }),
        ...(Array.isArray(buttons) && {
          buttons: buttons.map((button) => ({ text: String((button as { text: unknown }).text) })),
        }),
      });
      if (error) return failed(error.code, error.message);
      return ok(
        `Submitted ${data.name} as ${data.status}${data.rejection_reason === null ? "" : `: ${data.rejection_reason}`}. Meta decides asynchronously — check whatsapp_list_templates.`,
      );
    },
  },
  {
    name: "whatsapp_check_deliveries",
    title: "Check whether webhooks reached their endpoint",
    description:
      "What happened to the events this workspace's channel tried to deliver, the twenty most recent. PENDING has not been attempted yet, DELIVERED arrived, FAILED means the last attempt failed and another is coming, DEAD_LETTER means the attempts ran out. Use it when somebody says an event never arrived — this says whether we sent it and what the endpoint answered.",
    covers: ["channels.deliveries"],
    inputSchema: { channel_id: z.string().describe("From whatsapp_list_channels.") },
    run: async (whatkit, args) => {
      const { data, error } = await whatkit.channels.deliveries(String(args["channel_id"]));
      if (error) return failed(error.code, error.message);
      if (data.data.length === 0) return ok("No deliveries on that channel yet.");
      return ok(
        data.data
          .slice(0, 20)
          .map(
            (one) =>
              `${one.type} · ${one.status} · attempt ${String(one.attempts)}${one.last_error === null ? "" : ` · ${one.last_error}`}`,
          )
          .join("\n"),
      );
    },
  },
  {
    name: "whatsapp_invite_business",
    title: "Invite another business to connect its WhatsApp",
    description:
      "Mint a one-time link that onboards someone else's business. Whoever opens it authorises inside Meta's own dialog and ends up owning their OWN workspace and their own number — you are recorded as having invited them, and you do not gain access to their messages. Send the link however you like; this does not deliver it. Ten outstanding invites at a time, and redeemed ones stop counting. The link is returned once and cannot be shown again.",
    covers: ["invites.create"],
    inputSchema: {
      label: z
        .string()
        .describe("How YOU will recognise this link later, e.g. the client's name. 60 characters."),
      expires_in_hours: z
        .number()
        .optional()
        .describe("Defaults to seven days. After it, the link stops working."),
    },
    run: async (whatkit, args) => {
      const hours = args["expires_in_hours"];
      const { data, error } = await whatkit.invites.create({
        label: String(args["label"]),
        ...(typeof hours === "number" && { expires_in_hours: hours }),
      });
      if (error) return failed(error.code, error.message);
      return ok(
        `${data.url}\n\nExpires ${data.expires_at}. Shown once — if you lose it, mint another; a person can revoke the lost one in the dashboard.`,
      );
    },
  },
  {
    name: "whatsapp_list_invites",
    title: "See which invitations are outstanding",
    description:
      "Every invitation this workspace has minted, newest first, with its id and what became of it: PENDING, REDEEMED or EXPIRED. The id is what whatsapp_revoke_invite takes. Never shows the links themselves — they exist only in the response that created them. Use it to check whether a business you invited has actually connected before you chase them.",
    covers: ["invites.list"],
    inputSchema: {},
    run: async (whatkit) => {
      const { data, error } = await whatkit.invites.list();
      if (error) return failed(error.code, error.message);
      if (data.data.length === 0) return ok("No invitations yet.");
      return ok(
        data.data
          .map((one) => `${one.id} — ${one.label} · ${one.status} · expires ${one.expires_at}`)
          .join("\n"),
      );
    },
  },
  {
    name: "whatsapp_revoke_invite",
    title: "Cancel an invitation link",
    description:
      "Stops a link working. Use it when a link went to the wrong person or is no longer wanted. A link that was already redeemed is unaffected — this does not undo a workspace somebody already created, and nothing here can. It takes the invitation's id, which whatsapp_list_invites shows; check the label there first, because a revoked link cannot be turned back on.",
    covers: ["invites.revoke"],
    inputSchema: {
      invite_id: z.string().describe("The invitation's id, from whatsapp_list_invites."),
    },
    run: async (whatkit, args) => {
      const { error } = await whatkit.invites.revoke(String(args["invite_id"]));
      if (error) return failed(error.code, error.message);
      return ok("Revoked. The link no longer works.");
    },
  },
  {
    name: "whatsapp_ask_person",
    title: "Ask a person to decide",
    description:
      "Ask a human a question in WhatsApp with up to three buttons, and get their decision. Use this before doing anything you cannot undo — spending money, cancelling an order, emailing a customer. This returns immediately with an approval id; it does NOT wait. Poll whatsapp_check_answer, or stop and let the person answer in their own time. Same 24-hour rule as plain text: this reaches people who wrote to you recently. Outside that window the question never arrives and the approval becomes FAILED shortly after. Check whatsapp_check_window first. CHANNEL_UNHEALTHY, ALLOWANCE_EXHAUSTED, UPGRADE_REQUIRED and NEGOTIATION_REQUIRED mean what they mean in whatsapp_send_message: retrying does nothing, tell the person.",
    covers: ["approvals.request"],
    inputSchema: {
      channel_id: z.string().describe("From whatsapp_list_channels."),
      to: z.string().describe("Who decides, in E.164."),
      question: z.string().describe("Ask something answerable by the buttons you offer."),
      options: z
        .array(
          z.object({
            id: z.string().describe("How the answer comes back to you, e.g. approve."),
            label: z.string().describe("What the person sees. 20 characters at most."),
          }),
        )
        .describe("Two or three. One button is a notification, not a decision."),
      expires_at: z
        .string()
        .optional()
        .describe("ISO-8601. After it, a late answer is ignored rather than becoming the outcome."),
      idempotency_key: z
        .string()
        .describe(
          "Unique per intended question — a task id, a decision id. Reusing one does not ask again: it returns the first approval, with whatever became of it.",
        ),
    },
    run: async (whatkit, args) => {
      const options = Array.isArray(args["options"]) ? args["options"] : [];
      const expiresAt = args["expires_at"];
      const { data, error } = await whatkit.approvals.request(
        {
          channel_id: String(args["channel_id"]),
          to: String(args["to"]),
          question: String(args["question"]),
          options: options.map((option) => {
            const record = option as { id: unknown; label: unknown };
            return { id: String(record.id), label: String(record.label) };
          }),
          ...(typeof expiresAt === "string" && { expires_at: expiresAt }),
        },
        String(args["idempotency_key"]),
      );
      if (error) return failed(error.code, error.message);
      return ok(
        `Asked. Approval ${data.id} is ${data.status}. Check it with whatsapp_check_answer, or continue and come back later — nobody is waiting on you here.`,
      );
    },
  },
  {
    name: "whatsapp_check_answer",
    title: "Check whether a person has answered",
    description:
      "Read one approval, by the id whatsapp_ask_person returned. It answers at once and changes nothing, so it is safe to call again later; it does not wait for the person or remind them. PENDING means nobody has pressed a button yet — do not act as though they agreed. ANSWERED carries the option they chose. EXPIRED means the deadline passed unanswered, which is not the same as a refusal. FAILED means the question never reached them, and whatsapp_get_message says why. Only ANSWERED is a decision.",
    covers: ["approvals.get", "approvals.list"],
    inputSchema: {
      approval_id: z.string().describe("From whatsapp_ask_person."),
    },
    run: async (whatkit, args) => {
      const { data, error } = await whatkit.approvals.get(String(args["approval_id"]));
      if (error) return failed(error.code, error.message);
      if (data.status === "PENDING") {
        return ok(`Still pending: "${data.question}" — nobody has answered. Do not assume consent.`);
      }
      if (data.status === "EXPIRED") {
        return ok(`Expired unanswered: "${data.question}". That is not a yes and not a no.`);
      }
      if (data.status === "FAILED") {
        return ok(
          `Never delivered: "${data.question}". Nobody was asked, so this is not an answer. whatsapp_get_message with ${data.message_id} says why.`,
        );
      }
      const chosen = data.options.find((option) => option.id === data.chosen_option_id);
      return ok(
        `Answered "${chosen?.label ?? data.chosen_option_id ?? "unknown"}" (${data.chosen_option_id ?? "?"}) by ${data.answered_by ?? "unknown"} at ${data.answered_at ?? "unknown"}.`,
      );
    },
  },
  {
    name: "whatsapp_read_events",
    title: "Read a number's event log",
    description:
      "The event log for a channel. Entries typed WebhookReceived are Meta's notifications exactly as sent: inbound messages, delivery receipts, template decisions. The others (MessageQueued, MessageFailed, TemplateSubmitted and so on) are our own records of what happened here. Use it when a status does not explain itself and you need the original. HONEST LIMIT: it shows the channel's twenty OLDEST entries, oldest first, so on a number with more history than that a recent event is not in it.",
    covers: ["events.list"],
    inputSchema: { channel_id: z.string().describe("From whatsapp_list_channels.") },
    run: async (whatkit, args) => {
      const { data, error } = await whatkit.events.list(String(args["channel_id"]));
      if (error) return failed(error.code, error.message);
      if (data.data.length === 0) return ok("No events on that channel yet.");
      return ok(
        data.data
          .slice(0, 20)
          .map((event) => `${event.occurred_at} ${event.type}\n${JSON.stringify(event.payload)}`)
          .join("\n\n"),
      );
    },
  },
];
