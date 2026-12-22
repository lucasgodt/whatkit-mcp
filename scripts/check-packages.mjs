/**
 * What a stranger gets from npm, checked before anybody can get it.
 *
 * Inside this repo both packages run from TypeScript source; the published
 * ones run from `dist`, through `publishConfig`. Nothing else here ever
 * executes that second shape, so this packs both, installs the tarballs in
 * an empty project and uses them. It publishes nothing.
 *
 * Not part of `verify`: it installs from the npm registry, and a gate that
 * fails when the network does teaches people to skip gates.
 */
import { execFileSync, spawn } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { clearTimeout, setTimeout } from "node:timers";

const work = mkdtempSync(join(tmpdir(), "whatkit-pack-"));
const run = (command, args, cwd = work) =>
  execFileSync(command, args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] });
const assert = (condition, message) => {
  if (!condition) throw new Error(message);
};

try {
  const manifests = {};
  for (const name of ["sdk", "mcp"]) {
    // One after the other: packing the server rebuilds the client.
    run("pnpm", ["pack", "--out", join(work, `${name}.tgz`)], join("packages", name));
    const files = run("tar", ["-tzf", `${name}.tgz`]).trim().split("\n");
    const stray = files.filter((file) => !/^package\/(dist\/.+\.(js|d\.ts)|package\.json|README\.md|LICENSE)$/.test(file));
    assert(stray.length === 0, `${name} would ship ${stray.join(", ")}`);
    assert(files.includes("package/LICENSE"), `${name} has no LICENSE`);

    const manifest = JSON.parse(run("tar", ["-xzOf", `${name}.tgz`, "package/package.json"]));
    assert(!JSON.stringify(manifest.dependencies ?? {}).includes("workspace:"), `${name} depends on the workspace`);
    assert(!JSON.stringify([manifest.exports, manifest.bin ?? {}]).includes("src/"), `${name} points at source`);
    manifests[name] = manifest;
    console.log(`  ${manifest.name}@${manifest.version}: ${String(files.length)} files`);
  }

  writeFileSync(join(work, "package.json"), JSON.stringify({ name: "consumer", private: true, type: "module" }));
  run("npm", ["install", "--silent", "--no-audit", "--no-fund", "./sdk.tgz", "./mcp.tgz", "typescript@5", "@types/node@22"]);

  // The types, as a strict project reads them, and the client, for real.
  writeFileSync(
    join(work, "use.ts"),
    `import { WhatKit, verifyWebhookSignature, type SendMessageBody } from "@whatkit/sdk";
import { createServer, SERVER_VERSION } from "@whatkit/mcp";
const body: SendMessageBody = { channel_id: "c", to: "+5511999999999", content: { type: "text", body: "oi" } };
let seen = "";
const whatkit = new WhatKit("zk_test", {
  fetch: async (url) => { seen = String(url); return new Response(JSON.stringify({ id: "m-1", status: "QUEUED" }), { status: 202 }); },
});
const { data, error } = await whatkit.messages.send(body, "key-1");
if (error || data.id !== "m-1" || !seen.endsWith("/v1/messages")) throw new Error("the client did not send");
if (verifyWebhookSignature("{}", "nope", "secret").valid) throw new Error("a bad signature passed");
createServer({ apiKey: "zk_test" });
console.log(SERVER_VERSION);
`,
  );
  run("npx", ["tsc", "--strict", "--target", "es2022", "--module", "nodenext", "--types", "node", "use.ts"]);
  const reported = run(process.execPath, ["use.js"]).trim();
  assert(reported === manifests.mcp.version, `the server says ${reported}, its package says ${manifests.mcp.version}`);
  console.log("  client: typed, sends, verifies signatures");

  const count = async (env) => {
    const child = spawn(join(work, "node_modules", ".bin", "whatkit-mcp"), [], {
      env: { PATH: process.env.PATH, ...env },
      stdio: ["pipe", "pipe", "ignore"],
    });
    const killed = setTimeout(() => child.kill(), 15_000);
    const send = (message) => child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", ...message })}\n`);
    send({ id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "check", version: "0" } } });
    send({ method: "notifications/initialized" });
    send({ id: 2, method: "tools/list" });
    let buffered = "";
    try {
      for await (const chunk of child.stdout) {
        buffered += String(chunk);
        for (const line of buffered.split("\n").slice(0, -1)) {
          const message = JSON.parse(line);
          if (message.id === 2) return message.result.tools.length;
        }
      }
      throw new Error("the server exited without listing its tools");
    } finally {
      clearTimeout(killed);
      child.kill();
    }
  };
  const [keyless, full] = await Promise.all([count({}), count({ WHATKIT_API_KEY: "zk_test" })]);
  assert(keyless === 1 && full > 1, `expected 1 tool without a key and all of them with one; got ${String(keyless)} and ${String(full)}`);
  assert(readFileSync(join(work, "node_modules/@whatkit/mcp/dist/bin.js"), "utf8").startsWith("#!"), "the bin lost its shebang");
  console.log(`  server: starts from its bin, ${String(full)} tools with a key, 1 without`);
  console.log("✔ packages: both install and run from their tarballs. Nothing was published.");
} finally {
  rmSync(work, { recursive: true, force: true });
}
