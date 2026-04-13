import { Module } from '@nestjs/common';
import { RecommendationService } from './recommendation.service';
import { RecommendationScorer } from './recommendation.scorer';

@Module({
  imports: [],
  providers: [RecommendationService, RecommendationScorer],
  exports: [RecommendationService],
})
export class RecommendationModule {}
