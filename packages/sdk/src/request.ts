/**
 * The transport every generated method calls. Hand-written, because this is
 * where the decisions live that a generator has no opinion about.
 *
 * Errors are RETURNED, not thrown. A failed send is an ordinary outcome of
 * talking to somebody else's network, and a client that throws makes every
 * caller wrap every call — which is how a `catch {}` swallowing a real
 * refusal gets written. `{ data, error }` forces the question at the call
 * site, where the answer is known.
 */
export interface WhatKitError {
  /**
   * The stable UPPER_SNAKE contract: `CHANNEL_TOKEN_INVALID`,
   * `TEMPLATE_NOT_APPROVED`, `WEBHOOK_ENDPOINT_INVALID`… Switch on this.
   */
  readonly code: string;
  /** Prose, for a human. It may change; never branch on it. */
  readonly message: string;
  /** Absent when the request never reached us at all. */
  readonly status?: number;
}

export type Result<T> =
  | { readonly data: T; readonly error: null }
  | { readonly data: null; readonly error: WhatKitError };

export interface RequestSpec {
  readonly method: string;
  readonly path: string;
  readonly body?: unknown;
  readonly query?: Readonly<Record<string, string | undefined>>;
  readonly headers?: Readonly<Record<string, string | undefined>>;
}

export type Requester = <T>(spec: RequestSpec) => Promise<Result<T>>;
