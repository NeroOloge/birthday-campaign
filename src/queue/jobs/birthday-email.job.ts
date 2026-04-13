export interface BirthdayEmailJob {
  customerId: string;
  campaignYear: number;
  scheduledAt: string; // ISO string — when the job was enqueued
}
