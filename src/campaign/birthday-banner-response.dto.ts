import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class BannerProductDto {
  @ApiProperty({ example: 'prod-001' })
  productId: string;

  @ApiProperty({ example: 'Organic Heirloom Tomatoes' })
  name: string;

  @ApiProperty({ example: 'https://cdn.r-ainbow.com/products/tomatoes.jpg' })
  imageUrl: string;

  @ApiProperty({ example: 4.99 })
  price: number;

  @ApiProperty({ example: 'GBP' })
  currency: string;

  @ApiProperty({ example: 'Matches your favourite categories' })
  reason: string;
}

export class BirthdayBannerResponseDto {
  @ApiProperty({ example: true })
  showBanner: boolean;

  @ApiPropertyOptional({ example: 'BDAY-2026-A3F9X' })
  discountCode?: string;

  @ApiPropertyOptional({ example: 15 })
  discountPercentage?: number;

  @ApiPropertyOptional({ example: '2026-04-20T23:59:59.000Z' })
  validUntil?: Date;

  @ApiPropertyOptional({ type: [BannerProductDto] })
  products?: BannerProductDto[];

  @ApiPropertyOptional({
    example: 'Your birthday is coming up!',
  })
  bannerMessage?: string;
}