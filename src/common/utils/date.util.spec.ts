import { DateUtil } from './date.utils';

describe('DateUtil', () => {
  describe('isWithinBirthdayWindow()', () => {
    it('should return true on the birthday itself', () => {
      const today = new Date();
      const dob = new Date(1990, today.getMonth(), today.getDate());
      expect(DateUtil.isWithinBirthdayWindow(dob)).toBe(true);
    });

    it('should return true 3 days before birthday', () => {
      const future = new Date();
      future.setDate(future.getDate() + 3);
      const dob = new Date(1990, future.getMonth(), future.getDate());
      expect(DateUtil.isWithinBirthdayWindow(dob)).toBe(true);
    });

    it('should return false 4 days before birthday', () => {
      const future = new Date();
      future.setDate(future.getDate() + 4);
      const dob = new Date(1990, future.getMonth(), future.getDate());
      expect(DateUtil.isWithinBirthdayWindow(dob)).toBe(false);
    });
  });

  describe('isBirthdayWithinDays()', () => {
    it('should return true when birthday is exactly 7 days away', () => {
      const future = new Date();
      future.setDate(future.getDate() + 7);
      const dob = new Date(1990, future.getMonth(), future.getDate());
      expect(DateUtil.isBirthdayWithinDays(dob, 7)).toBe(true);
    });

    it('should return false when birthday is 8 days away', () => {
      const future = new Date();
      future.setDate(future.getDate() + 8);
      const dob = new Date(1990, future.getMonth(), future.getDate());
      expect(DateUtil.isBirthdayWithinDays(dob, 7)).toBe(false);
    });
  });
});
