import { WhatKit } from "@whatkit/sdk";

const whatkit = new WhatKit(process.env["WHATKIT_API_KEY"] ?? "");

// O id que approvals.request devolveu.
const { data, error } = await whatkit.approvals.get(process.env["APPROVAL_ID"] ?? "");

if (error) {
  console.error(`${error.code}: ${error.message}`);
} else if (data.status === "ANSWERED" && data.chosen_option_id === "aprovar") {
  console.log("aprovado: pode executar");
} else {
  // PENDING, EXPIRED, FAILED ou recusado: nenhum deles é um sim.
  console.log(`não execute: ${data.status}`);
}
