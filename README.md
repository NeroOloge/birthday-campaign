# R-ainbow Birthday Campaign Service

A scalable, event-driven birthday campaign system built with NestJS and
TypeScript. Sends personalised birthday emails with discount codes and
product recommendations, and serves a matching in-app banner.

---

## Architecture Overview

```
Daily Cron (2AM)
      │
      ▼
BirthdayScheduler ──→ BullMQ Queue (Redis)
                              │
                              ▼
                       BirthdayConsumer
                        ├── RecommendationService
                        ├── DiscountService
                        └── EmailService
                              │
                              ▼
                         CampaignLog (PostgreSQL)

Mobile App ──→ GET /campaign/birthday-banner
                        │
                        ▼
                  CampaignService
                   ├── JWT Auth
                   ├── Birthday window check
                   └── Snapshot + Discount lookup
```

---

## Prerequisites

- Node.js >= 18
- PostgreSQL >= 14
- Redis >= 7
- npm >= 9

---

## Getting Started

### 1. Clone and install

```bash
git clone https://github.com/NeroOloge/birthday-campaign-service.git
cd birthday-campaign-service
npm install
```

### 2. Configure environment

```bash
cp .env.example .env
```

Fill in your values — see Environment Variables section below.

### 3. Run database migrations

```bash
npm run migration:run
```

### 4. Start the service

```bash
# Development
npm run start:dev

# Production
npm run build
npm run start:prod
```

### 5. View API docs

Navigate to `http://localhost:3000/api` for the Swagger UI.

---

## Environment Variables

| Variable | Description | Example |
|---|---|---|
| `DATABASE_URL` | PostgreSQL connection string | `postgresql://user:pass@localhost:5432/rainbow` |
| `REDIS_HOST` | Redis host | `localhost` |
| `REDIS_PORT` | Redis port | `6379` |
| `JWT_SECRET` | Secret for signing JWTs | `change-me-in-production` |
| `MAILERSEND_API_TOKEN` | MailerSend Api Token | `mailersend_api_key_here` |
| `EMAIL_FROM` | Sender address | `noreply@r-ainbow.com` |
| `APP_URL` | Public app URL | `https://app.r-ainbow.com` |
| `NODE_ENV` | Environment | `development` / `production` |

---

## Running Tests

```bash
# Unit tests
npm run test

# Test coverage
npm run test:cov

# End-to-end tests
npm run test:e2e
```

---

## Project Structure

```
src/
├── campaign/         # Controller, service, DTOs
├── common/           # Guards, decorators, date utilities
├── prisma/           # Prisma postgres adapter
├── discount/         # Discount code service, generator
├── email/            # Email service, template compiler, Handlebars templates
├── queue/            # BullMQ producer, consumer, job types
├── recommendation/   # Recommendation service, scorer
├── scheduler/        # Daily birthday cron job
└── main.ts           # App entry point
```

---

## Key Design Principles

- **Idempotent** — every operation is safe to retry without side effects
- **Consistent** — email and in-app banner always show identical products
- **Scalable** — queue-based processing; add more workers without code changes
- **Secure** — all customer-facing endpoints protected by JWT
- **Auditable** — every campaign event written to CampaignLog

---

## License

Private — R-ainbow Marketplace