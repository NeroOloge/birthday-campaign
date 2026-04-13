import { Module } from '@nestjs/common';
import { DiscountService } from './discount.service';
import { DiscountCodeGenerator } from './discount-code.generator';

@Module({
  imports: [],
  providers: [DiscountService, DiscountCodeGenerator],
  exports: [DiscountService],
})
export class DiscountModule {}
