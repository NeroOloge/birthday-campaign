import { Module } from '@nestjs/common';
import { EmailService } from './email.service';
import { EmailTemplateCompiler } from './email-template-compiler';
import { ConfigModule } from '@nestjs/config';

@Module({
  imports: [ConfigModule],
  providers: [EmailService, EmailTemplateCompiler],
  exports: [EmailService],
})
export class EmailModule {}
