import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import * as request from 'supertest';
import * as http from 'http';
import { AppModule } from '../src/app.module';
import { JwtService } from '@nestjs/jwt';
import { createPrismaMock, PrismaMock } from 'src/prisma/prisma.service.mock';
import { PrismaService } from 'src/prisma/prisma.service';
import { Decimal } from '@prisma/client/runtime/client';
import { Event, Status } from '@prisma/client';
import { EmailTemplateCompiler } from 'src/email/email-template-compiler';
import { EmailService } from 'src/email/email.service';

interface BirthdayBannerResponse {
  showBanner: boolean;
  discountCode?: string;
  discountPercentage?: number;
  validUntil?: string;
  products?: Array<{
    productId: string;
    name: string;
    imageUrl: string;
    price: number;
    currency: string;
    reason: string;
  }>;
  bannerMessage?: string;
}

describe('CampaignController (e2e)', () => {
  let app: INestApplication<http.Server>;
  let prisma: PrismaMock;
  let jwtService: JwtService;

  const mockCustomer = {
    id: 'e2e-customer-uuid',
    firstName: 'Alice',
    lastName: 'Smith',
    email: 'alice@example.com',
    dateOfBirth: new Date(), // today = always in window
    status: Status.ACTIVE,
    preferences: { categories: ['vegetables'], dietaryFlags: [] },
    createdAt: new Date(),
  };

  const mockSnapshot = {
    id: 'snapshot-uuid',
    customerId: mockCustomer.id,
    campaignYear: new Date().getFullYear(),
    wasEmailedToCustomer: true,
    createdAt: new Date(),
    products: [
      {
        productId: 'prod-001',
        name: 'Organic Tomatoes',
        imageUrl: 'https://cdn.r-ainbow.com/products/tomatoes.jpg',
        price: 4.99,
        currency: 'GBP',
        category: 'vegetables',
        score: 0.85,
        reason: 'Matches your favourite categories',
      },
    ],
  };

  const mockDiscount = {
    id: 'discount-uuid',
    code: 'BDAY-2026-ABC123',
    discountPercentage: new Decimal(15),
    validFrom: new Date('2026-04-01'),
    validUntil: new Date('2026-12-31'),
    isUsed: false,
    isRevoked: false,
    usedAt: null,
    revokedAt: null,
    campaignYear: new Date().getFullYear(),
    customerId: mockCustomer.id,
    createdAt: new Date(),
  };

  beforeAll(async () => {
    prisma = createPrismaMock();

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue(prisma)
      .overrideProvider(EmailTemplateCompiler)
      .useValue({
        onModuleInit: jest.fn(),
        render: jest.fn().mockReturnValue('<html>mock email</html>'),
      })
      .overrideProvider(EmailService)
      .useValue({
        sendBirthdayEmail: jest.fn().mockResolvedValue({
          success: true,
          messageId: 'mock-message-id',
        }),
      })
      .compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true }));
    await app.init();

    jwtService = moduleFixture.get<JwtService>(JwtService);

    // Wire up all the Prisma calls the banner endpoint needs
    prisma.customer.findFirstOrThrow.mockResolvedValue(mockCustomer);
    prisma.productRecommendationSnapshot.findUnique.mockResolvedValue(
      mockSnapshot,
    );
    prisma.discountCode.findUnique.mockResolvedValue(mockDiscount);
    prisma.campaignLog.create.mockResolvedValue({
      id: 'log-uuid',
      customerId: mockCustomer.id,
      campaignYear: new Date().getFullYear(),
      event: Event.BANNER_VIEWED,
      errorMessage: null,
      emailMessageId: null,
      occurredAt: new Date(),
    });
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /campaign/birthday-banner → 401 without token', () => {
    return request(app.getHttpServer())
      .get('/campaign/birthday-banner')
      .expect(401);
  });

  it('GET /campaign/birthday-banner → 200 with valid JWT', async () => {
    const token = jwtService.sign({
      sub: mockCustomer.id,
      email: mockCustomer.email,
    });

    return request(app.getHttpServer())
      .get('/campaign/birthday-banner')
      .set('Authorization', `Bearer ${token}`)
      .expect(200)
      .expect((res) => {
        const body = res.body as BirthdayBannerResponse;
        expect(res.body).toHaveProperty('showBanner');
        expect(typeof body.showBanner).toBe('boolean');
      });
  });

  it('GET /campaign/birthday-banner → showBanner true when in window', async () => {
    const token = jwtService.sign({
      sub: mockCustomer.id,
      email: mockCustomer.email,
    });

    return request(app.getHttpServer())
      .get('/campaign/birthday-banner')
      .set('Authorization', `Bearer ${token}`)
      .expect(200)
      .expect((res) => {
        const body = res.body as BirthdayBannerResponse;
        expect(body.showBanner).toBe(true);
        expect(body.discountCode).toBe('BDAY-2026-ABC123');
        expect(body.products).toHaveLength(1);
      });
  });
});
