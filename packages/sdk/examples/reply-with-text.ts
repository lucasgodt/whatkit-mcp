import { WhatKit } from "@whatkit/sdk";

const whatkit = new WhatKit(process.env["WHATKIT_API_KEY"] ?? "");

// Free-form text reaches someone who messaged you in the last 24 hours.
// Outside that window Meta refuses it, and the refusal arrives with Meta's
// own sentence — `error.detail` on the `message.failed` webhook.
const { data, error } = await whatkit.messages.send(
  {
    channel_id: process.env["WHATKIT_CHANNEL_ID"] ?? "",
    to: "+5511999999999",
    content: { type: "text", body: "seu pedido saiu para entrega" },
  },
  // Unique per intended send: a retried network call must not become a
  // second message on somebody's phone.
  "order-4471",
);

if (error) {
  console.error(`${error.code}: ${error.message}`);
} else {
  console.log(`${data.id} is ${data.status}`);
}
