import { WhatKit } from "@whatkit/sdk";

const whatkit = new WhatKit(process.env["WHATKIT_API_KEY"] ?? "");

// `hello_world` is pre-approved on every new WhatsApp Business Account, so
// it is the one send that works before anyone has messaged you. Free-form
// text needs an open 24-hour window; a template does not.
const { data, error } = await whatkit.messages.send(
  {
    channel_id: process.env["WHATKIT_CHANNEL_ID"] ?? "",
    to: process.env["YOUR_OWN_NUMBER"] ?? "",
    content: { type: "template", name: "hello_world", language: "en_US" },
  },
  "first-send",
);

if (error) {
  console.error(`${error.code}: ${error.message}`);
} else {
  console.log(`${data.id} is ${data.status}`);
}
