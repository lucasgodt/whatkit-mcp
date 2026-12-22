import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { WhatKit } from "@whatkit/sdk";
import { SIGNUP_TOOL, TOOLS } from "./tools.js";

export interface ServerOptions {
  /**
   * Absent or empty starts the server in bootstrap mode: one tool, which
   * tells an agent how to get a person to create an account. A process that
   * exits instead reaches the model as "the server is broken", which is the
   * least useful true thing it could be told.
   */
  readonly apiKey?: string;
  readonly baseUrl?: string;
  /** Anything fetch-shaped — a corporate proxy, a recording double. */
  readonly fetch?: typeof fetch;
  /** Injectable so tests can drive the tools without a network. */
  readonly client?: WhatKit;
}

export const SERVER_NAME = "whatkit";
export const SERVER_VERSION = "0.1.1";

/**
 * The whole server: a WhatKit client and the tool table wrapped around it.
 *
 * Thin on purpose. ADR-0010 put the SDK before this precisely so the MCP
 * layer would be a translation and not a second implementation — every
 * handler here is one SDK call and a sentence for a model to read.
 */
export function createServer(options: ServerOptions): McpServer {
  const bootstrapping = options.apiKey === undefined || options.apiKey === "";

  const whatkit =
    options.client ??
    new WhatKit(options.apiKey ?? "", {
      // Spread rather than assigned: `exactOptionalPropertyTypes` means an
      // explicit `undefined` is not the same as an absent key.
      ...(options.baseUrl !== undefined && { baseUrl: options.baseUrl }),
      ...(options.fetch !== undefined && { fetch: options.fetch }),
    });

  const server = new McpServer({ name: SERVER_NAME, version: SERVER_VERSION });

  // One tool, or all of them. Registering the full set without a key would
  // offer a model a table of things that cannot work, and it would try them.
  for (const tool of bootstrapping ? [SIGNUP_TOOL] : TOOLS) {
    server.registerTool(
      tool.name,
      {
        title: tool.title,
        description: tool.description,
        inputSchema: tool.inputSchema,
      },
      // Mapped rather than returned straight through: the SDK's result type
      // carries an index signature, and widening ours to match would make
      // every tool's return type unable to catch a typo.
      async (args: Record<string, unknown>) => {
        const result = await tool.run(whatkit, args);
        return {
          content: result.content.map((part) => ({ type: part.type, text: part.text })),
          ...(result.isError === true && { isError: true }),
        };
      },
    );
  }

  return server;
}
