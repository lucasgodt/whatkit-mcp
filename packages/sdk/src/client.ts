import type { Requester, RequestSpec, Result, WhatKitError } from "./request.js";
import {
  ApprovalsResource,
  InvitesResource,
  ChannelsResource,
  ConversationsResource,
  EventsResource,
  MessagesResource,
  OnboardingResource,
  SessionsResource,
  TemplatesResource,
  TenantsResource,
} from "./generated.js";

export interface WhatKitOptions {
  /** Override for a sandbox or a local run. */
  readonly baseUrl?: string;
  /** Anything `fetch`-shaped: undici, a test double, a proxying wrapper. */
  readonly fetch?: typeof fetch;
  /** How long to wait before giving up on one request. Default 30s. */
  readonly timeoutMs?: number;
}

const DEFAULT_BASE_URL = "https://whatkit.dev";
const DEFAULT_TIMEOUT_MS = 30_000;

/**
 * ```ts
 * const whatkit = new WhatKit(process.env.WHATKIT_API_KEY);
 *
 * const { data, error } = await whatkit.messages.send({
 *   channel_id: "ch_...",
 *   to: "+5511999999999",
 *   content: { type: "text", body: "your order is on its way" },
 * });
 * ```
 *
 * Zero dependencies, on purpose: this package is the thing a stranger
 * installs before deciding whether to trust us, and every transitive
 * dependency is something else they have to trust.
 */
export class WhatKit {
  readonly tenants: TenantsResource;
  readonly approvals: ApprovalsResource;
  readonly invites: InvitesResource;
  readonly sessions: SessionsResource;
  readonly channels: ChannelsResource;
  readonly messages: MessagesResource;
  readonly templates: TemplatesResource;
  readonly events: EventsResource;
  readonly conversations: ConversationsResource;
  readonly onboarding: OnboardingResource;

  private readonly baseUrl: string;
  private readonly fetch: typeof fetch;
  private readonly timeoutMs: number;

  constructor(
    private readonly apiKey: string,
    options: WhatKitOptions = {},
  ) {
    this.baseUrl = (options.baseUrl ?? DEFAULT_BASE_URL).replace(/\/$/, "");
    this.fetch = options.fetch ?? globalThis.fetch;
    this.timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;

    const request = this.request.bind(this) as Requester;
    this.tenants = new TenantsResource(request);
    this.approvals = new ApprovalsResource(request);
    this.invites = new InvitesResource(request);
    this.sessions = new SessionsResource(request);
    this.channels = new ChannelsResource(request);
    this.onboarding = new OnboardingResource(request);
    this.messages = new MessagesResource(request);
    this.templates = new TemplatesResource(request);
    this.events = new EventsResource(request);
    this.conversations = new ConversationsResource(request);
  }

  private async request<T>(spec: RequestSpec): Promise<Result<T>> {
    const url = new URL(`${this.baseUrl}${spec.path}`);
    // The undefined guards here and below cover an optional parameter,
    // which the generator can emit but no operation uses yet. `pnpm run
    // mutation` therefore reports them as survivors; they are unreachable
    // today, not untested. Deleting them would make the first optional
    // parameter send the string "undefined" to a tenant's API.
    for (const [key, value] of Object.entries(spec.query ?? {})) {
      if (value !== undefined) url.searchParams.set(key, value);
    }

    const headers: Record<string, string> = {
      authorization: `Bearer ${this.apiKey}`,
      accept: "application/json",
    };
    for (const [key, value] of Object.entries(spec.headers ?? {})) {
      if (value !== undefined) headers[key] = value;
    }
    if (spec.body !== undefined) headers["content-type"] = "application/json";

    const abort = new AbortController();
    const timer = setTimeout(() => {
      abort.abort();
    }, this.timeoutMs);

    let response: Response;
    try {
      response = await this.fetch(url.toString(), {
        method: spec.method,
        headers,
        ...(spec.body !== undefined && { body: JSON.stringify(spec.body) }),
        signal: abort.signal,
      });
    } catch (cause) {
      // The request never arrived, so there is no status and no code from
      // us. Saying so plainly beats inventing a 500 the server never sent.
      return {
        data: null,
        error: {
          code: abort.signal.aborted ? "TIMEOUT" : "NETWORK_ERROR",
          message: cause instanceof Error ? cause.message : "the request could not be sent",
        },
      };
    } finally {
      clearTimeout(timer);
    }

    const text = await response.text();
    // The empty check is redundant with safeJson (JSON.parse("") throws and
    // lands on null either way) and reads more honestly than relying on it.
    const parsed: unknown = text === "" ? null : safeJson(text);

    if (!response.ok) {
      return { data: null, error: errorFrom(parsed, response.status) };
    }

    return { data: parsed as T, error: null };
  }
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/**
 * Every refusal from this API is `{ error: { code, message } }`. When the
 * body is not that — a proxy's HTML error page, a gateway timeout — the
 * status is all there is, and pretending otherwise would hand the caller a
 * code that came from nowhere.
 */
function errorFrom(body: unknown, status: number): WhatKitError {
  const error = (body as { error?: { code?: unknown; message?: unknown } } | null)?.error;
  const code = typeof error?.code === "string" ? error.code : `HTTP_${String(status)}`;
  const message =
    typeof error?.message === "string" ? error.message : `the request failed with ${String(status)}`;
  return { code, message, status };
}
