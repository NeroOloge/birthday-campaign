import { DiscountCodeGenerator } from './discount-code.generator';

describe('DiscountCodeGenerator', () => {
  let generator: DiscountCodeGenerator;

  beforeEach(() => {
    generator = new DiscountCodeGenerator();
  });

  describe('generate()', () => {
    it('should return a code in the correct format', () => {
      const code = generator.generate('customer-123', 2026);
      expect(code).toMatch(/^BDAY-2026-[A-F0-9]{6}$/);
    });

    it('should generate unique codes on each call', () => {
      const code1 = generator.generate('customer-123', 2026);
      const code2 = generator.generate('customer-123', 2026);
      expect(code1).not.toBe(code2);
    });
  });

  describe('getValidityWindow()', () => {
    it('should set validFrom to 7 days before birthday', () => {
      const dob = new Date('1990-06-15');
      const { validFrom } = generator.getValidityWindow(dob, 2026);
      expect(validFrom.getMonth()).toBe(5); // June
      expect(validFrom.getDate()).toBe(8); // 15 - 7 = 8
    });

    it('should set validUntil to 3 days after birthday at end of day', () => {
      const dob = new Date('1990-06-15');
      const { validUntil } = generator.getValidityWindow(dob, 2026);
      expect(validUntil.getDate()).toBe(18); // 15 + 3
      expect(validUntil.getHours()).toBe(23);
      expect(validUntil.getMinutes()).toBe(59);
    });

    it('should handle month boundary correctly', () => {
      // Birthday on Jan 2nd — validFrom should be Dec 26th
      const dob = new Date('1990-01-02');
      const { validFrom } = generator.getValidityWindow(dob, 2026);
      expect(validFrom.getMonth()).toBe(11); // December
      expect(validFrom.getDate()).toBe(26);
    });
  });
});
