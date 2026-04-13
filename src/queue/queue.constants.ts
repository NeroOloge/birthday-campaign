export const BIRTHDAY_QUEUE = 'birthday-campaign';

export const JobName = {
  SEND_BIRTHDAY_EMAIL: 'send-birthday-email',
} as const;

export type JobName = (typeof JobName)[keyof typeof JobName];
