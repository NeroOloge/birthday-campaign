import { Injectable } from '@nestjs/common';
import { randomBytes } from 'crypto';

@Injectable()
export class DiscountCodeGenerator {
  generate(customerId: string, year: number): string {
    // Format: BDAY-2026-A3F9XK
    // Cryptographically random suffix — not guessable
    const suffix = randomBytes(3).toString('hex').toUpperCase(); // 6 chars
    return `BDAY-${year}-${suffix}`;
  }

  // Calculates the validity window around the customer's birthday
  getValidityWindow(
    dateOfBirth: Date,
    year: number,
  ): {
    validFrom: Date;
    validUntil: Date;
  } {
    // Window: 7 days before birthday → 3 days after
    const birthday = new Date(
      year,
      dateOfBirth.getMonth(),
      dateOfBirth.getDate(),
    );

    const validFrom = new Date(birthday);
    validFrom.setDate(birthday.getDate() - 7);

    const validUntil = new Date(birthday);
    validUntil.setDate(birthday.getDate() + 3);
    validUntil.setHours(23, 59, 59, 999); // end of that day

    return { validFrom, validUntil };
  }
}
