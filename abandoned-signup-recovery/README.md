# Abandoned Signup Recovery System

A production-ready backend that automatically recovers abandoned signups. It
ingests signup events, tracks payment completion, and delivers AI-generated,
personalized recovery emails through a multi-stage funnel — stopping **all**
recovery communication the moment a customer pays.

## Contents

- [How it works](#how-it-works)
- [Architecture](#architecture)
- [Tech stack](#tech-stack)
- [Data model](#data-model)
- [The funnel](#the-funnel)
- [Reliability guarantees](#reliability-guarantees)
- [API documentation](#api-documentation)
- [Local development](#local-development)
- [Running with Docker](#running-with-docker)
- [Configuration](#configuration)
- [Testing recommendations](#testing-recommendations)
- [Deployment recommendations](#deployment-recommendations)

## How it works

1. A **signup webhook** stores the customer and schedules two delayed jobs
   (Day 3 and Day 5) on a Redis-backed queue.
2. When a job runs, the worker **re-reads the database**. If the customer has
   paid, it stops immediately — this is the global kill switch. Otherwise it
   generates a stage-appropriate recovery email with the LLM and sends it.
3. A **payment webhook** (Stripe) marks the customer converted and cancels any
   pending recovery jobs. No manual cleanup is ever required.

## Architecture

Clean architecture — each concern is isolated and independently testable.
Business logic never lives in controllers, and every external integration sits
behind its own service.

```
src/
├── api/
│   ├── controllers/     # thin HTTP handlers (validate → delegate → respond)
│   ├── routes/          # route definitions
│   ├── middleware/      # raw body, signature verification, error handling
│   └── validators/      # zod payload validation + event mapping
├── services/
│   ├── signup.service.js    # ingest signup, schedule funnel
│   ├── payment.service.js   # mark converted, cancel jobs (kill switch)
│   ├── recovery.service.js  # funnel orchestration (claim → generate → send)
│   ├── llm/                 # LLMService interface + Anthropic implementation
│   └── email/               # EmailService interface + Resend implementation
├── repositories/        # all DB access (Prisma) behind an interface
├── queue/               # BullMQ queue + Redis connection + scheduling
├── workers/             # queue consumer (separate process)
├── prompts/             # pure prompt builders (no business logic)
├── config/              # centralized, validated configuration
├── db/                  # Prisma client singleton
└── utils/               # logger, errors, retry, async handler, constants
```

## Tech stack

| Concern       | Choice                          |
| ------------- | ------------------------------- |
| Runtime       | Node.js 20 (ES modules)         |
| HTTP          | Express                         |
| Database      | PostgreSQL + Prisma ORM         |
| Queue         | BullMQ + Redis                  |
| Payments      | Stripe                          |
| LLM           | Anthropic (behind `LLMService`) |
| Email         | Resend (behind `EmailService`)  |
| Validation    | zod                             |
| Logging       | pino                            |
| Config        | dotenv                          |
| Deployment    | Docker + docker-compose         |

Both the LLM and email providers sit behind abstract interfaces
(`src/services/llm/LLMService.js`, `src/services/email/EmailService.js`). To
swap either, add a new implementation and register it in the corresponding
`index.js` factory — no business-logic changes required.

## Data model

`Signup` (see `prisma/schema.prisma`):

| Field                | Type          | Notes                                   |
| -------------------- | ------------- | --------------------------------------- |
| `id`                 | String (PK)   | From the signup event (idempotent)      |
| `name`               | String        |                                         |
| `email`              | String        | Indexed                                 |
| `signupTimestamp`    | DateTime      | `signup_timestamp`                      |
| `commentsField`      | String?       | `comments_field`; personalizes emails   |
| `isPaid`             | Boolean       | `is_paid`; **the global kill switch**   |
| `paymentDate`        | DateTime?     | `payment_date`                          |
| `paymentProviderId`  | String?       | `payment_provider_id`                   |
| `funnelStage`        | FunnelStage   | `funnel_stage`                          |
| `createdAt`          | DateTime      | `created_at`                            |
| `updatedAt`          | DateTime      | `updated_at`                            |

`FunnelStage` enum: `PENDING` → `STAGE_1_EMAILED` → `STAGE_2_EMAILED`, or
`CONVERTED` at any point once payment completes.

## The funnel

| Stage  | When            | Behavior |
| ------ | --------------- | -------- |
| Day 3  | 72h after signup  | If unpaid: mark `STAGE_1_EMAILED`, send a **supportive** email that acknowledges hesitation, answers questions inferred from the signup comment, reinforces value, and reduces friction — no pressure. |
| Day 5  | 120h after signup | If unpaid: mark `STAGE_2_EMAILED`, send a **concise, persuasive** final email focused on urgency, deadline/cohort start, truthful scarcity, and a single clear call-to-action. |

Delays are configurable via `RECOVERY_STAGE1_DELAY_MS` / `RECOVERY_STAGE2_DELAY_MS`.

## Reliability guarantees

- **Global kill switch.** Every recovery job re-reads the DB and terminates if
  `isPaid` is `true` before generating or sending anything.
- **Automatic cleanup.** On payment, pending jobs are removed from the queue;
  no operator action is needed.
- **No duplicate emails.** Two independent layers:
  1. An **atomic stage claim** (`UPDATE ... WHERE funnel_stage = <expected> AND is_paid = false`) ensures a stage is claimed exactly once, even under retries or concurrency.
  2. A **provider idempotency key** per (signup, stage) makes the send itself dedupe if a job is retried after a partial failure.
- **Idempotent ingestion.** Replayed signup webhooks upsert the same row;
  delayed jobs use deterministic ids so they are never duplicated.
- **Signature verification.** The signup webhook uses HMAC-SHA256 over the raw
  body; the payment webhook uses Stripe signature verification.

## API documentation

### `GET /health`

Liveness/readiness probe. Returns `200` when the database and Redis are
reachable, `503` otherwise.

```json
{ "status": "ok", "checks": { "database": "ok", "redis": "ok" } }
```

### `POST /webhooks/signup`

Ingests a new signup and schedules the recovery funnel.

**Headers**

- `Content-Type: application/json`
- `x-signup-signature: <hex HMAC-SHA256 of the raw body using SIGNUP_WEBHOOK_SECRET>`

**Body**

```json
{
  "id": "signup_01HZX9K7Q2ABCDEF",
  "name": "Jordan Rivera",
  "email": "jordan.rivera@example.com",
  "timestamp": "2025-08-01T14:32:00.000Z",
  "comments_field": "Interested but worried about the time commitment."
}
```

**Response** `202 Accepted`

```json
{ "status": "accepted", "signup": { "id": "signup_01HZX9K7Q2ABCDEF", "funnelStage": "PENDING", "isPaid": false } }
```

Errors: `400` (invalid payload), `401` (missing/invalid signature).

### `POST /webhooks/payment`

Stripe webhook endpoint. Handles `checkout.session.completed` (paid) and
`payment_intent.succeeded`. The customer is matched by `metadata.signupId` /
`client_reference_id` if present, otherwise by email.

**Headers**

- `stripe-signature: <provided by Stripe>`

**Response** `200 OK`

```json
{ "received": true, "status": "converted", "signupId": "signup_01HZX9K7Q2ABCDEF" }
```

Non-actionable event types return `{ "received": true, "ignored": "<type>" }`.
Errors: `401` (invalid signature).

> To associate a Stripe payment with a signup, set `metadata.signupId` (or
> `client_reference_id`) to the signup `id` when creating the Checkout Session
> or PaymentIntent. Email matching is the fallback.

## Local development

**Prerequisites:** Node.js 20+, and PostgreSQL + Redis (run them via
`docker compose up postgres redis`, or point `DATABASE_URL`/`REDIS_URL` at your
own instances).

```bash
# 1. Install dependencies
npm install

# 2. Configure
cp .env.example .env        # then fill in real values

# 3. Set up the database
npm run prisma:generate
npm run prisma:migrate      # creates the schema (dev migration)

# 4. Run the API and the worker (two terminals)
npm run dev                 # API on http://localhost:3000
npm run dev:worker          # queue worker
```

**Send a test signup** (signs the example payload for you):

```bash
node scripts/sign-signup-payload.js examples/signup-webhook.json
# copy/paste the printed curl command
```

**Test Stripe locally** with the Stripe CLI:

```bash
stripe listen --forward-to localhost:3000/webhooks/payment
# use the printed whsec_... as STRIPE_WEBHOOK_SECRET, then:
stripe trigger checkout.session.completed
```

> Tip: for a fast end-to-end test, set `RECOVERY_STAGE1_DELAY_MS=5000` and
> `RECOVERY_STAGE2_DELAY_MS=10000` so the emails fire seconds after signup.

## Running with Docker

```bash
cp .env.example .env        # fill in real values (leave DATABASE_URL/REDIS_URL as-is)
docker compose up --build
```

This starts Postgres, Redis, runs migrations, then launches the API
(`localhost:3000`) and the worker. The API and worker share one image and
differ only by command.

## Configuration

All configuration is via environment variables, validated at startup in
`src/config/index.js`. See [`.env.example`](./.env.example) for the full list
with descriptions. Key groups: infrastructure (`DATABASE_URL`, `REDIS_URL`),
Stripe, signup signing secret, LLM provider, email provider, program context
(injected into emails), the recovery schedule, and the queue retry policy.

## Testing recommendations

The codebase is structured for testability — services accept their
dependencies via constructor injection, so repositories, the LLM, and the email
provider are trivially mockable.

- **Unit**
  - `recovery.service`: assert the kill switch (paid → no send), the atomic
    claim path (second run → skipped), and correct stage transitions, with a
    mock repository/LLM/email.
  - `payment.service`: signupId vs email resolution, already-converted replay,
    not-found handling.
  - `prompts/recoveryEmail.prompt`: snapshot the built prompt for each stage,
    with and without a comment.
  - `utils/retry`: retryable vs non-retryable errors and backoff behavior.
- **Integration** (Testcontainers for Postgres + Redis)
  - Signup webhook → row created + two delayed jobs enqueued.
  - Worker run while paid → nothing sent (mock email asserts zero calls).
  - Idempotency: run the same job twice → email service called once.
  - Payment webhook → `CONVERTED` + jobs removed.
- **Contract**
  - Signup HMAC verification (valid, tampered, missing signature).
  - Stripe signature verification using the Stripe test helper for signed
    events.

Suggested tooling: `vitest` (or `jest`) + `supertest` for HTTP, `@testcontainers/postgresql` and `@testcontainers/redis` for integration.

## Deployment recommendations

- **Processes:** deploy the API and the worker as **separate** services so they
  scale independently. Run one API replica per instance behind a load balancer;
  scale worker replicas to match LLM/email throughput (tune `concurrency` in
  `recovery.worker.js`).
- **Migrations:** run `npx prisma migrate deploy` as a release/pre-deploy step
  (the compose `migrate` service demonstrates this).
- **Managed infra:** use managed Postgres and Redis (e.g. RDS/Elasticache,
  Neon, Upstash). Ensure Redis persistence is enabled so delayed jobs survive
  restarts.
- **Secrets:** inject via your platform's secret manager, never bake into the
  image. The `.dockerignore` excludes `.env`.
- **Webhooks:** register the production `POST /webhooks/payment` URL in Stripe
  and use that endpoint's signing secret. Point your signup source at
  `POST /webhooks/signup` and share the `SIGNUP_WEBHOOK_SECRET`.
- **Observability:** logs are structured JSON in production (pino). Ship them to
  your aggregator and alert on `recovery job failed` and email/LLM error logs.
- **Health checks:** wire your orchestrator's liveness/readiness probe to
  `GET /health`.
