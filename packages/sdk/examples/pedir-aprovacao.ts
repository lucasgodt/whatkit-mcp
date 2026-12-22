import { WhatKit } from "@whatkit/sdk";

const whatkit = new WhatKit(process.env["WHATKIT_API_KEY"] ?? "");

const { data, error } = await whatkit.approvals.request(
  {
    channel_id: process.env["WHATKIT_CHANNEL_ID"] ?? "",
    to: "+5511999999999",
    question: "Aprovar reembolso de R$ 240 para o pedido 4471?",
    options: [
      { id: "aprovar", label: "Aprovar" },
      { id: "recusar", label: "Recusar" },
    ],
    // Depois de 30 minutos, um toque atrasado é ignorado.
    expires_at: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
  },
  // Chave de idempotência: repetir a chamada não pergunta duas vezes.
  "reembolso-4471",
);

if (error) {
  console.error(`${error.code}: ${error.message}`);
} else {
  // Guarde o id junto do que está esperando a decisão.
  console.log(`perguntado: ${data.id}`);
}
