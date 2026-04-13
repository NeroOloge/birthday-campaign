// test/campaign.e2e-spec.ts

import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import * as request from 'supertest';
import { AppModule } from '../src/app.module';
import { JwtService } from '@nestjs/jwt';
import { createPrismaMock, PrismaMock } from 'src/prisma/prisma.service.mock';
import { PrismaService } from 'src/prisma/prisma.service';

describe('CampaignController (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaMock;
  let jwtService: JwtService;

  const mockCustomer = {
    id: 'e2e-customer-uuid',
    firstName: 'Alice',
    lastName: 'Smith',
    email: 'alice@example.com',
    dateOfBirth: new Date(), // today = always in window
    status: 'ACTIVE',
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
    discountPercentage: 15,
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

    // Wire up all the Prisma calls the banner endpoint needs
    prisma.customer.findUniqueOrThrow.mockResolvedValue(mockCustomer);
    prisma.productRecommendationSnapshot.findFirst.mockResolvedValue(
      mockSnapshot,
    );
    prisma.discountCode.findFirst.mockResolvedValue(mockDiscount);
    prisma.campaignLog.create.mockResolvedValue({} as any);

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue(prisma)
      .compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true }));
    await app.init();

    jwtService = moduleFixture.get<JwtService>(JwtService);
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
        expect(res.body).toHaveProperty('showBanner');
        expect(typeof res.body.showBanner).toBe('boolean');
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
        expect(res.body.showBanner).toBe(true);
        expect(res.body.discountCode).toBe('BDAY-2026-ABC123');
        expect(res.body.products).toHaveLength(1);
      });
  });
});
