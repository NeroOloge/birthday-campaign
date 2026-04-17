import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { DiscountService } from 'src/discount/discount.service';
import { RecommendationService } from 'src/recommendation/recommendation.service';
import {
  BannerProductDto,
  BirthdayBannerResponseDto,
} from './birthday-banner-response.dto';
import { PrismaService } from 'src/prisma/prisma.service';
import { DateUtil } from 'src/common/utils/date.utils';

@Injectable()
export class CampaignService {
  private readonly logger = new Logger(CampaignService.name);

  constructor(
    private prisma: PrismaService,
    private readonly recommendationService: RecommendationService,
    private readonly discountService: DiscountService,
  ) {}

  async getBirthdayBanner(
    customerId: string,
  ): Promise<BirthdayBannerResponseDto> {
    try {
      const customer = await this.prisma.customer.findFirstOrThrow({
        where: { id: customerId },
      });

      const campaignYear = DateUtil.getCurrentCampaignYear();

      // Check if today is within the customer's birthday window
      const inWindow = DateUtil.isWithinBirthdayWindow(
        customer.dateOfBirth,
        3, // days before
        3, // days after
      );

      if (!inWindow) {
        return { showBanner: false };
      }

      // Fetch snapshot — only show banner if email was already sent
      // This ensures app and email are always in sync
      const snapshot = await this.recommendationService.getSnapshotForCustomer(
        customerId,
        campaignYear,
      );

      if (!snapshot || !snapshot.wasEmailedToCustomer) {
        this.logger.warn(
          `Customer ${customerId} in birthday window but no emailed snapshot found`,
        );
        return { showBanner: false };
      }

      // Fetch their active discount code
      const discountCode = await this.discountService.getActiveCodeForCustomer(
        customerId,
        campaignYear,
      );

      // Log the banner view — append only, don't block response
      this.logBannerViewed(customerId, campaignYear).catch((err) =>
        this.logger.error('Failed to log banner_viewed', err),
      );

      return {
        showBanner: true,
        discountCode: discountCode?.code,
        discountPercentage: discountCode
          ? Number(discountCode.discountPercentage)
          : undefined,
        validUntil: discountCode?.validUntil,
        products: snapshot.products as unknown as
          | BannerProductDto[]
          | undefined,
        bannerMessage: this.buildBannerMessage(customer.dateOfBirth),
      };
    } catch (error) {
      this.logger.error(error);
      if (error.code === 'P2025') {
        throw new NotFoundException(error.message);
      }
      throw error;
    }
  }

  // Generates a contextual message depending on where we are
  // in the birthday window
  private buildBannerMessage(dateOfBirth: Date): string {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const birthday = new Date(
      today.getFullYear(),
      dateOfBirth.getMonth(),
      dateOfBirth.getDate(),
    );

    const diffDays = Math.round(
      (birthday.getTime() - today.getTime()) / (1000 * 60 * 60 * 24),
    );

    if (diffDays > 0)
      return `Your birthday is in ${diffDays} day${diffDays > 1 ? 's' : ''}! 🎉`;
    if (diffDays === 0)
      return `Happy Birthday! 🎂 Enjoy your special discount!`;
    return `Hope you had a wonderful birthday! 🎁 Your discount is still active.`;
  }

  private async logBannerViewed(
    customerId: string,
    campaignYear: number,
  ): Promise<void> {
    await this.prisma.campaignLog.create({
      data: {
        customerId,
        campaignYear,
        event: 'BANNER_VIEWED',
      },
    });
  }
}
