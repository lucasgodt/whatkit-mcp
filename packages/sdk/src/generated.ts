// GENERATED FILE — do not edit. `pnpm run sdk -- write` regenerates it,
// and `pnpm run sdk` fails the build when it is stale. The source of truth
// is apps/api/openapi.json, which is itself generated and gated (ADR-0011).
//
// Generated from WhatKit 0.1.0.
import type { Requester, Result } from "./request.js";

export interface CreateTenantBody {
  readonly email: string;
  readonly password: string;
  readonly workspace_name?: string;
}

export interface CreateTenantResult {
  readonly tenant_id: string;
  readonly email: string;
  readonly api_key: string;
}

export interface OpenSessionBody {
  readonly email: string;
  readonly password: string;
}

export interface OpenSessionResult {
  readonly email: string;
  readonly tenant_id: string;
  readonly claimed: boolean;
}

export interface CloseSessionResult {
  readonly ok: boolean;
}

export interface GetCurrentUserResult {
  readonly email: string;
  readonly tenant_id: string;
  readonly claimed: boolean;
}

export interface ListChannelsResult {
  readonly data: {
    readonly id: string;
    readonly status: "ACTIVE" | "TOKEN_EXPIRED";
    readonly verified_name: string | null;
    readonly display_phone_number: string | null;
    readonly quality_rating: string | null;
    readonly phone_number_id: string;
    readonly waba_id: string;
    readonly connected_at: string;
    readonly webhook_url: string | null;
    readonly webhooks_subscribed_at: string | null;
  }[];
}

export interface ConnectChannelBody {
  readonly waba_id: string;
  readonly phone_number_id: string;
  readonly access_token: string;
  readonly app_secret: string;
}

export interface ConnectChannelResult {
  readonly id: string;
  readonly webhooks_subscribed: boolean;
  readonly status: "ACTIVE" | "TOKEN_EXPIRED";
  readonly verified_name: string;
  readonly quality_rating: string;
  readonly webhook_path: string;
  readonly webhook_verify_token: string;
}

export interface ConfigureWebhookBody {
  readonly url: string;
}

export interface ConfigureWebhookResult {
  readonly url: string;
  readonly secret: string;
}

export interface GetWebhookSetupResult {
  readonly channel_id: string;
  readonly callback_url: string;
  readonly verify_token: string;
  readonly required_fields: string[];
}

export interface ListDeliveriesResult {
  readonly data: {
    readonly id: string;
    readonly type: string;
    readonly status: "PENDING" | "DELIVERED" | "FAILED" | "DEAD_LETTER";
    readonly attempts: number;
    readonly last_error: string | null;
    readonly source_event_id: string;
    readonly created_at: string;
    readonly updated_at: string;
  }[];
}

export interface GetMessageResult {
  readonly id: string;
  readonly to: string;
  readonly status: "QUEUED" | "SENT" | "DELIVERED" | "READ" | "FAILED";
  readonly kind: "text" | "template" | "audio" | "interactive";
  readonly reference: string;
  readonly channel_id: string;
  readonly client_reference: string | null;
  readonly wamid: string | null;
  readonly failure: Record<string, unknown> | null;
  readonly created_at: string;
  readonly updated_at: string;
}

export interface ListMessagesResult {
  readonly data: {
    readonly id: string;
    readonly to: string;
    readonly status: "QUEUED" | "SENT" | "DELIVERED" | "READ" | "FAILED";
    readonly kind: "text" | "template" | "audio" | "interactive";
    readonly reference: string;
    readonly channel_id: string;
    readonly client_reference: string | null;
    readonly wamid: string | null;
    readonly failure: Record<string, unknown> | null;
    readonly created_at: string;
    readonly updated_at: string;
  }[];
}

export interface SendMessageBody {
  readonly channel_id: string;
  readonly to: string;
  readonly client_reference?: string;
  readonly content: {
    readonly type: "text";
    readonly body: string;
  } | {
    readonly type: "template";
    readonly name: string;
    readonly language: string;
    readonly variables?: string[];
  } | {
    readonly type: "audio";
    readonly link: string;
  };
}

export interface SendMessageResult {
  readonly id: string;
  readonly status: "QUEUED" | "SENT" | "DELIVERED" | "READ" | "FAILED";
}

export interface CreateTemplateBody {
  readonly channel_id: string;
  readonly name: string;
  readonly category: string;
  readonly language: string;
  readonly body: string;
  readonly example_values?: string[];
  readonly buttons?: {
    readonly text: string;
  }[];
}

export interface CreateTemplateResult {
  readonly id: string;
  readonly name: string;
  readonly status: "PENDING" | "APPROVED" | "REJECTED" | "PAUSED" | "DISABLED";
  readonly rejection_reason: string | null;
  readonly variable_count: number;
}

export interface ListTemplatesResult {
  readonly data: {
    readonly id: string;
    readonly name: string;
    readonly language: string;
    readonly status: "PENDING" | "APPROVED" | "REJECTED" | "PAUSED" | "DISABLED";
    readonly category: string;
    readonly rejection_reason: string | null;
    readonly buttons: {
      readonly text: string;
    }[];
    readonly sendable: boolean;
  }[];
}

export interface ListAccountTemplatesResult {
  readonly data: {
    readonly meta_template_id: string;
    readonly name: string;
    readonly language: string;
    readonly category: string;
    readonly status: "PENDING" | "APPROVED" | "REJECTED" | "PAUSED" | "DISABLED";
    readonly body: string;
    readonly sendable: boolean;
  }[];
}

export interface ListTemplateLibraryResult {
  readonly data: {
    readonly id: string;
    readonly name: string;
    readonly language: string;
    readonly category: string;
    readonly topic: string | null;
    readonly usecase: string | null;
    readonly industry: string[];
    readonly header: string | null;
    readonly body: string;
    readonly body_param_types: string[];
    readonly button_types: string[];
    readonly adoptable: boolean;
  }[];
  readonly after: string | null;
}

export interface AdoptLibraryTemplateBody {
  readonly channel_id: string;
  readonly library_name: string;
  readonly language: string;
  readonly name?: string;
}

export interface AdoptLibraryTemplateResult {
  readonly template_id: string;
  readonly name: string;
  readonly category: string;
  readonly status: "PENDING" | "APPROVED" | "REJECTED" | "PAUSED" | "DISABLED";
}

export interface RequestApprovalBody {
  readonly channel_id: string;
  readonly to: string;
  readonly question: string;
  readonly options: {
    readonly id: string;
    readonly label: string;
  }[];
  readonly expires_at?: string;
}

export interface RequestApprovalResult {
  readonly id: string;
  readonly message_id: string;
  readonly status: "PENDING" | "ANSWERED" | "EXPIRED" | "FAILED";
}

export interface ListApprovalsResult {
  readonly data: {
    readonly id: string;
    readonly status: "PENDING" | "ANSWERED" | "EXPIRED" | "FAILED";
    readonly question: string;
    readonly options: {
      readonly id: string;
      readonly label: string;
    }[];
    readonly channel_id: string;
    readonly message_id: string;
    readonly chosen_option_id: string | null;
    readonly answered_by: string | null;
    readonly answered_at: string | null;
    readonly expires_at: string | null;
    readonly created_at: string;
  }[];
}

export interface GetApprovalResult {
  readonly id: string;
  readonly status: "PENDING" | "ANSWERED" | "EXPIRED" | "FAILED";
  readonly question: string;
  readonly options: {
    readonly id: string;
    readonly label: string;
  }[];
  readonly channel_id: string;
  readonly message_id: string;
  readonly chosen_option_id: string | null;
  readonly answered_by: string | null;
  readonly answered_at: string | null;
  readonly expires_at: string | null;
  readonly created_at: string;
}

export interface GetChannelHealthResult {
  readonly channel_id: string;
  readonly can_send: boolean;
  readonly problems: {
    readonly code: "NAME_PENDING" | "NAME_DECLINED" | "NOT_VERIFIED" | "NOT_REGISTERED" | "TOKEN_EXPIRED" | "UNCONFIRMED" | "META_UNREACHABLE";
    readonly detail: string;
  }[];
  readonly quality_rating: string | null;
}

export interface GetChannelProfileResult {
  readonly channel_id: string;
  readonly about: string | null;
  readonly description: string | null;
  readonly email: string | null;
  readonly websites: string[];
  readonly vertical: string | null;
  readonly picture_url: string | null;
}

export interface UpdateChannelProfileBody {
  readonly about?: string | null;
  readonly description?: string | null;
  readonly email?: string | null;
  readonly website?: string | null;
  readonly vertical?: string | null;
  readonly picture_url?: string;
}

export interface UpdateChannelProfileResult {
  readonly channel_id: string;
  readonly about: string | null;
  readonly description: string | null;
  readonly email: string | null;
  readonly websites: string[];
  readonly vertical: string | null;
  readonly picture_url: string | null;
}

export interface RequestDisplayNameBody {
  readonly name: string;
}

export interface RequestDisplayNameResult {
  readonly channel_id: string;
  readonly requested: string;
  readonly new_name_status: string;
}

export interface GetOnboardingResult {
  readonly channel_id: string | null;
  readonly remaining: number;
  readonly steps: {
    readonly id: "channel_connected" | "number_can_send" | "template_approved" | "first_message_sent" | "meta_payment_method" | "card_on_file" | "webhook_pointed";
    readonly state: "done" | "todo" | "waiting" | "unknown";
    readonly optional: boolean;
    readonly reason: "NO_CHANNEL" | "NO_TEMPLATE" | "TEMPLATE_IN_REVIEW" | "NO_MESSAGE" | "NO_CARD" | "NO_WEBHOOK" | "NOT_VERIFIABLE_WITHOUT_BSP" | "NAME_PENDING" | "NAME_DECLINED" | "NOT_VERIFIED" | "NOT_REGISTERED" | "TOKEN_EXPIRED" | "UNCONFIRMED" | "META_UNREACHABLE" | null;
    readonly detail: string | null;
  }[];
}

export interface ListConversationsResult {
  readonly data: {
    readonly contact: string;
    readonly last_inbound_at: string | null;
    readonly window_open: boolean;
  }[];
}

export interface GetConversationResult {
  readonly contact: string;
  readonly last_inbound_at: string | null;
  readonly window_open: boolean;
}

export interface ListEventsResult {
  readonly data: {
    readonly id: string;
    readonly type: string;
    readonly occurred_at: string;
    readonly payload: Record<string, unknown>;
  }[];
}

export interface CreateInviteBody {
  readonly label: string;
  readonly expires_in_hours?: number;
}

export interface CreateInviteResult {
  readonly id: string;
  readonly label: string;
  readonly status: "PENDING" | "REDEEMED" | "EXPIRED";
  readonly created_at: string;
  readonly expires_at: string;
  readonly redeemed_tenant_id: string | null;
  readonly url: string;
}

export interface ListInvitesResult {
  readonly data: {
    readonly id: string;
    readonly label: string;
    readonly status: "PENDING" | "REDEEMED" | "EXPIRED";
    readonly created_at: string;
    readonly expires_at: string;
    readonly redeemed_tenant_id: string | null;
  }[];
}

export interface RevokeInviteResult {
  readonly ok: boolean;
}

export interface ResolveInviteResult {
  readonly label: string;
}

export interface CompleteEmbeddedSignupBody {
  readonly code: string;
  readonly waba_id: string;
  readonly phone_number_id: string;
  readonly invite_token?: string;
}

export interface CompleteEmbeddedSignupResult {
  readonly tenant_id: string;
  readonly channel_id: string;
  readonly created: boolean;
  readonly registered: boolean;
  readonly webhooks_subscribed: boolean;
  readonly api_key: string | null;
}

export interface ListApiKeysResult {
  readonly data: {
    readonly id: string;
    readonly name: string;
    readonly environment: "live" | "test";
    readonly prefix: string;
    readonly created_at: string;
    readonly last_used_at: string | null;
    readonly revoked_at: string | null;
  }[];
}

export interface IssueApiKeyBody {
  readonly name: string;
  readonly environment?: "live" | "test";
}

export interface IssueApiKeyResult {
  readonly id: string;
  readonly name: string;
  readonly environment: "live" | "test";
  readonly prefix: string;
  readonly created_at: string;
  readonly last_used_at: string | null;
  readonly revoked_at: string | null;
  readonly key: string;
}

export interface RevokeApiKeyResult {
  readonly ok: boolean;
}

export class TenantsResource {
  readonly #request: Requester;

  constructor(request: Requester) {
    this.#request = request;
  }

  /**
   * Create a workspace, a user, a session and the first API key
   *
   * Self-service signup, in one call. The `api_key` is returned exactly once and no endpoint will repeat it. Rate limited per source.
   */
  create(body: CreateTenantBody): Promise<Result<CreateTenantResult>> {
    return this.#request<CreateTenantResult>({ method: "POST", path: "/v1/tenants", body });
  }
}

export class SessionsResource {
  readonly #request: Requester;

  constructor(request: Requester) {
    this.#request = request;
  }

  /**
   * Sign in
   *
   * Sets an httpOnly session cookie. The token is never in the body: a token JavaScript can read is a token an injected script can take.
   */
  open(body: OpenSessionBody): Promise<Result<OpenSessionResult>> {
    return this.#request<OpenSessionResult>({ method: "POST", path: "/v1/sessions", body });
  }

  /**
   * Sign out
   *
   * 200 whether or not the token was live — signing out twice is the same wish.
   */
  close(): Promise<Result<CloseSessionResult>> {
    return this.#request<CloseSessionResult>({ method: "DELETE", path: "/v1/sessions" });
  }

  /**
   * Who this session belongs to
   */
  me(): Promise<Result<GetCurrentUserResult>> {
    return this.#request<GetCurrentUserResult>({ method: "GET", path: "/v1/me" });
  }
}

export class ChannelsResource {
  readonly #request: Requester;

  constructor(request: Requester) {
    this.#request = request;
  }

  /**
   * List connected WhatsApp numbers
   */
  list(): Promise<Result<ListChannelsResult>> {
    return this.#request<ListChannelsResult>({ method: "GET", path: "/v1/channels" });
  }

  /**
   * Connect a WhatsApp number with your own Meta credentials
   *
   * Meta is asked to confirm the token before anything is stored. Both credentials are sealed at rest and never returned.
   *
   * A new number beyond what the band includes is refused with 402 (ALLOWANCE_EXHAUSTED, UPGRADE_REQUIRED or NEGOTIATION_REQUIRED) unless automatic upgrade can move the workspace to a band that covers it. Reconnecting a number you already hold is never refused for this.
   */
  connect(body: ConnectChannelBody): Promise<Result<ConnectChannelResult>> {
    return this.#request<ConnectChannelResult>({ method: "POST", path: "/v1/channels", body });
  }

  /**
   * Say where this channel's events should go
   *
   * The signing secret is returned exactly once. Endpoints must be https and must name a host, not an address. Every call issues a new secret and retires the previous one, including when only the URL changes.
   */
  configureWebhook(channelId: string, body: ConfigureWebhookBody): Promise<Result<ConfigureWebhookResult>> {
    return this.#request<ConfigureWebhookResult>({ method: "PUT", path: `/v1/channels/${encodeURIComponent(channelId)}/webhook`, body });
  }

  /**
   * Webhook settings for a channel you connected with your own Meta app
   *
   * For BYO-token channels only, where the Meta app is yours and its callback is yours to configure. Returns the callback URL and the verify token — both were shown once at connection and existed nowhere after — plus the two fields that must be subscribed. `messages` alone is the default everyone reaches for and the reason template decisions arrive at Meta and never at you.
   *
   * A channel onboarded through Embedded Signup needs none of this: there the app is OURS, the callback is configured once on it, and we subscribe it to each customer's WABA ourselves. Nobody who onboards that way should ever see a verify token.
   */
  webhookSetup(channelId: string): Promise<Result<GetWebhookSetupResult>> {
    return this.#request<GetWebhookSetupResult>({ method: "GET", path: `/v1/channels/${encodeURIComponent(channelId)}/webhook-setup` });
  }

  /**
   * What happened to this channel's outgoing events
   *
   * Including the ones parked as DEAD_LETTER, which is the difference between parked and lost.
   */
  deliveries(channelId: string): Promise<Result<ListDeliveriesResult>> {
    return this.#request<ListDeliveriesResult>({ method: "GET", path: `/v1/channels/${encodeURIComponent(channelId)}/deliveries` });
  }

  /**
   * Why this number cannot send
   *
   * Asked of Meta on every call, never cached: a display name goes back into review the moment it is edited, and a cached "healthy" is wrong exactly when somebody is staring at a screen wondering why nothing arrived.
   *
   * The silence this exists for is `(#131037) display name approval` — Meta refuses every send and nothing else about the channel looks wrong. NAME_PENDING is a wait; NAME_DECLINED needs a new name; NOT_VERIFIED needs a code; TOKEN_EXPIRED means Meta no longer accepts the channel's token, and only reconnecting the number fixes it. NOT_REGISTERED means the number is not registered for Cloud API, a separate step from verifying it. META_UNREACHABLE means we could not get an answer from Meta, which says nothing about the number: try again rather than reconnecting. UNCONFIRMED means Meta said something we do not model, and it is reported rather than assumed healthy, because healthy is the one answer that stops somebody looking.
   */
  health(channelId: string): Promise<Result<GetChannelHealthResult>> {
    return this.#request<GetChannelHealthResult>({ method: "GET", path: `/v1/channels/${encodeURIComponent(channelId)}/health` });
  }

  /**
   * What this number says about itself
   *
   * The photo, About line, description, website and category a person sees before they read a word of the message.
   *
   * Read from Meta on every call rather than stored, for the reason `check-channel-health` reads a display name the same way: a cached profile disagrees with the phone somebody is holding.
   */
  profile(channelId: string): Promise<Result<GetChannelProfileResult>> {
    return this.#request<GetChannelProfileResult>({ method: "GET", path: `/v1/channels/${encodeURIComponent(channelId)}/profile` });
  }

  /**
   * Change the photo, the About line, the description
   *
   * Takes effect at once and is reversible.
   *
   * **A field left out is left alone; a field sent as null is cleared.** The distinction is load-bearing: an update that wiped everything it did not mention would destroy a profile on the way to fixing one line of it.
   *
   * `picture_url` is an https URL we fetch and hand to Meta — we never hold the bytes, the choice ADR-0022 made for reading media. Meta wants a square image of at least 192×192.
   *
   * The display name is deliberately NOT here. It lives at `POST /v1/channels/{channelId}/display-name` because a name Meta routes into review stops the number sending at all, and one endpoint would let a caller do that while tidying a sentence.
   *
   * Lengths and formats are Meta's to judge; its refusal is reported in its own words as CHANNEL_PROFILE_REJECTED.
   */
  updateProfile(channelId: string, body: UpdateChannelProfileBody): Promise<Result<UpdateChannelProfileResult>> {
    return this.#request<UpdateChannelProfileResult>({ method: "PATCH", path: `/v1/channels/${encodeURIComponent(channelId)}/profile`, body });
  }

  /**
   * Ask Meta for a display name
   *
   * A request, not a rename, and the response says so: `new_name_status` carries Meta's own word and the number's current name is usually unchanged when this returns. Observed on a real number — the request succeeded, the status moved from NONE to AVAILABLE_WITHOUT_REVIEW, and the name in use did not change.
   *
   * **This can take a number off the air.** If Meta routes the name into review, `name_status` leaves the approved state and every send is refused with `(#131037)` until it clears — the silence `GET /v1/channels/{channelId}/health` exists to explain. Check health afterwards, and prefer a moment when a few hours of silence costs nothing.
   *
   * It is a separate operation from the profile for exactly that reason.
   */
  requestDisplayName(channelId: string, body: RequestDisplayNameBody): Promise<Result<RequestDisplayNameResult>> {
    return this.#request<RequestDisplayNameResult>({ method: "POST", path: `/v1/channels/${encodeURIComponent(channelId)}/display-name`, body });
  }
}

export class MessagesResource {
  readonly #request: Requester;

  constructor(request: Requester) {
    this.#request = request;
  }

  /**
   * Read one outbound message
   *
   * Everything known about one send, including the wamid — which exists only once Meta has accepted it. The listing stops at two hundred and cannot be filtered, so this is the answer to "what happened to the one I just sent" in a busy workspace.
   */
  get(id: string): Promise<Result<GetMessageResult>> {
    return this.#request<GetMessageResult>({ method: "GET", path: `/v1/messages/${encodeURIComponent(id)}` });
  }

  /**
   * List outbound messages
   */
  list(): Promise<Result<ListMessagesResult>> {
    return this.#request<ListMessagesResult>({ method: "GET", path: "/v1/messages" });
  }

  /**
   * Send a message
   *
   * 202 and a queued message, not a completed send: delivery happens in a worker so a slow Meta cannot become a slow API. Requires an `Idempotency-Key` header — without one a network retry is a second message to a real person.
   *
   * Refused with 409 CHANNEL_UNHEALTHY when Meta no longer accepts the channel's token; retrying does nothing until the number is reconnected. Refused with 402 when the monthly allowance is used and the workspace cannot move up a band by itself: ALLOWANCE_EXHAUSTED (no card on file), UPGRADE_REQUIRED (automatic upgrade is off) or NEGOTIATION_REQUIRED (past the largest band).
   */
  send(body: SendMessageBody, idempotencyKey: string): Promise<Result<SendMessageResult>> {
    return this.#request<SendMessageResult>({ method: "POST", path: "/v1/messages", body, headers: { "Idempotency-Key": idempotencyKey } });
  }
}

export class TemplatesResource {
  readonly #request: Requester;

  constructor(request: Requester) {
    this.#request = request;
  }

  /**
   * Submit a template to Meta
   */
  create(body: CreateTemplateBody): Promise<Result<CreateTemplateResult>> {
    return this.#request<CreateTemplateResult>({ method: "POST", path: "/v1/templates", body });
  }

  /**
   * List templates and what Meta decided about them
   */
  list(channelId: string): Promise<Result<ListTemplatesResult>> {
    return this.#request<ListTemplatesResult>({ method: "GET", path: "/v1/templates", query: { channel_id: channelId } });
  }

  /**
   * List the templates the WhatsApp Business Account actually holds
   *
   * Read from Meta on every call, not from our records. `GET /v1/templates` lists what was submitted through this API and can carry the reason Meta rejected it; this one lists the account itself, including templates adopted in WhatsApp Manager or created before the business arrived here.
   */
  account(channelId: string): Promise<Result<ListAccountTemplatesResult>> {
    return this.#request<ListAccountTemplatesResult>({ method: "GET", path: "/v1/templates/account", query: { channel_id: channelId } });
  }

  /**
   * Browse Meta's pre-written template library
   *
   * Meta maintains a catalogue of ready UTILITY and AUTHENTICATION templates. Adopting one skips writing copy and skips being rejected for it. `language` is required because the library is keyed on `(name, language)`: unfiltered, one page is the same template in twenty-five languages. `adoptable` is false for entries whose buttons need an input this API does not yet collect.
   */
  library(channelId: string, language: string, search?: string, topic?: string, usecase?: string, industry?: string, limit?: string, after?: string): Promise<Result<ListTemplateLibraryResult>> {
    return this.#request<ListTemplateLibraryResult>({ method: "GET", path: "/v1/templates/library", query: { channel_id: channelId, language: language, search: search, topic: topic, usecase: usecase, industry: industry, limit: limit, after: after } });
  }

  /**
   * Create a library template in your own account
   *
   * Names an entry from `GET /v1/templates/library` and creates it in the WABA. The content is Meta's, so there is nothing to write and nothing to be rejected for — but it is pre-written, not pre-approved: expect PENDING and a decision shortly after.
   */
  adopt(body: AdoptLibraryTemplateBody): Promise<Result<AdoptLibraryTemplateResult>> {
    return this.#request<AdoptLibraryTemplateResult>({ method: "POST", path: "/v1/templates/library", body });
  }
}

export class ApprovalsResource {
  readonly #request: Requester;

  constructor(request: Requester) {
    this.#request = request;
  }

  /**
   * Ask a person to decide, in WhatsApp
   *
   * Sends a message with up to three buttons and returns immediately. The answer arrives as an `approval.answered` webhook, and `GET /v1/approvals/{approvalId}` holds it meanwhile. Subject to Meta's 24-hour window: this reaches someone who wrote to your number recently, and Meta refuses it otherwise. That refusal comes after the 202: the approval becomes FAILED and `message.failed` carries Meta's reason.
   *
   * Reusing a key returns the original approval with its current status and asks nobody again. A key already used for an ordinary message is refused with 409 IDEMPOTENCY_KEY_REUSED.
   */
  request(body: RequestApprovalBody, idempotencyKey: string): Promise<Result<RequestApprovalResult>> {
    return this.#request<RequestApprovalResult>({ method: "POST", path: "/v1/approvals", body, headers: { "Idempotency-Key": idempotencyKey } });
  }

  /**
   * List approvals and what was decided
   */
  list(): Promise<Result<ListApprovalsResult>> {
    return this.#request<ListApprovalsResult>({ method: "GET", path: "/v1/approvals" });
  }

  /**
   * Read one approval
   *
   * `status` is computed against the clock: an approval past its `expires_at` reads EXPIRED without anything having swept it. FAILED means Meta refused the question, so nobody was asked; the message named by `message_id` holds the reason.
   */
  get(approvalId: string): Promise<Result<GetApprovalResult>> {
    return this.#request<GetApprovalResult>({ method: "GET", path: `/v1/approvals/${encodeURIComponent(approvalId)}` });
  }
}

export class OnboardingResource {
  readonly #request: Requester;

  constructor(request: Requester) {
    this.#request = request;
  }

  /**
   * What is left before this workspace works
   *
   * The whole walk in one call: connect a number, get it cleared to send, get a template approved, send the first message, put a payment method on Meta, and — optionally — file a card and point a webhook.
   *
   * Every step is derived from live data, never stored, so a step un-ticks itself the day somebody deletes their template. Four states, because "we cannot tell" is not "not done": `done`, `todo` (you can act now), `waiting` (Meta is reviewing) and `unknown` (we asked and could not find out, or cannot ask at all).
   *
   * `meta_payment_method` is always `unknown`, and that is the honest answer rather than a gap: Meta reveals a WABA's funding source only to a Business Solution Provider, which is the track ADR-0025 retired. The step is a reminder and says so, instead of implying it was checked.
   *
   * `remaining` counts required steps that are neither done nor unknown, so the walk can actually reach zero. `channel_id` is optional; without it the number-specific steps speak about the workspace's first number.
   */
  get(channelId?: string): Promise<Result<GetOnboardingResult>> {
    return this.#request<GetOnboardingResult>({ method: "GET", path: "/v1/onboarding", query: { channel_id: channelId } });
  }

  /**
   * Finish Meta's Embedded Signup and get a workspace
   *
   * The server half of the one-button flow: exchanges the 30-second code Meta's dialog returns, registers the number for Cloud API use, subscribes the WhatsApp Business Account's webhooks to us, and creates or signs in the workspace that owns it. Unauthenticated because it IS the front door — what proves the caller is a code that only our app secret can exchange and that expires in half a minute. `api_key` is present only on the call that creates the workspace.
   */
  completeEmbeddedSignup(body: CompleteEmbeddedSignupBody): Promise<Result<CompleteEmbeddedSignupResult>> {
    return this.#request<CompleteEmbeddedSignupResult>({ method: "POST", path: "/v1/onboarding/embedded-signup", body });
  }
}

export class ConversationsResource {
  readonly #request: Requester;

  constructor(request: Requester) {
    this.#request = request;
  }

  /**
   * Who has written to this number, most recent first
   *
   * Every contact this channel has heard from, and whether free-form text would reach them right now. This is the list an agent reads before deciding what it is allowed to send.
   *
   * It holds when somebody last wrote, not what they wrote — the messages themselves stay in the event log.
   */
  list(channelId: string): Promise<Result<ListConversationsResult>> {
    return this.#request<ListConversationsResult>({ method: "GET", path: "/v1/conversations", query: { channel_id: channelId } });
  }

  /**
   * Can I write freely to this person right now?
   *
   * The question every send reduces to. WhatsApp delivers free-form text only to somebody who wrote to this number in the last 24 hours; outside that window nothing arrives but an approved template.
   *
   * `window_open` is computed against the clock on every read, so a value fetched minutes ago may already be false. A contact who has never written is answered with `window_open: false` and a null instant — 200, not 404, because never having heard from somebody is ordinary rather than an error.
   *
   * Brazilian mobiles are matched in both spellings: Meta reports them without the ninth digit, and that is the same person.
   */
  get(contact: string, channelId: string): Promise<Result<GetConversationResult>> {
    return this.#request<GetConversationResult>({ method: "GET", path: `/v1/conversations/${encodeURIComponent(contact)}`, query: { channel_id: channelId } });
  }
}

export class EventsResource {
  readonly #request: Requester;

  constructor(request: Requester) {
    this.#request = request;
  }

  /**
   * The raw event log of a channel
   *
   * Entries of type `WebhookReceived` carry what Meta sent, verbatim and unparsed: every other dashboard shows its interpretation of a webhook, this shows the webhook. The other entries are this platform's own records, such as `MessageQueued` or `ChannelConnected`.
   */
  list(channelId: string): Promise<Result<ListEventsResult>> {
    return this.#request<ListEventsResult>({ method: "GET", path: "/v1/events", query: { channel_id: channelId } });
  }
}

export class InvitesResource {
  readonly #request: Requester;

  constructor(request: Requester) {
    this.#request = request;
  }

  /**
   * Mint a one-time link that onboards another business
   *
   * The link is `https://whatkit.dev/onboard/<token>`, and the response is the only place it will ever appear. Whoever opens it completes Meta's Embedded Signup and ends up owning their OWN workspace and number; this workspace is recorded as having invited them. Ten outstanding invites per workspace — redeemed and expired ones do not count, so an agency that onboarded ten clients can still onboard an eleventh.
   */
  create(body: CreateInviteBody): Promise<Result<CreateInviteResult>> {
    return this.#request<CreateInviteResult>({ method: "POST", path: "/v1/invites", body });
  }

  /**
   * List this workspace's invitations
   *
   * Never carries a token or its hash — only what a list needs, including which workspace each redeemed invite produced.
   */
  list(): Promise<Result<ListInvitesResult>> {
    return this.#request<ListInvitesResult>({ method: "GET", path: "/v1/invites" });
  }

  /**
   * Revoke an invitation
   *
   * Revoking is expiring: the invitation keeps its label and its history rather than being deleted, because a list that forgets what was cancelled cannot answer why. A link already redeemed is unaffected — the workspace it created is not undone by this.
   */
  revoke(inviteId: string): Promise<Result<RevokeInviteResult>> {
    return this.#request<RevokeInviteResult>({ method: "DELETE", path: `/v1/invites/${encodeURIComponent(inviteId)}` });
  }

  /**
   * What the page behind an invitation link may say
   *
   * Unauthenticated, because whoever holds the link has no account yet — that is what the link is for. Answers with the label the inviter chose and nothing that names the workspace behind it. An expired token, an unknown token and one already redeemed all return the same 404, so walking URLs teaches nothing.
   */
  resolve(token: string): Promise<Result<ResolveInviteResult>> {
    return this.#request<ResolveInviteResult>({ method: "GET", path: `/v1/invites/${encodeURIComponent(token)}/resolve` });
  }
}

export class KeysResource {
  readonly #request: Requester;

  constructor(request: Requester) {
    this.#request = request;
  }

  /**
   * List this workspace's API keys
   *
   * Never carries a key or its hash — only the prefix, which is enough to recognise one in a list and useless to anyone who steals it. Dashboard session only: an API key cannot manage API keys, so a leaked one cannot mint its own successors.
   */
  list(): Promise<Result<ListApiKeysResult>> {
    return this.#request<ListApiKeysResult>({ method: "GET", path: "/v1/api-keys" });
  }

  /**
   * Mint a new API key
   *
   * The response is the only place the whole key will ever appear; nothing stored can reconstruct it, including by us. Ten usable keys per workspace — revoked ones do not count, so revoke-and-replace always works.
   */
  issue(body: IssueApiKeyBody): Promise<Result<IssueApiKeyResult>> {
    return this.#request<IssueApiKeyResult>({ method: "POST", path: "/v1/api-keys", body });
  }

  /**
   * Revoke an API key
   *
   * Takes effect on the next request, and is permanent: there is no un-revoke, because a key that survives its own compromise is not revoked. The record is kept rather than deleted, so an audit can still name the credential that acted. Revoking the last usable key is allowed — the dashboard session, not an API key, is what proves who is asking.
   */
  revoke(keyId: string): Promise<Result<RevokeApiKeyResult>> {
    return this.#request<RevokeApiKeyResult>({ method: "DELETE", path: `/v1/api-keys/${encodeURIComponent(keyId)}` });
  }
}
