import { Test, TestingModule } from '@nestjs/testing';
import { ConflictException } from '@nestjs/common';
import { DiscountService } from './discount.service';
import { DiscountCodeGenerator } from './discount-code.generator';
import { createPrismaMock, PrismaMock } from 'src/prisma/prisma.service.mock';
import { PrismaService } from 'src/prisma/prisma.service';
import { Decimal } from '@prisma/client/runtime/client';
import { Status } from '@prisma/client';

const mockCustomer = {
  id: 'customer-uuid',
  firstName: 'Alice',
  email: 'alice@example.com',
  dateOfBirth: new Date('1990-04-20'),
  status: Status.ACTIVE,
  preferences: null,
  lastName: 'Smith',
  createdAt: new Date(),
};

const mockDiscountCode = {
  id: 'discount-uuid',
  code: 'BDAY-2026-ABC123',
  discountPercentage: 15 as unknown as Decimal,
  validFrom: new Date('2026-04-13'),
  validUntil: new Date('2026-04-23'),
  isUsed: false,
  isRevoked: false,
  usedAt: null,
  revokedAt: null,
  campaignYear: 2026,
  customerId: 'customer-uuid',
  createdAt: new Date(),
};

describe('DiscountService', () => {
  let service: DiscountService;
  let prisma: PrismaMock;

  beforeEach(async () => {
    prisma = createPrismaMock();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        DiscountService,
        DiscountCodeGenerator,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    service = module.get<DiscountService>(DiscountService);
  });

  describe('getOrCreateDiscountCode()', () => {
    it('should return existing code if one exists for this year', async () => {
      prisma.discountCode.findUnique.mockResolvedValue(mockDiscountCode);

      const result = await service.getOrCreateDiscountCode(
        'customer-uuid',
        2026,
      );

      expect(result).toEqual(mockDiscountCode);
      expect(prisma.discountCode.findUnique).toHaveBeenCalledTimes(1);
      expect(prisma.discountCode.create).not.toHaveBeenCalled();
    });

    it('should create a new code if none exists', async () => {
      prisma.discountCode.findUnique.mockResolvedValue(null);
      prisma.customer.findUniqueOrThrow.mockResolvedValue(mockCustomer);
      prisma.discountCode.create.mockResolvedValue(mockDiscountCode);

      const result = await service.getOrCreateDiscountCode(
        'customer-uuid',
        2026,
      );

      expect(prisma.discountCode.create).toHaveBeenCalledTimes(1);
      expect(result.code).toMatch(/^BDAY-2026-/);
    });

    it('should handle race condition and return existing on P2002', async () => {
      // First findUnique (initial check) → null
      // Second findUnique (double-check) → null, so it proceeds to create
      prisma.discountCode.findUnique
        .mockResolvedValueOnce(null) // initial check
        .mockResolvedValueOnce(null); // double-check

      prisma.customer.findUniqueOrThrow.mockResolvedValue(mockCustomer);

      // create throws P2002
      const p2002Error = Object.assign(new Error(), { code: 'P2002' });
      prisma.discountCode.create.mockRejectedValue(p2002Error);

      // findUniqueOrThrow called in the catch block
      prisma.discountCode.findUniqueOrThrow.mockResolvedValue(mockDiscountCode);

      const result = await service.getOrCreateDiscountCode(
        'customer-uuid',
        2026,
      );

      expect(result).toEqual(mockDiscountCode);
    });
  });

  describe('validateDiscountCode()', () => {
    it('should return not_found for unknown code', async () => {
      prisma.discountCode.findUnique.mockResolvedValue(null);

      const result = await service.validateDiscountCode('INVALID');

      expect(result).toEqual({ isValid: false, reason: 'not_found' });
    });

    it('should return revoked for a revoked code', async () => {
      prisma.discountCode.findFirst.mockResolvedValue({
        ...mockDiscountCode,
        isRevoked: true,
      });

      const result = await service.validateDiscountCode('BDAY-2026-ABC123');

      expect(result).toEqual({ isValid: false, reason: 'revoked' });
    });

    it('should return already_used for a used code', async () => {
      prisma.discountCode.findFirst.mockResolvedValue({
        ...mockDiscountCode,
        isUsed: true,
      });

      const result = await service.validateDiscountCode('BDAY-2026-ABC123');

      expect(result).toEqual({ isValid: false, reason: 'already_used' });
    });

    it('should return expired when outside validity window', async () => {
      prisma.discountCode.findFirst.mockResolvedValue({
        ...mockDiscountCode,
        validFrom: new Date('2025-01-01'),
        validUntil: new Date('2025-01-10'),
      });

      const result = await service.validateDiscountCode('BDAY-2026-ABC123');

      expect(result).toEqual({ isValid: false, reason: 'expired' });
    });

    it('should return valid for a valid code within window', async () => {
      prisma.discountCode.findFirst.mockResolvedValue(mockDiscountCode);

      const result = await service.validateDiscountCode('BDAY-2026-ABC123');

      expect(result.isValid).toBe(true);
      expect(result.discountPercentage).toBe(15);
    });

    it('should return wrong_customer when customerId does not match', async () => {
      prisma.discountCode.findFirst.mockResolvedValue(mockDiscountCode);

      const result = await service.validateDiscountCode(
        'BDAY-2026-ABC123',
        'wrong-customer-id',
      );

      expect(result).toEqual({ isValid: false, reason: 'wrong_customer' });
    });
  });

  describe('redeemDiscountCode()', () => {
    it('should throw ConflictException when code is invalid', async () => {
      prisma.discountCode.findUnique.mockResolvedValue(null);

      await expect(
        service.redeemDiscountCode('INVALID', 'customer-uuid'),
      ).rejects.toThrow(ConflictException);
    });

    it('should throw ConflictException if updateMany affects 0 rows', async () => {
      prisma.discountCode.findUnique.mockResolvedValue(mockDiscountCode);
      prisma.discountCode.updateMany.mockResolvedValue({ count: 0 });

      await expect(
        service.redeemDiscountCode('BDAY-2026-ABC123', 'customer-uuid'),
      ).rejects.toThrow(ConflictException);
    });

    it('should succeed when code is valid and not yet used', async () => {
      prisma.discountCode.findFirst.mockResolvedValue(mockDiscountCode);
      prisma.discountCode.updateMany.mockResolvedValue({ count: 1 });

      await expect(
        service.redeemDiscountCode('BDAY-2026-ABC123', 'customer-uuid'),
      ).resolves.not.toThrow();
    });
  });
});
