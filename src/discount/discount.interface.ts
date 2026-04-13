import { DiscountCode } from 'generated/prisma/client';

export interface IDiscountService {
  getOrCreateDiscountCode(
    customerId: string,
    campaignYear: number,
  ): Promise<DiscountCode>;

  validateDiscountCode(code: string): Promise<DiscountValidationResult>;
  redeemDiscountCode(code: string, customerId: string): Promise<void>;
  revokeDiscountCode(code: string): Promise<void>;
}

export interface DiscountValidationResult {
  isValid: boolean;
  discountPercentage?: number;
  reason?:
    | 'expired'
    | 'already_used'
    | 'revoked'
    | 'not_found'
    | 'wrong_customer';
}
