# Assumptions & Design Decisions

## System Assumptions

### Authentication
- The wider R-ainbow system already has a JWT-based auth system.
- This service validates JWTs using a shared `JWT_SECRET`.
- Customer identity is extracted from the JWT `sub` claim.
- Token issuance (login/signup) is handled by a separate auth service
  and is outside the scope of this task.

### Existing System
- A `customers` table already exists with date of birth and email stored.
- A products catalog exists separately — this service does not manage it.
- The recommendation engine is mocked with a scoring system.
  In production this would call an internal ML service or a
  third-party recommendations API.

### Email Provider
- Mailersend is used.
- In production this would point to SendGrid, AWS SES, or similar.

### Campaign Configuration
- Birthday discount percentage (15%) is hardcoded as a constant.
- In production this would live in a `CampaignConfig` table, allowing
  marketing to adjust it without a deployment.

### Timezone
- All birthday window calculations are done in UTC.
- In production, customer timezone should be stored and respected
  so emails arrive at a reasonable local time.

### Scale
- The mock product catalog contains 8 products.
- In production the catalog would be fetched from a products service,
  filtered, and ranked by the ML engine.
- The scheduler queries one day at a time (birthday exactly 7 days away).
  At high scale this would be replaced with a paginated batch query.

## Security Assumptions

- JWTs expire after 7 days — aligned with the birthday campaign window.
- Discount codes are cryptographically random and not guessable.
- Codes are single-use and bound to a specific customer.
- All secrets are environment variables — never committed to source control.

## Out of Scope

- Customer registration and login
- Discount code application at checkout
- Push notifications (only email and in-app banner covered)
- Admin dashboard for campaign management
- Unsubscribe flow (URL is generated but handler not implemented)
- Multi-language / i18n support