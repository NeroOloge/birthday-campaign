// discount/discount.service.ts

import {
  Injectable,
  Logger,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';
import { DiscountCodeGenerator } from './discount-code.generator';
import {
  IDiscountService,
  DiscountValidationResult,
} from './discount.interface';
import { PrismaService } from 'src/prisma/prisma.service';
import { DiscountCode } from '@prisma/client';

// Configurable — could come from a ConfigService or campaign config table
const BIRTHDAY_DISCOUNT_PERCENTAGE = 15;

@Injectable()
export class DiscountService implements IDiscountService {
  private readonly logger = new Logger(DiscountService.name);

  constructor(
    private prisma: PrismaService,
    private readonly generator: DiscountCodeGenerator,
  ) {}

  // ─── Core Campaign Method ─────────────────────────────────────────────────

  async getOrCreateDiscountCode(
    customerId: string,
    campaignYear: number,
  ): Promise<DiscountCode> {
    // Return existing code if already generated — idempotent
    const existing = await this.prisma.discountCode.findUnique({
      where: {
        customerId_campaignYear: {
          customerId,
          campaignYear,
        },
      },
    });

    if (existing) {
      this.logger.log(
        `Returning existing discount code for customer ${customerId}, year ${campaignYear}`,
      );
      return existing;
    }

    const customer = await this.prisma.customer.findUniqueOrThrow({
      where: { id: customerId },
    });

    const { validFrom, validUntil } = this.generator.getValidityWindow(
      customer.dateOfBirth,
      campaignYear,
    );

    // Safely handle race conditions
    // (e.g. two workers picking up the same customer simultaneously)
    // Double check
    const doubleCheck = await this.prisma.discountCode.findUnique({
      where: {
        customerId_campaignYear: {
          customerId,
          campaignYear,
        },
      },
    });

    if (doubleCheck) return doubleCheck;

    const code = this.generator.generate(customerId, campaignYear);

    try {
      const discount = await this.prisma.discountCode.create({
        data: {
          code,
          discountPercentage: BIRTHDAY_DISCOUNT_PERCENTAGE,
          validFrom,
          validUntil,
          campaignYear,
          customerId,
          isUsed: false,
          isRevoked: false,
        },
      });

      this.logger.log(
        `Created discount code ${code} for customer ${customerId}`,
      );

      return discount;
    } catch (error) {
      // Another worker created the code between our double-check and create
      if (error.code === 'P2002') {
        return this.prisma.discountCode.findUniqueOrThrow({
          where: {
            customerId_campaignYear: { customerId, campaignYear },
          },
        });
      }
      throw error;
    }
  }

  // ─── Validation ───────────────────────────────────────────────────────────

  async validateDiscountCode(
    code: string,
    customerId?: string,
  ): Promise<DiscountValidationResult> {
    const discount = await this.prisma.discountCode.findFirst({
      where: { code },
    });

    if (!discount) {
      return { isValid: false, reason: 'not_found' };
    }

    if (discount.isRevoked) {
      return { isValid: false, reason: 'revoked' };
    }

    if (discount.isUsed) {
      return { isValid: false, reason: 'already_used' };
    }

    const now = new Date();
    if (now < discount.validFrom || now > discount.validUntil) {
      return { isValid: false, reason: 'expired' };
    }

    // Optionally enforce that only the intended customer can use it
    if (customerId && discount.customerId !== customerId) {
      return { isValid: false, reason: 'wrong_customer' };
    }

    return {
      isValid: true,
      discountPercentage: Number(discount.discountPercentage),
    };
  }

  // ─── Redemption ───────────────────────────────────────────────────────────

  async redeemDiscountCode(code: string, customerId: string): Promise<void> {
    // Validate first
    const validation = await this.validateDiscountCode(code, customerId);

    if (!validation.isValid) {
      throw new ConflictException(`Cannot redeem code: ${validation.reason}`);
    }

    // Atomic update — only marks as used if it hasn't been used yet
    // Prevents race conditions on simultaneous redemption attempts
    const result = await this.prisma.discountCode.updateMany({
      where: { code, isUsed: false, isRevoked: false },
      data: { isUsed: true, usedAt: new Date() },
    });

    if (result.count === 0) {
      throw new ConflictException('Discount code was already redeemed');
    }

    this.logger.log(`Discount code ${code} redeemed by customer ${customerId}`);
  }

  // ─── Revocation ───────────────────────────────────────────────────────────

  async revokeDiscountCode(code: string): Promise<void> {
    const discount = await this.prisma.discountCode.findFirst({
      where: { code },
    });

    if (!discount) {
      throw new NotFoundException(`Discount code ${code} not found`);
    }

    if (discount.isRevoked) {
      this.logger.warn(`Code ${code} is already revoked — skipping`);
      return;
    }
    await this.prisma.discountCode.update({
      where: { code },
      data: {
        isRevoked: true,
      },
    });

    this.logger.log(`Discount code ${code} revoked`);
  }

  // ─── Helpers ──────────────────────────────────────────────────────────────

  async getActiveCodeForCustomer(
    customerId: string,
    campaignYear: number,
  ): Promise<DiscountCode | null> {
    return this.prisma.discountCode.findUnique({
      where: {
        customerId_campaignYear: {
          customerId,
          campaignYear,
        },
        isUsed: false,
        isRevoked: false,
      },
    });
  }
}
