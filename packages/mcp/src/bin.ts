#!/usr/bin/env node
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { createServer } from "./server.js";

/**
 * stdio, because that is how a desktop client starts an MCP server: it
 * spawns the process and speaks JSON-RPC over the pipe.
 *
 * Nothing may write to stdout except the protocol. A stray console.log here
 * is a parse error on the other side, and it presents as the server being
 * "broken" with no clue why — which is why every message below goes to
 * stderr.
 */
const apiKey = process.env["WHATKIT_API_KEY"];
const baseUrl = process.env["WHATKIT_BASE_URL"];

/**
 * No key is not a fatal error. It used to exit(1), which reaches the model
 * as a dead server and leaves it with nothing to say to the person in front
 * of it. Now it starts with a single tool that explains how to get one —
 * the agent is already in a conversation with a human, and that is the
 * human-in-the-loop channel before any WhatsApp exists.
 */
const server = createServer({
  ...(apiKey !== undefined && apiKey !== "" && { apiKey }),
  ...(baseUrl !== undefined && { baseUrl }),
});

await server.connect(new StdioServerTransport());
console.error(
  apiKey === undefined || apiKey === ""
    ? "whatkit mcp server ready — no WHATKIT_API_KEY, so only whatsapp_get_started is available"
    : "whatkit mcp server ready",
);
