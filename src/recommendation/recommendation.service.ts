import { Injectable, Logger } from '@nestjs/common';
import {
  IRecommendationService,
  RecommendationContext,
  RecommendedProduct,
} from './recommendation.interface';
import { PrismaService } from 'src/prisma/prisma.service';
import { RecommendationScorer } from './recommendation.scorer';
import { MOCK_CATALOG } from './mock-catalog';
import { Prisma, ProductRecommendationSnapshot } from 'generated/prisma/client';

@Injectable()
export class RecommendationService implements IRecommendationService {
  private readonly logger = new Logger(RecommendationService.name);

  constructor(
    private prisma: PrismaService,
    private readonly scorer: RecommendationScorer,
  ) {}

  async getRecommendations(
    customerId: string,
    context: RecommendationContext,
  ): Promise<RecommendedProduct[]> {
    const customer = await this.prisma.customer.findUniqueOrThrow({
      where: { id: customerId },
    });

    // Filter out excluded products first
    const eligibleProducts = MOCK_CATALOG.filter(
      (p) => !context.excludeProductIds?.includes(p.productId),
    );

    // Score every eligible product
    const scored = eligibleProducts.map((product) => {
      const { score, reason } = this.scorer.score(product, customer, context);
      return { ...product, score, reason };
    });

    // Sort by score descending, take top N
    const topProducts = scored
      .sort((a, b) => b.score - a.score)
      .slice(0, context.maxProducts);

    this.logger.log(
      `Generated ${topProducts.length} recommendations for customer ${customerId}`,
    );

    return topProducts;
  }

  // Called by the campaign service ONCE and then stored — guarantees
  // the email and in-app banner always show identical products
  async getOrCreateSnapshot(
    customerId: string,
    campaignYear: number,
    context: RecommendationContext,
  ): Promise<ProductRecommendationSnapshot> {
    const existing = await this.prisma.productRecommendationSnapshot.findUnique(
      {
        where: {
          customerId_campaignYear: {
            customerId,
            campaignYear,
          },
        },
      },
    );

    if (existing) {
      this.logger.log(
        `Returning existing snapshot for customer ${customerId}, year ${campaignYear}`,
      );
      return existing;
    }

    // Generate fresh recommendations
    const products = await this.getRecommendations(customerId, context);

    const snapshot = await this.prisma.productRecommendationSnapshot.create({
      data: {
        customerId,
        campaignYear,
        products: products as unknown as Prisma.JsonArray,
        wasEmailedToCustomer: false,
      },
    });

    return snapshot;
  }

  async getSnapshotForCustomer(
    customerId: string,
    campaignYear: number,
  ): Promise<ProductRecommendationSnapshot | null> {
    return await this.prisma.productRecommendationSnapshot.findUnique({
      where: {
        customerId_campaignYear: {
          customerId,
          campaignYear,
        },
      },
    });
  }

  async markSnapshotAsEmailed(
    snapshotId: string,
    customerId: string,
    campaignYear: number,
  ): Promise<void> {
    await this.prisma.productRecommendationSnapshot.update({
      where: {
        customerId_campaignYear: {
          customerId,
          campaignYear,
        },
        id: snapshotId,
      },
      data: { wasEmailedToCustomer: true },
    });
  }
}
