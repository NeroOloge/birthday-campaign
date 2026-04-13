import { Module } from '@nestjs/common';
import { CampaignService } from './campaign.service';
import { CampaignController } from './campaign.controller';
import { PassportModule } from '@nestjs/passport';
import { JwtModule } from '@nestjs/jwt';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { RecommendationModule } from 'src/recommendation/recommendation.module';
import { DiscountModule } from 'src/discount/discount.module';
import { JwtStrategy } from 'src/common/guards/jwt.strategy';
import { JwtAuthGuard } from 'src/common/guards/jwt-auth.guard';

@Module({
  imports: [
    PassportModule,
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.get<string>('JWT_SECRET'),
        signOptions: { expiresIn: '7d' },
      }),
    }),
    RecommendationModule,
    DiscountModule,
  ],
  providers: [CampaignService, JwtStrategy, JwtAuthGuard],
  controllers: [CampaignController],
})
export class CampaignModule {}
