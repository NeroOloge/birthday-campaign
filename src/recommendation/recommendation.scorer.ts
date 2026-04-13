import { Injectable } from '@nestjs/common';
import {
  RecommendationContext,
  RecommendedProduct,
} from './recommendation.interface';
import { Customer } from 'generated/prisma/client';

Injectable();
export class RecommendationScorer {
  score(
    product: RecommendedProduct,
    customer: Customer,
    context: RecommendationContext,
  ): { score: number; reason: string } {
    let score = 0;
    const reasons: string[] = [];

    // Signal 1: Category preference match (highest weight)
    if (
      customer.preferences &&
      typeof customer.preferences === 'object' &&
      !Array.isArray(customer.preferences)
    ) {
      if (
        customer.preferences.categories &&
        Array.isArray(customer.preferences.categories) &&
        customer.preferences.categories.includes(product.category)
      ) {
        score += 0.5;
        reasons.push('matches your favourite categories');
      }
    }

    // Signal 2: Dietary flag alignment
    if (
      customer.preferences &&
      typeof customer.preferences === 'object' &&
      !Array.isArray(customer.preferences) &&
      this.alignsWithDietaryFlags(
        product,
        customer.preferences.dietaryFlags as string[] | undefined,
      )
    ) {
      score += 0.2;
      reasons.push('suits your dietary preferences');
    }

    // Signal 3: Birthday premium bias — slightly favour higher-value items
    // The idea: people treat themselves on birthdays
    if (context.campaignType === 'birthday' && product.price >= 7.0) {
      score += 0.15;
      reasons.push('a treat for your birthday');
    }

    // Signal 4: Add a small random factor to avoid always returning
    // the exact same products (simulates collaborative filtering noise)
    score += Math.random() * 0.15;

    // Clamp to 0-1
    score = Math.min(1, Math.max(0, score));

    const reason =
      reasons.length > 0
        ? `Recommended because it ${reasons.join(' and ')}`
        : 'Popular with customers like you';

    return { score, reason };
  }

  private alignsWithDietaryFlags(
    product: RecommendedProduct,
    flags: string[] = [],
  ): boolean {
    // Mock logic — in reality this would check product metadata
    const veganSafeCategories = ['vegetables', 'grains', 'condiments'];
    const glutenFreeSafeCategories = ['vegetables', 'dairy-eggs', 'condiments'];

    if (
      flags.includes('vegan') &&
      !veganSafeCategories.includes(product.category)
    ) {
      return false;
    }
    if (
      flags.includes('gluten-free') &&
      !glutenFreeSafeCategories.includes(product.category)
    ) {
      return false;
    }
    return flags.length > 0;
  }
}
