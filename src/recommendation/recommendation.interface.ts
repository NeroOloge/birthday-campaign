export interface IRecommendationService {
  getRecommendations(
    customerId: string,
    context: RecommendationContext,
  ): Promise<RecommendedProduct[]>;
}

export interface RecommendationContext {
  campaignType: 'birthday' | 'seasonal' | 'reengagement';
  maxProducts: number;
  categories?: string[];
  excludeProductIds?: string[];
}

export interface RecommendedProduct {
  productId: string;
  name: string;
  imageUrl: string;
  price: number;
  currency: string;
  category: string;
  score: number; // confidence/relevance score 0-1
  reason: string; // e.g. "Based on your purchase history"
}
