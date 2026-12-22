import { createServer } from "node:http";
import { verifyWebhookSignature, type WhatKitEvent } from "@whatkit/sdk";

const secret = process.env["WHATKIT_WEBHOOK_SECRET"] ?? "";

createServer((request, response) => {
  const chunks: Buffer[] = [];
  request.on("data", (chunk: Buffer) => chunks.push(chunk));
  request.on("end", () => {
    // The RAW body. Re-serializing parsed JSON changes bytes, and the
    // signature covers bytes.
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

    const event = JSON.parse(rawBody) as WhatKitEvent;

    // Answer first, work afterwards: we retry anything you are slow to
    // acknowledge, and a slow handler turns one event into five.
    response.writeHead(200).end();

    switch (event.type) {
      case "message.received":
        console.log(`${String(event.data["from"])} said ${JSON.stringify(event.data["text"])}`);
        break;
      case "message.failed":
        // `error` is Meta's own sentence. A send Meta never accepted has no
        // `error`, and says why in `reason`.
        console.error(event.data["error"] ?? event.data["reason"]);
        break;
      default:
        console.log(`${event.type} ${event.id}`);
    }
  });
}).listen(3000);
