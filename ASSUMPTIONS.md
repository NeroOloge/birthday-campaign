# Assumptions & Design Decisions — R-ainbow Birthday Campaign Service

---

## 1. System Assumptions

### Existing Infrastructure
- The wider R-ainbow platform already has a customer database with date of birth, email address, and purchase history stored per customer.
- A product catalog service exists separately. This service does not manage product data — it reads from a mock catalog for the purposes of this implementation.
- An authentication service exists that issues JWTs to customers on login. This service validates those tokens using a shared `JWT_SECRET` but does not handle token issuance.
- The platform already uses PostgreSQL and Redis, so no new infrastructure is introduced.

### Customer Data
- Every customer has a valid, non-null date of birth stored at registration.
- Email addresses are unique per customer and verified at registration.
- Customers with `status = INACTIVE` are excluded from all campaign processing. This covers unsubscribed, deleted, or suspended accounts.

### Campaign Configuration
- The birthday discount percentage (15%) is hardcoded as a constant for this implementation. In production this would be stored in a `CampaignConfig` table, allowing the marketing team to adjust it per campaign without a deployment.
- The email window (7 days before birthday) and banner window (3 days before to 3 days after) are also hardcoded constants. These would similarly be configurable in production.

### Timezone Handling
- All birthday window calculations are performed in UTC for this implementation.
- In production, the customer's local timezone should be stored at registration and used when calculating their birthday window. A customer in UTC+9 should receive their email at a reasonable local time, not at 2AM UTC which could be mid-afternoon for them.
- This is documented as a known limitation and listed under future improvements.

---

## 2. What is Mocked vs Production-Ready

### Mocked / Simplified for This Implementation

**Recommendation Engine**
The recommendation engine is a rule-based scoring system that assigns scores based on four signals: category preference match, dietary flag alignment, birthday premium bias (favouring higher-value products), and a small random noise factor. In production, this would be replaced by a call to an internal ML service or a third-party recommendations API (e.g. Recombee, AWS Personalize). The interface (`IRecommendationService`) is designed specifically to make this swap require no changes to any other part of the codebase.

**Email Provider**
Nodemailer with SMTP configuration is used. In production this would point to a transactional email provider such as SendGrid, AWS SES, or Mailgun, which provide delivery tracking, bounce handling, open/click tracking, and compliance tooling. The `messageId` returned by the provider is stored in `CampaignLog` to support delivery tracing.

**Authentication**
JWT validation is implemented but token issuance (the login/signup flow) is out of scope. The `JWT_SECRET` is assumed to be shared with the main auth service. In production, asymmetric keys (RS256) would be preferred over a shared secret (HS256) to avoid distributing the signing key to every service.

**Product Catalog**
A static array of 8 mock products is used as the catalog. In production, the recommendation service would query a products microservice or database, filtered by availability, region, and the customer's purchase history.

**Campaign Configuration**
Discount percentage and window sizes are hardcoded constants. In production these would be database-driven and editable by non-engineers.

### Production-Ready in This Implementation

- Idempotency at every layer (queue, scheduler, service, database)
- Cryptographically secure discount code generation
- Atomic discount code redemption using `updateMany` with conditional filter
- JWT authentication on all customer-facing endpoints
- Input validation via `ValidationPipe` with `whitelist: true`
- Full audit trail via append-only `CampaignLog`
- Retry logic with exponential backoff via BullMQ
- Database schema with proper indexes and foreign keys via Prisma migrations
- Snapshot pattern guaranteeing email/banner consistency
- Type-safe codebase throughout (Prisma generated types, strict TypeScript)
- Swagger API documentation auto-generated from decorators

---

## 3. Architectural Trade-offs

### Monorepo vs Microservices
This solution is implemented as a single NestJS application with clearly separated modules. In a production environment at scale, the scheduler, consumer workers, and API layer would likely be deployed as separate services so they can be scaled independently. The module boundaries established here make that separation straightforward — each module has a clear interface and no circular dependencies.

### Snapshot vs Live Lookup
Storing a snapshot of recommended products means the data can become stale — if a product is discontinued after the email is sent, the banner will still show it. The trade-off is accepted because consistency between email and banner is more important than real-time accuracy for a birthday campaign. A customer who sees a product in an email and then doesn't see it in the app would have a worse experience than seeing a product that is slightly out of date.

### BullMQ vs Simpler Alternatives
BullMQ adds Redis as a required dependency. A simpler alternative would be a database-backed job queue (e.g. pg-boss). BullMQ was chosen because Redis is already assumed to be part of the R-ainbow infrastructure, and BullMQ provides superior throughput, visibility tooling (Bull Board), and a more mature retry/backoff system than database-backed alternatives.

### Append-Only CampaignLog vs Status Field
A status field on the customer or discount record (e.g. `emailSentAt`) would be simpler than an append-only log table. The log approach was chosen because it provides a complete history of every event, makes debugging failures straightforward, and avoids update conflicts in concurrent scenarios. The trade-off is slightly more complex idempotency queries.

---

## 4. Security Decisions

### Why `crypto.randomBytes` for Discount Codes
`Math.random()` is not cryptographically secure and produces predictable sequences. A motivated attacker could enumerate valid codes if they knew the generation algorithm. `crypto.randomBytes` uses the OS-level CSPRNG, making codes computationally infeasible to guess.

### Why Codes are Bound to a Specific Customer
Without customer binding, a discount code obtained from one customer (e.g. via a screenshot shared on social media) could be used by anyone. Binding the code to the customer's JWT identity means redemption requires both knowledge of the code and a valid session as that customer.

### Why JWTs are Validated on Every Request
The API is stateless — no server-side session is maintained. JWT validation on every request ensures that revoked or expired tokens cannot be used to access campaign data. The trade-off is a small cryptographic overhead per request, which is negligible compared to the database queries that follow.

### Why `whitelist: true` on ValidationPipe
Without whitelisting, a client could send additional fields in the request body that are not declared in the DTO. In some scenarios this can lead to mass assignment vulnerabilities. Whitelisting strips all undeclared fields before they reach the service layer.

---

## 5. Failure Handling Decisions

### Why BullMQ Retries Rather Than Application-Level Retries
Application-level retries (e.g. a try/catch loop) block the worker thread and don't survive process restarts. BullMQ retries are durable — the job persists in Redis, and if the worker process crashes mid-retry, the job will be picked up again when the process restarts. This is critical for email delivery reliability.

### Why Failed Jobs are Kept in Redis
`removeOnFail: false` means failed jobs (those that exhausted all retries) remain visible in Redis. This allows engineers to inspect the failed job payload and error, manually re-trigger if appropriate, and identify patterns in failures (e.g. all failures for a specific email domain). Without this, failures would be silent.

### Why the Banner is Gated on `wasEmailedToCustomer`
If the banner showed products before the email was sent, there would be a window where the customer sees the banner but hasn't received the email with the discount code. This could be confusing. Gating the banner on confirmed email delivery ensures the customer always has the context they need (the email with the code) before the banner appears.

---

## 6. How to Run Locally

### Prerequisites
- Node.js >= 18
- PostgreSQL >= 14 running locally or via Docker
- Redis >= 7 running locally or via Docker

# Install dependencies
npm install

# Generate Prisma client
npx prisma generate

# Copy and fill environment variables
cp .env.example .env

# Run database migrations
npm run migration:run

# Start in development mode
npm run start:dev

# API docs available at:
# http://localhost:3000/api
```

### Running Tests
```bash
# Unit tests
npm run test

# Unit tests with coverage
npm run test:cov

# E2E tests (no real DB or SMTP required — all mocked)
npm run test:e2e
```

---

## 7. Future Improvements

### Short Term
- **Customer timezone support** — Store timezone at registration and use it to schedule emails at a reasonable local time rather than 2AM UTC
- **Unsubscribe flow** — The unsubscribe URL is generated in emails but the handler endpoint is not implemented
- **Campaign configuration table** — Move discount percentage and window sizes to a database-driven config editable by non-engineers
- **Bull Board integration** — Add the Bull Board UI for real-time visibility into queue depth, job status, and failed jobs
- **Rate limiting** — Add rate limiting to the banner endpoint to prevent abuse

### Medium Term
- **Real recommendation engine** — Replace the scoring mock with a call to an ML service or third-party recommendations API
- **Push notifications** — Extend the campaign to also send a push notification in addition to email and in-app banner
- **Multi-language support** — Internationalise email templates and banner messages based on customer locale
- **Asymmetric JWT keys** — Replace shared HMAC secret (HS256) with RSA key pair (RS256) for better security across services
- **Paginated scheduler queries** — Replace single-day birthday queries with paginated batch processing to handle millions of customers

### Long Term
- **Separate deployable services** — Split the scheduler, workers, and API into independently deployable and scalable services
- **Event streaming** — Replace the cron-based scheduler with a real-time event stream (e.g. Kafka) triggered by customer birthday data changes
- **A/B testing** — Support multiple campaign variants to test different discount amounts, email copy, and product selection strategies
- **Analytics dashboard** — Track campaign open rates, click-through rates, discount redemption rates, and revenue attribution per campaign
