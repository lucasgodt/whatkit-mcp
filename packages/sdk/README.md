# @whatkit/sdk

The official WhatsApp Cloud API, typed.

```bash
npm install @whatkit/sdk
```

```ts
import { WhatKit } from "@whatkit/sdk";

const whatkit = new WhatKit(process.env["WHATKIT_API_KEY"] ?? "");

const { data, error } = await whatkit.messages.send(
  {
    channel_id: "8a4d2c70-...",
    to: "+5511999999999",
    content: { type: "text", body: "seu pedido saiu para entrega" },
  },
  "order-4471", // idempotency key
);

if (error) console.error(error.code, error.message);
else console.log(data.id, data.status); // 3f0c9b1e-..., QUEUED
```

That is the whole setup. No client builder, no config file, no plugin.

## Why the idempotency key is not optional

Because a retried network call is a second message to a real person's phone.
The key is yours to choose — an order number, a job id, anything unique to
the intent — and sending twice with the same one returns the original
message instead of a new one.

## Errors are returned, not thrown

```ts
const { data, error } = await whatkit.templates.create({ ... });
if (error) {
  if (error.code === "TEMPLATE_EXAMPLES_REQUIRED") { /* ... */ }
}
```

`error.code` is a stable `UPPER_SNAKE` contract you can branch on.
`error.message` is prose for a human and may change — never switch on it.

A client that throws makes every caller wrap every call, which is how a
`catch {}` that swallows a real refusal gets written. This one puts the
question where the answer is known.

## Receiving webhooks

Configure an endpoint once and keep the secret it returns:

```ts
const { data } = await whatkit.channels.configureWebhook("8a4d2c70-...", {
  url: "https://api.yourapp.com/webhooks/whatkit",
});
// data.secret — "whsec_…", shown exactly once
```

Every call issues a new secret and retires the previous one, even when only
the URL changes.

Then verify what arrives:

```ts
import { verifyWebhookSignature, type WhatKitEvent } from "@whatkit/sdk";

app.post("/webhooks/whatkit", express.raw({ type: "*/*" }), (req, res) => {
  const result = verifyWebhookSignature(
    req.body.toString("utf8"),          // the RAW body, not the parsed one
    req.header("x-whatkit-signature"),
    process.env["WHATKIT_WEBHOOK_SECRET"] ?? "",
  );
  if (!result.valid) return res.status(401).send(result.reason);

  const event = JSON.parse(req.body.toString("utf8")) as WhatKitEvent;
  switch (event.type) {
    case "message.received":  /* ... */ break;
    case "message.failed":    /* data.error.detail, or data.reason if Meta never accepted it */ break;
  }
  res.sendStatus(200);
});
```

Verify the **raw** body. Re-serializing parsed JSON changes bytes — key
order, spacing, number formatting — and the signature covers bytes.

Delivery is at-least-once by design. Every event carries an `id` that stays
the same across our retries, so deduplicate on it. A message, status or
template notification that Meta itself sends twice keeps its id too; number
quality, account and unmodelled-field notifications carry no identity from
Meta, so a repeat of one arrives under a new id.
`X-WhatKit-Delivery-Attempt` tells you which try you are looking at.

## What you get on `message.failed`

Meta's `message` field is a category — "Invalid parameter" covers a dozen
unrelated mistakes — and the sentence that answers your question lives in a
different field, spelled differently depending on which Meta surface spoke.
We collapse them:

```json
{
  "type": "message.failed",
  "data": {
    "message_id": "wamid.HBg...",
    "status": "failed",
    "error": {
      "code": 131047,
      "title": "Janela de 24 horas encerrada",
      "detail": "Use um template para reabrir a conversa.",
      "href": "https://developers.facebook.com/docs/..."
    }
  }
}
```

That is a message Meta accepted and then failed. If Meta refused the send
outright, or our retries ran out, there is no wamid: `data` carries
`messageId` (our id), `status: "FAILED"` and `reason`, without `error`.
`client_reference` is on both shapes when you set one.

## Honest notes

- **You bring your own Meta credentials.** WhatKit never resells message
  fees; Meta bills you directly for what you send. We charge for the
  software layer.
- **Zero dependencies.** This package installs nothing else. It is the thing
  you install before deciding whether to trust us, and every transitive
  dependency would be something else you have to trust.
- **The types and methods are generated from the same document the API
  serves** at `https://whatkit.dev/openapi.json`, and a build gate fails if
  the two ever disagree. If a method in the client does not exist on the API,
  the build that published it was red.
- **Not everything is here yet.** Images, video, documents, locations,
  reactions and interactive replies arrive as `webhook.unrecognized` with
  Meta's payload intact, rather than being dropped or half-modelled. Text,
  audio (`message.audio`) and template quick-reply taps
  (`message.button_reply`) are modelled.
