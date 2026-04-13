import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Logger,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { JwtAuthGuard } from 'src/common/guards/jwt-auth.guard';
import { CampaignService } from './campaign.service';
import { BirthdayBannerResponseDto } from './birthday-banner-response.dto';
import { CurrentUser } from 'src/common/decorators/current-user.decorator';

@ApiTags('Campaign')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('campaign')
export class CampaignController {
  private readonly logger = new Logger(CampaignController.name);

  constructor(private readonly campaignService: CampaignService) {}

  @Get('birthday-banner')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Get birthday banner content',
    description:
      'Returns personalised products and discount code if the customer ' +
      'is within their birthday window. Returns showBanner: false otherwise.',
  })
  @ApiResponse({
    status: 200,
    description: 'Banner data returned successfully',
    type: BirthdayBannerResponseDto,
  })
  @ApiResponse({ status: 401, description: 'Unauthorised' })
  async getBirthdayBanner(
    @CurrentUser() user: { customerId: string },
  ): Promise<BirthdayBannerResponseDto> {
    this.logger.log(`Birthday banner requested by customer ${user.customerId}`);
    return this.campaignService.getBirthdayBanner(user.customerId);
  }
}
