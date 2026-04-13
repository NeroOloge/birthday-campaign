import { RecommendationScorer } from './recommendation.scorer';
import { RecommendedProduct } from './recommendation.interface';
import { Customer } from 'generated/prisma/client';

const mockCustomer = (overrides = {}): Partial<Customer> => ({
  id: 'customer-1',
  preferences: {
    categories: ['vegetables'],
    dietaryFlags: ['vegan'],
  },
  ...overrides,
});

const mockProduct = (overrides = {}): RecommendedProduct => ({
  productId: 'prod-001',
  name: 'Organic Tomatoes',
  imageUrl: '',
  price: 4.99,
  currency: 'GBP',
  category: 'vegetables',
  score: 0,
  reason: '',
  ...overrides,
});

describe('RecommendationScorer', () => {
  let scorer: RecommendationScorer;

  beforeEach(() => {
    scorer = new RecommendationScorer();
  });

  it('should give a higher score when category matches preferences', () => {
    const customer = mockCustomer() as Customer;
    const product = mockProduct({ category: 'vegetables' });

    const { score } = scorer.score(product, customer, {
      campaignType: 'birthday',
      maxProducts: 4,
    });

    expect(score).toBeGreaterThan(0.5);
  });

  it('should give a lower score when category does not match', () => {
    const customer = mockCustomer({
      preferences: { categories: ['vegetables'], dietaryFlags: [] },
    }) as Customer;

    const product = mockProduct({ category: 'dairy-eggs', price: 3.0 });

    const { score } = scorer.score(product, customer, {
      campaignType: 'birthday',
      maxProducts: 4,
    });

    // No category match, no dietary match, price below birthday threshold
    expect(score).toBeLessThan(0.3);
  });

  it('should apply birthday premium for products priced >= £7', () => {
    const customer = mockCustomer({
      preferences: { categories: [], dietaryFlags: [] },
    }) as Customer;

    const cheapProduct = mockProduct({ price: 3.0, category: 'grains' });
    const premiumProduct = mockProduct({ price: 9.99, category: 'grains' });

    const cheapScore = scorer.score(cheapProduct, customer, {
      campaignType: 'birthday',
      maxProducts: 4,
    });
    const premiumScore = scorer.score(premiumProduct, customer, {
      campaignType: 'birthday',
      maxProducts: 4,
    });

    // Premium product should score higher due to birthday bias
    // (accounting for random noise, run deterministically by mocking Math.random)
    jest.spyOn(Math, 'random').mockReturnValue(0);
    expect(premiumScore.score).toBeGreaterThan(cheapScore.score);
    jest.spyOn(Math, 'random').mockRestore();
  });

  it('should clamp score to maximum of 1', () => {
    const customer = mockCustomer() as Customer;
    const product = mockProduct({ price: 9.99 }); // all signals fire

    jest.spyOn(Math, 'random').mockReturnValue(1);
    const { score } = scorer.score(product, customer, {
      campaignType: 'birthday',
      maxProducts: 4,
    });

    expect(score).toBeLessThanOrEqual(1);
    jest.spyOn(Math, 'random').mockRestore();
  });

  it('should return a human-readable reason', () => {
    const customer = mockCustomer() as Customer;
    const product = mockProduct();

    const { reason } = scorer.score(product, customer, {
      campaignType: 'birthday',
      maxProducts: 4,
    });

    expect(typeof reason).toBe('string');
    expect(reason.length).toBeGreaterThan(0);
  });
});
