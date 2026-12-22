import { WhatKit } from "@whatkit/sdk";

const whatkit = new WhatKit(process.env["WHATKIT_API_KEY"] ?? "");

// Reaches someone who wrote to your number in the last 24 hours — this asks
// people, it does not start conversations. The answer arrives as an
// `approval.answered` webhook; nothing here blocks waiting for it.
const { data, error } = await whatkit.approvals.request(
  {
    channel_id: process.env["WHATKIT_CHANNEL_ID"] ?? "",
    to: "+5511999999999",
    question: "Aprovar reembolso de R$ 240 para o pedido 4471?",
    options: [
      { id: "approve", label: "Aprovar" },
      { id: "reject", label: "Recusar" },
    ],
    // Optional. Without it the approval waits indefinitely; with it, an
    // answer that arrives late is ignored rather than becoming the outcome.
    expires_at: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
  },
  "refund-4471",
);

if (error) {
  console.error(`${error.code}: ${error.message}`);
} else {
  console.log(`asked: ${data.id}`);
}
