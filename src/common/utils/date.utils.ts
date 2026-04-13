export class DateUtil {
  // Returns true if the customer's birthday falls within
  // the next `daysAhead` days (ignoring year)
  static isBirthdayWithinDays(dateOfBirth: Date, daysAhead: number): boolean {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const upcoming = new Date(
      today.getFullYear(),
      dateOfBirth.getMonth(),
      dateOfBirth.getDate(),
    );

    // Handle year boundary — if birthday already passed this year, check next year
    if (upcoming < today) {
      upcoming.setFullYear(today.getFullYear() + 1);
    }

    const diffMs = upcoming.getTime() - today.getTime();
    const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

    return diffDays <= daysAhead;
  }

  // Returns true if today falls within the customer's birthday week
  // window: 3 days before → 3 days after birthday
  static isWithinBirthdayWindow(
    dateOfBirth: Date,
    daysBefore = 3,
    daysAfter = 3,
  ): boolean {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const birthday = new Date(
      today.getFullYear(),
      dateOfBirth.getMonth(),
      dateOfBirth.getDate(),
    );

    const windowStart = new Date(birthday);
    windowStart.setDate(birthday.getDate() - daysBefore);

    const windowEnd = new Date(birthday);
    windowEnd.setDate(birthday.getDate() + daysAfter);
    windowEnd.setHours(23, 59, 59, 999);

    return today >= windowStart && today <= windowEnd;
  }

  static getCurrentCampaignYear(): number {
    return new Date().getFullYear();
  }
}
