# Architecture Documentation — R-ainbow Birthday Campaign Service

---

## 1. System Overview

The Birthday Campaign Service is a standalone NestJS microservice responsible for:

- Identifying customers whose birthday falls within the next 7 days
- Generating a unique, single-use discount code per customer per year
- Selecting personalised product recommendations per customer
- Delivering a birthday email containing the discount code and recommended products
- Serving an in-app banner with the same content when the customer opens the app during their birthday week

The service is designed around four core principles: **scalability**, **reliability**, **consistency**, and **security**. It integrates with PostgreSQL (via Prisma) for persistence, Redis (via BullMQ) for job queuing, and an SMTP provider for email delivery.

---

## 2. Architecture Decisions and Why

### Event-Driven Queue Architecture

The campaign uses an event-driven pattern where a daily cron job acts as the trigger and BullMQ handles all processing asynchronously.

**Why:** Sending emails synchronously inside a cron job is fragile — if one email fails, it can block the rest. A queue decouples the trigger from the work, allows concurrent processing, and provides built-in retry logic. Adding more workers to handle higher volumes requires no code changes.

### Snapshot Pattern for Recommendations

Product recommendations are generated once per customer per campaign year and stored as a JSON snapshot in the database. Both the email and the in-app banner read from this same snapshot.

**Why:** Without a snapshot, the email and banner could show different products if the recommendation engine or product catalog changed between the email send and the customer opening the app. The snapshot guarantees consistency — the customer always sees what they were promised.

### Idempotent Operations Throughout

Every operation that creates data (`getOrCreateDiscountCode`, `getOrCreateSnapshot`) is idempotent — calling it multiple times produces the same result as calling it once.

**Why:** In a distributed system with retries, operations will inevitably be called more than once. Without idempotency, customers could receive multiple emails or have multiple discount codes generated. Idempotency at every layer eliminates this risk.

### Prisma over Raw SQL or TypeORM

Prisma was chosen as the ORM for its type-safe query builder, auto-generated client from schema, and first-class migration tooling.

**Why:** TypeORM relies on decorators which scatter schema definition across entity files. Prisma centralises the schema in one `schema.prisma` file, making it easier to reason about the data model, and its generated types eliminate an entire class of runtime errors.

### BullMQ over Direct Processing

BullMQ backed by Redis is used as the job queue rather than processing campaigns directly in the scheduler.

**Why:** Direct processing in the scheduler means failures are silent and unrecoverable. BullMQ provides job persistence, automatic retries with exponential backoff, job deduplication via `jobId`, visibility into failed jobs, and the ability to scale workers independently of the scheduler.

---

## 3. End-to-End Campaign Flow

```
┌─────────────────────────────────────────────────────────────────┐
│                     CAMPAIGN LIFECYCLE                          │
│                                                                 │
│  Day -7   Cron fires → job enqueued → email sent               │
│                                                                 │
│  Day -3   Customer opens app → banner appears                  │
│  Day -2   Customer opens app → banner appears                  │
│  Day -1   Customer opens app → banner appears                  │
│  Day  0   🎂 Birthday → banner appears                         │
│  Day +1   Customer opens app → banner appears                  │
│  Day +2   Customer opens app → banner appears                  │
│  Day +3   Customer opens app → banner appears (last day)       │
│  Day +4   Banner no longer shown                               │
│                                                                 │
│  Discount code valid from Day -7 through Day +3                │
└─────────────────────────────────────────────────────────────────┘
```

---

## 4. Email Campaign Flow

```
BirthdayScheduler (runs at 2AM daily)
        │
        ▼
Query customers with birthday exactly 7 days away
        │
        ▼
For each customer:
  Check CampaignLog — was email already sent this year?
        │
        ├── YES → skip (idempotency guard)
        │
        └── NO
              │
              ▼
        Enqueue job to BullMQ
        jobId = "birthday-{customerId}-{year}"  ← dedup key
              │
              ▼
        BirthdayConsumer picks up job
              │
              ├── Log: email_queued
              │
              ├── RecommendationService.getOrCreateSnapshot()
              │     └── Score catalog products against customer preferences
              │         Store top 4 as JSON snapshot
              │
              ├── DiscountService.getOrCreateDiscountCode()
              │     └── Generate BDAY-{YEAR}-{RANDOM} code
              │         Store with validFrom/validUntil window
              │
              ├── EmailService.sendBirthdayEmail()
              │     └── Compile Handlebars template
              │         Send via SMTP
              │
              ├── SUCCESS → Log: email_sent + messageId
              │             Mark snapshot wasEmailedToCustomer = true
              │
              └── FAILURE → Log: email_failed + errorMessage
                            Throw → BullMQ retries (up to 3x, exponential backoff)
```

---

## 5. In-App Banner Flow

```
Customer opens app
        │
        ▼
GET /campaign/birthday-banner
Authorization: Bearer <jwt>
        │
        ▼
JwtAuthGuard validates token
Extracts customerId from sub claim
        │
        ▼
CampaignService.getBirthdayBanner(customerId)
        │
        ├── Is today within birthday window (±3 days)?
        │         │
        │         └── NO → return { showBanner: false }
        │
        ├── Does a snapshot exist AND wasEmailedToCustomer = true?
        │         │
        │         └── NO → return { showBanner: false }
        │              (email not sent yet — keeps app and email in sync)
        │
        ├── Fetch active discount code for customer + year
        │
        ├── Fire-and-forget: log banner_viewed to CampaignLog
        │
        └── Return {
              showBanner: true,
              discountCode,
              discountPercentage,
              validUntil,
              products,         ← same snapshot products as the email
              bannerMessage     ← contextual e.g. "Your birthday is in 2 days!"
            }
```

---

## 6. Data Model Explanation

### Customer
Stores identity, date of birth, and preferences. The `preferences` JSON field holds product category interests and dietary flags which drive the recommendation scoring engine. `status` allows inactive customers to be excluded from campaigns without deletion.

### DiscountCode
One record per customer per campaign year, enforced by a unique composite index on `(customerId, campaignYear)`. The code is cryptographically random (`BDAY-{YEAR}-{6 hex chars}`), bound to a specific customer, and has explicit `validFrom`/`validUntil` dates. State transitions are irreversible — a code can be used or revoked but never un-used.

### ProductRecommendationSnapshot
Stores the exact list of recommended products as a JSONB snapshot at the time of the campaign. This is deliberately not a foreign key relation to the products table — it is a point-in-time record ensuring the email and banner always show identical products regardless of catalog changes. One record per customer per year.

### CampaignLog
An append-only audit log of every campaign event (`email_queued`, `email_sent`, `email_failed`, `banner_viewed`). Records are never updated or deleted. This table serves two purposes: idempotency checking (was an email already sent this year?) and observability (full history of what happened for each customer).

---

## 7. Consistency Strategy

The system guarantees that a customer will always see the same products in their email and in the in-app banner. This is achieved through three mechanisms:

**Snapshot on first generation:** Recommendations are generated once and stored. Subsequent reads always use the stored snapshot, never re-running the scoring engine.

**Banner gated on email confirmation:** The in-app banner only shows if `wasEmailedToCustomer = true` on the snapshot. This means the banner will never display products that differ from what was emailed, because the banner reads from the same snapshot that was used to generate the email.

**Atomic discount code creation:** Discount codes are created inside a try/catch that handles Prisma's `P2002` unique constraint violation. If two workers race to create a code for the same customer, the second will catch the constraint error and return the code the first worker created, guaranteeing exactly one code exists.

---

## 8. Idempotency and Retry Handling

Idempotency is enforced at four independent layers:

| Layer | Mechanism | What it prevents |
|---|---|---|
| BullMQ jobId | `jobId: "birthday-{customerId}-{year}"` | Duplicate jobs in the queue |
| Scheduler DB check | Query `CampaignLog` for `email_sent` before enqueuing | Re-enqueuing after restart |
| `getOrCreate` pattern | All service methods check before creating | Duplicate codes and snapshots |
| DB unique indexes | `@@unique([customerId, campaignYear])` on discount and snapshot tables | Duplicate records at DB level |

**Retry behaviour:** If the consumer throws (e.g. SMTP failure), BullMQ retries the job up to 3 times with exponential backoff (5s → 25s → 125s). Because all operations are idempotent, retrying is always safe — no duplicate emails or codes will be created.

**Failed job handling:** Jobs that exhaust all retries are kept in Redis (`removeOnFail: false`) for manual inspection. The `CampaignLog` will contain an `email_failed` event with the error message for traceability.

---

## 9. Scalability

**Horizontal scaling of workers:** The queue-based architecture means additional consumer instances can be added without any code changes. BullMQ handles job distribution across workers automatically. Each job is processed by exactly one worker.

**Database query efficiency:** The scheduler queries customers by birthday using PostgreSQL's `EXTRACT(MONTH)` and `EXTRACT(DAY)` functions, which operate on indexed date columns and avoid full table scans. At scale this query would be paginated to avoid loading all birthday customers into memory at once.

**Stateless API layer:** The campaign controller is fully stateless — all state lives in PostgreSQL and Redis. This means the API layer can be horizontally scaled behind a load balancer with no session affinity required.

**Redis as queue backend:** Redis is an in-memory data store, making queue operations (enqueue, dequeue, job status updates) extremely fast regardless of queue depth. BullMQ also supports Redis Cluster for high-availability queue deployments.

**Future scale considerations:** At very high customer volumes (millions of birthdays per day), the scheduler would be replaced with a database-level trigger or a streaming approach (e.g. Kafka) to avoid the cron job becoming a bottleneck.

---

## 10. Security

**Authentication:** All customer-facing endpoints are protected by JWT authentication via `@nestjs/passport`. Tokens are validated on every request — no session state is held server-side.

**Discount code security:** Codes are generated using Node.js `crypto.randomBytes` which is cryptographically secure and not guessable. Each code is bound to a specific customer — the `validateDiscountCode` method rejects codes presented by the wrong customer (`wrong_customer` reason). Codes are single-use and have an explicit expiry date.

**Secrets management:** All sensitive configuration (JWT secret, SMTP credentials, database URL) is stored in environment variables and never committed to source control. The `.env.example` documents required variables without exposing values.

**Input validation:** All incoming requests pass through NestJS's `ValidationPipe` with `whitelist: true`, which strips any fields not declared in the DTO, preventing mass assignment attacks.

**Principle of least privilege:** The recommendation and discount services are internal — they have no HTTP endpoints of their own. Only the campaign controller is exposed, and only to authenticated customers.

---

## 11. Failure Scenarios

| Scenario | Behaviour | Recovery |
|---|---|---|
| SMTP provider is down | `EmailService` returns `{ success: false }`, consumer throws, BullMQ retries up to 3x with backoff | Auto-recovery when SMTP comes back; failed jobs visible in Redis |
| Redis is down | Queue operations fail; scheduler cannot enqueue jobs | No emails sent that day; cron retries next day; no data loss as DB is source of truth |
| Database is down | All operations fail gracefully with NestJS exceptions | Service recovers automatically when DB comes back; idempotency ensures no duplicates on retry |
| Two workers process same customer simultaneously | First write wins at DB level; second catches `P2002` and returns existing record | No duplicate codes or snapshots created |
| Cron job fires twice | Second run finds `email_sent` in `CampaignLog` and skips all already-processed customers | No duplicate emails |
| Customer opens app before email is sent | `wasEmailedToCustomer = false` on snapshot → banner not shown | Banner appears once email is confirmed sent |
| Discount code used twice simultaneously | `updateMany` with `WHERE isUsed = false` is atomic; only one update succeeds | Second redemption attempt throws `ConflictException` |

---

## 12. Testing Strategy

The project uses a three-layer testing approach:

**Unit tests** cover individual service methods and utilities in isolation. External dependencies (Prisma, email provider) are mocked using `jest-mock-extended`. Each test focuses on a single behaviour — a valid input, an invalid input, or an edge case.

**Integration-level unit tests** test service interactions using a NestJS `TestingModule` with mocked providers. This verifies that the dependency injection wiring is correct without hitting real infrastructure.

**E2E tests** boot the full NestJS application and make real HTTP requests using `supertest`. All infrastructure (Prisma, email) is mocked at the provider level using `overrideProvider`, so the tests run without a real database or SMTP server. These tests verify the full request lifecycle from JWT validation through to the response shape.

**What is tested:**
- All discount code validation states (not_found, revoked, already_used, expired, wrong_customer, valid)
- Race condition handling (P2002 unique constraint)
- Birthday window boundary conditions (exactly on day, within window, outside window)
- Discount code generator format and uniqueness
- Recommendation scorer signals and score clamping
- JWT authentication guard (401 without token, 200 with valid token)
- Full banner response shape and content

---

## 13. Component Diagram

```
┌─────────────────────────────────────────────────────────────────┐
│                         NestJS App                              │
│                                                                 │
│  ┌─────────────┐     ┌──────────────┐     ┌─────────────────┐  │
│  │  Scheduler  │────▶│   Producer   │────▶│  BullMQ Queue   │  │
│  │ (2AM Cron)  │     │              │     │                 │  │
│  └─────────────┘     └──────────────┘     └────────┬────────┘  │
│                                                    │            │
│                                           ┌────────▼────────┐  │
│                                           │    Consumer     │  │
│                                           │    (Worker)     │  │
│                                           └────────┬────────┘  │
│                                                    │            │
│                         ┌──────────────────────────┤            │
│                         │              │           │            │
│                  ┌──────▼──────┐ ┌────▼─────┐ ┌──▼─────────┐  │
│                  │ Recomm-     │ │ Discount │ │  Email     │  │
│                  │ endation    │ │ Service  │ │  Service   │  │
│                  │ Service     │ └──────────┘ └────────────┘  │
│                  └─────────────┘                               │
│                                                                 │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │              Campaign Controller                         │   │
│  │         GET /campaign/birthday-banner                    │   │
│  │         JWT Guard → CampaignService                      │   │
│  └─────────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────────┘
          │                      │                    │
    ┌─────▼──────┐        ┌──────▼──────┐    ┌───────▼──────┐
    │ PostgreSQL │        │    Redis    │    │  SMTP / SG   │
    │  (Prisma)  │        │  (BullMQ)   │    │  (Nodemailer)│
    └────────────┘        └─────────────┘    └──────────────┘
```
