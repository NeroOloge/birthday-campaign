import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { BirthdayProducer } from '../queue/birthday.producer';
import { PrismaService } from 'src/prisma/prisma.service';
import { DateUtil } from 'src/common/utils/date.utils';
import { Customer, Prisma } from 'generated/prisma/client';

@Injectable()
export class BirthdayScheduler {
  private readonly logger = new Logger(BirthdayScheduler.name);

  constructor(
    private prisma: PrismaService,
    private readonly birthdayProducer: BirthdayProducer,
  ) {}

  // Runs every day at 2:00 AM
  @Cron(CronExpression.EVERY_DAY_AT_2AM)
  async handleDailyBirthdayScan(): Promise<void> {
    this.logger.log('Birthday scan started');
    const campaignYear = DateUtil.getCurrentCampaignYear();

    const candidates = await this.getUpcomingBirthdayCustomers();
    this.logger.log(`Found ${candidates.length} candidate(s)`);

    let enqueued = 0;
    let skipped = 0;

    for (const customer of candidates) {
      const alreadyProcessed = await this.wasAlreadyEmailed(
        customer.id,
        campaignYear,
      );

      if (alreadyProcessed) {
        skipped++;
        continue;
      }

      await this.birthdayProducer.enqueueBirthdayEmail({
        customerId: customer.id,
        campaignYear,
        scheduledAt: new Date().toISOString(),
      });

      enqueued++;
    }

    this.logger.log(
      `Birthday scan complete — enqueued: ${enqueued}, skipped: ${skipped}`,
    );
  }

  // Fetch active customers whose birthday falls in the next 7 days
  // Uses DB-level month/day filtering for efficiency at scale
  private async getUpcomingBirthdayCustomers(): Promise<Customer[]> {
    const targetDate = new Date();
    targetDate.setDate(targetDate.getDate() + 7);

    const targetMonth = targetDate.getMonth() + 1;
    const targetDay = targetDate.getDate();

    return await this.prisma.$queryRaw<Customer[]>(Prisma.sql`
      SELECT *
      FROM "Customer"
      WHERE
        EXTRACT(MONTH FROM "dateOfBirth") = ${targetMonth}
        AND EXTRACT(DAY FROM "dateOfBirth") = ${targetDay}
        AND "status" = 'ACTIVE'
    `);
  }

  // Guard — checks CampaignLog for a successful email_sent event this year
  private async wasAlreadyEmailed(
    customerId: string,
    campaignYear: number,
  ): Promise<boolean> {
    const log = await this.prisma.campaignLog.findUnique({
      where: {
        customerId_campaignYear_event: {
          customerId,
          campaignYear,
          event: 'EMAIL_SENT',
        },
      },
    });
    return !!log;
  }
}
