export interface IEmailService {
  sendBirthdayEmail(payload: BirthdayEmailPayload): Promise<EmailSendResult>;
}

export interface BirthdayEmailPayload {
  customer: {
    id: string;
    firstName: string;
    email: string;
    dateOfBirth: Date;
  };
  discountCode: string;
  discountPercentage: number;
  validUntil: Date;
  recommendedProducts: EmailProduct[];
}

export interface EmailProduct {
  productId: string;
  name: string;
  imageUrl: string;
  price: number;
  currency: string;
  reason: string;
}

export interface EmailSendResult {
  success: boolean;
  statusCode?: string; // returned by provider, stored in CampaignLog
  error?: string;
}
