import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import * as handlebars from 'handlebars';
import * as fs from 'fs';
import * as path from 'path';

@Injectable()
export class EmailTemplateCompiler implements OnModuleInit {
  private readonly logger = new Logger(EmailTemplateCompiler.name);
  private templates = new Map<string, handlebars.TemplateDelegate>();

  // Register helpers once on startup
  onModuleInit() {
    handlebars.registerHelper('formatDate', (date: Date) => {
      return new Date(date).toLocaleDateString('en-GB', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      });
    });

    // Pre-compile templates on startup — not on every send
    this.precompile('birthday');
    this.logger.log('Email templates compiled');
  }

  private precompile(templateName: string): void {
    const templatePath = path.join(
      __dirname,
      '../../public/templates',
      `${templateName}.hbs`,
    );
    const source = fs.readFileSync(templatePath, 'utf-8');
    this.templates.set(templateName, handlebars.compile(source));
  }

  render(templateName: string, context: Record<string, unknown>): string {
    const template = this.templates.get(templateName);
    if (!template) {
      throw new Error(`Template "${templateName}" not found`);
    }
    return template(context);
  }
}
