# @whatkit/mcp

[![WhatKit MCP server on Glama](https://glama.ai/mcp/servers/lucasgodt/whatkit-mcp/badges/score.svg)](https://glama.ai/mcp/servers/lucasgodt/whatkit-mcp)

WhatsApp for your agent: send messages, read what came back, and **ask a
person before doing something you cannot undo.**

```json
{
  "mcpServers": {
    "whatkit": {
      "command": "npx",
      "args": ["-y", "@whatkit/mcp"],
      "env": { "WHATKIT_API_KEY": "zk_live_..." }
    }
  }
}
```

## The tool worth installing this for

```
whatsapp_ask_person(
  channel_id: "8b1d6e04-52c7-4f3a-b0e9-6a7f1c93d258",
  to: "+5511999999999",
  question: "Aprovar reembolso de R$ 240 para o pedido 4471?",
  options: [{ id: "approve", label: "Aprovar" },
            { id: "reject",  label: "Recusar" }],
  idempotency_key: "refund-4471"
)
→ "Asked. Approval 3f0c9a52-7d1e-4b86-9a41-c2e85d60b7f3 is PENDING.
   Check it with whatsapp_check_answer, or continue and come back
   later — nobody is waiting on you here."
```

The person gets buttons in WhatsApp. The agent gets an id and its turn back.
`whatsapp_check_answer` says `PENDING`, `ANSWERED` with the option they
chose, `EXPIRED` — which is not a yes and not a no — or `FAILED` when the
question never reached them.

Nothing blocks, and nothing pretends silence is consent.

## Every tool

| Tool | What it does |
|---|---|
| `whatsapp_list_channels` | The numbers connected to this workspace, with their status |
| `whatsapp_check_number_health` | Why a number cannot send — a name in review, or `TOKEN_EXPIRED`, which a person fixes by reconnecting it in the dashboard |
| `whatsapp_check_onboarding` | What is left before this workspace can work |
| `whatsapp_read_profile` | The photo, About line and description people see |
| `whatsapp_update_profile` | Change them; what you leave out stays as it is |
| `whatsapp_request_display_name` | Ask Meta for a different display name — a review can stop the number sending |
| `whatsapp_check_window` | Whether one person can be written to freely right now |
| `whatsapp_list_conversations` | Who has written to a number, and whose window is still open |
| `whatsapp_send_message` | Plain text — 24-hour window applies |
| `whatsapp_send_template` | An approved template — the only way to reach someone cold |
| `whatsapp_get_message` | What happened to one send |
| `whatsapp_list_messages` | What was sent and what happened to it |
| `whatsapp_list_templates` | Templates submitted through this API, and Meta's verdict on each |
| `whatsapp_list_account_templates` | Every template the WhatsApp account holds, read from Meta |
| `whatsapp_browse_template_library` | Meta's ready-made templates |
| `whatsapp_adopt_template` | Create one of those in the account — Meta still reviews it |
| `whatsapp_create_template` | Submit your own for approval — how you reach people outside the window |
| `whatsapp_check_deliveries` | Whether your webhooks reached your endpoint |
| `whatsapp_ask_person` | Ask a human to decide, with buttons |
| `whatsapp_check_answer` | Whether they have decided yet |
| `whatsapp_read_events` | A number's event log, Meta's raw webhooks included |
| `whatsapp_invite_business` | Mint a link that onboards someone else's business |
| `whatsapp_list_invites` | Which invitations are outstanding, and what became of them |
| `whatsapp_revoke_invite` | Stop a link working |

Started without `WHATKIT_API_KEY`, the server offers none of these: only
`whatsapp_get_started`, which returns a signup link and what to say to the
person.

## What an agent cannot do here, on purpose

The rule is not "an agent might do something irreversible" — most of what
it does here is irreversible, starting with sending a message to a real
person. The rule is narrower: **an agent may do anything Meta allows on
your own WhatsApp Business Account.** What stays out is what is not that,
and the build fails if a new SDK operation lands in neither list:

- **Change where your webhooks are delivered.** Not a WhatsApp operation at
  all — it points our platform at a different URL, and an agent that can
  redirect your events can exfiltrate them.
- **Connect a number.** It pastes Meta credentials an agent does not have
  and should not be handed.
- **Create workspaces or open dashboard sessions.** That is our platform's
  account management, not anything on your WABA.
- **Manage API keys.** The API itself refuses an API key on those routes: a
  leaked key that can mint another survives its own revocation.
- **Read a webhook verify token.** It is a secret shared with Meta.

Two things the SDK does not have either, so neither do the tools: downloading
media somebody sent you (`GET /v1/media/{id}` over REST does it) and billing,
which only a signed-in person can touch.

## The rule that catches everyone

WhatsApp only delivers free-form text to someone who messaged you in the
last 24 hours. Outside that window Meta refuses it and you need an approved
template. Every sending tool says so in its own description, because a model
that does not know it will send, fail, and then guess at why.

## Honest notes

- **This is a translation layer over [`@whatkit/sdk`](https://www.npmjs.com/package/@whatkit/sdk).** Each tool is
  one SDK call and a sentence written for a model to read. If it cannot do
  something, the SDK is what should gain it — a customer calling the API
  deserves the same capability an agent has.
- **`whatsapp_check_answer` polls; there is no wait-for-reply.** A tool that
  blocked for minutes would hold a model's turn hostage. Ask, do something
  else, come back.
- **You bring your own Meta credentials.** Message fees are billed by Meta
  directly to the business that owns the number; WhatKit never resells them.

## On Glama

[WhatKit's page on Glama](https://glama.ai/mcp/servers/lucasgodt/whatkit-mcp) lists every tool with its schema, so you can
read what an agent would be given before installing anything.
