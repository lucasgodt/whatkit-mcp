import { WhatKit } from "@whatkit/sdk";

const whatkit = new WhatKit(process.env["WHATKIT_API_KEY"] ?? "");
const channelId = process.env["WHATKIT_CHANNEL_ID"] ?? "";

// Meta reviews templates asynchronously, so this returns PENDING and the
// decision arrives later as a `template.status_updated` webhook.
const { data, error } = await whatkit.templates.create({
  channel_id: channelId,
  name: "pedido_a_caminho",
  category: "UTILITY",
  language: "pt_BR",
  body: "Olá {{1}}, seu pedido {{2}} saiu para entrega.",
  // One example per placeholder. Without them Meta refuses the submission
  // as INVALID_FORMAT, an error that does not mention examples.
  example_values: ["Ana", "4471"],
});

if (error) {
  console.error(`${error.code}: ${error.message}`);
} else {
  console.log(`${data.name} is ${data.status}`);
}

const { data: templates } = await whatkit.templates.list(channelId);
for (const template of templates?.data ?? []) {
  console.log(template.name, template.status, template.rejection_reason ?? "");
}
