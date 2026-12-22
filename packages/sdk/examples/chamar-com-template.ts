import { WhatKit } from "@whatkit/sdk";

const whatkit = new WhatKit(process.env["WHATKIT_API_KEY"] ?? "");

// Um template seu, já aprovado pela Meta, com um botão de resposta rápida.
const { data, error } = await whatkit.messages.send(
  {
    channel_id: process.env["WHATKIT_CHANNEL_ID"] ?? "",
    to: "+5511999999999",
    content: { type: "template", name: "decisao_pendente", language: "pt_BR" },
  },
  "aviso-reembolso-4471",
);

if (error) {
  console.error(`${error.code}: ${error.message}`);
} else {
  console.log(`na fila: ${data.id}`);
}
