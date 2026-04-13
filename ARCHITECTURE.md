# Architecture Diagram

## Component Diagram

```
┌─────────────────────────────────────────────────────────────┐
│                        NestJS App                           │
│                                                             │
│  ┌─────────────┐     ┌──────────────┐     ┌─────────────┐  │
│  │  Scheduler  │────▶│   Producer   │────▶│    Queue    │  │
│  │  (2AM Cron) │     │  (BullMQ)    │     │  (BullMQ)   │  │
│  └─────────────┘     └──────────────┘     └──────┬──────┘  │
│                                                  │          │
│                                           ┌──────▼──────┐  │
│                                           │  Consumer   │  │
│                                           │  (Worker)   │  │
│                                           └──────┬──────┘  │
│                                                  │          │
│                    ┌─────────────────────────────┤          │
│                    │             │               │          │
│             ┌──────▼───┐  ┌─────▼────┐  ┌──────▼──────┐  │
│             │  Recomm- │  │ Discount │  │   Email     │  │
│             │  endation│  │ Service  │  │   Service   │  │
│             │  Service │  └──────────┘  └─────────────┘  │
│             └──────────┘                                   │
│                                                             │
│  ┌──────────────────────────────────────────────────────┐  │
│  │              Campaign Controller                      │  │
│  │         GET /campaign/birthday-banner                 │  │
│  │              JWT Guard ──▶ CampaignService            │  │
│  └──────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────┘
          │                    │                   │
    ┌─────▼─────┐       ┌──────▼──────┐    ┌──────▼──────┐
    │ PostgreSQL│       │    Redis    │    │  SendGrid   │
    │    DB     │       │  (BullMQ)   │    │   (SMTP)    │
    └───────────┘       └─────────────┘    └─────────────┘

```

## Data Flow — Email Campaign

```
1. Cron fires at 2AM
2. Scheduler queries customers with birthday in 7 days
3. Scheduler checks CampaignLog — skip if already emailed
4. Producer enqueues one job per customer (jobId = dedup key)
5. Consumer picks up job
6. RecommendationService.getOrCreateSnapshot()
7. DiscountService.getOrCreateDiscountCode()
8. EmailService.sendBirthdayEmail()
9. CampaignLog records email_sent + messageId
```

## Data Flow — In-App Banner

```
1. Customer opens app
2. App calls GET /campaign/birthday-banner with JWT
3. JwtGuard validates token, extracts customerId
4. CampaignService checks birthday window
5. CampaignService fetches snapshot (only if wasEmailedToCustomer = true)
6. CampaignService fetches active discount code
7. banner_viewed logged (fire and forget)
8. Response returned to app
```

## Idempotency Guarantees

| Layer | Mechanism |
|---|---|
| BullMQ | `jobId` deduplication |
| Scheduler | `wasAlreadyEmailed()` DB check |
| Consumer | `getOrCreate` pattern on all services |
| DB | Unique composite index on `(customerId, campaignYear)` |