import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { BIRTHDAY_QUEUE, JobName } from './queue.constants';
import { BirthdayEmailJob } from './jobs/birthday-email.job';
import { RecommendationService } from '../recommendation/recommendation.service';
import { DiscountService } from '../discount/discount.service';
import { EmailService } from '../email/email.service';
import { PrismaService } from 'src/prisma/prisma.service';
import { EmailProduct } from 'src/email/email.interface';
import { CampaignLog } from 'generated/prisma/client';

@Processor(BIRTHDAY_QUEUE)
export class BirthdayConsumer extends WorkerHost {
  private readonly logger = new Logger(BirthdayConsumer.name);

  constructor(
    private readonly recommendationService: RecommendationService,
    private readonly discountService: DiscountService,
    private readonly emailService: EmailService,

    private prisma: PrismaService,
  ) {
    super();
  }

  async process(job: Job<BirthdayEmailJob>): Promise<void> {
    if (job.name !== JobName.SEND_BIRTHDAY_EMAIL) return;

    const { customerId, campaignYear } = job.data;
    this.logger.log(`Processing birthday job for customer ${customerId}`);

    // Log that we've picked up the job
    await this.writeLog(customerId, campaignYear, 'EMAIL_QUEUED');

    const customer = await this.prisma.customer.findUniqueOrThrow({
      where: { id: customerId },
    });

    // Step 1 — Get or create recommendation snapshot
    const snapshot = await this.recommendationService.getOrCreateSnapshot(
      customerId,
      campaignYear,
      {
        campaignType: 'birthday',
        maxProducts: 4,
        categories:
          (customer.preferences &&
            typeof customer.preferences === 'object' &&
            !Array.isArray(customer.preferences) &&
            (customer.preferences.categories as string[])) ||
          undefined,
      },
    );

    // Step 2 — Get or create discount code
    const discountCode = await this.discountService.getOrCreateDiscountCode(
      customerId,
      campaignYear,
    );

    // Step 3 — Send the email
    const result = await this.emailService.sendBirthdayEmail({
      customer: {
        id: customer.id,
        firstName: customer.firstName,
        email: customer.email,
        dateOfBirth: customer.dateOfBirth,
      },
      discountCode: discountCode.code,
      discountPercentage: Number(discountCode.discountPercentage),
      validUntil: discountCode.validUntil,
      recommendedProducts: snapshot.products as unknown as EmailProduct[],
    });

    // Step 4 — Log the outcome
    if (result.success) {
      await this.recommendationService.markSnapshotAsEmailed(
        snapshot.id,
        customerId,
        campaignYear,
      );
      await this.writeLog(
        customerId,
        campaignYear,
        'EMAIL_SENT',
        null,
        result.statusCode,
      );
      this.logger.log(
        `Birthday email successfully sent to customer ${customerId}`,
      );
    } else {
      await this.writeLog(
        customerId,
        campaignYear,
        'EMAIL_FAILED',
        result.error,
      );
      // Throwing causes BullMQ to retry according to job options
      throw new Error(`Email send failed: ${result.error}`);
    }
  }

  private async writeLog(
    customerId: string,
    campaignYear: number,
    event: CampaignLog['event'],
    errorMessage: string | null = null,
    emailMessageId?: string,
  ): Promise<void> {
    await this.prisma.campaignLog.create({
      data: {
        customerId,
        campaignYear,
        event,
        errorMessage: errorMessage ?? null,
        emailMessageId: emailMessageId ?? null,
      },
    });
  }
}
