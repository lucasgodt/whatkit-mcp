import { createServer } from "node:http";
import { verifyWebhookSignature, type WhatKitEvent } from "@whatkit/sdk";

const secret = process.env["WHATKIT_WEBHOOK_SECRET"] ?? "";

createServer((request, response) => {
  const chunks: Buffer[] = [];
  request.on("data", (chunk: Buffer) => chunks.push(chunk));
  request.on("end", () => {
    // O corpo bruto: a assinatura cobre os bytes, não o JSON.
    const rawBody = Buffer.concat(chunks).toString("utf8");
    const check = verifyWebhookSignature(
      rawBody,
      request.headers["x-whatkit-signature"] as string | undefined,
      secret,
    );
    if (!check.valid) {
      response.writeHead(401).end(check.reason);
      return;
    }

    // Responda primeiro e trabalhe depois: entregas lentas são repetidas.
    response.writeHead(200).end();

    const event = JSON.parse(rawBody) as WhatKitEvent;
    if (event.type !== "approval.answered") return;

    const approvalId = String(event.data["approvalId"]);
    if (event.data["chosenOptionId"] === "aprovar") {
      console.log(`${approvalId}: aprovado, pode executar`);
    } else {
      console.log(`${approvalId}: recusado, não execute`);
    }
  });
}).listen(3000);
