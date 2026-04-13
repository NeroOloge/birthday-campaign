import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { ValidationPipe } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  // Global validation
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true, // strip unknown fields
      forbidNonWhitelisted: true,
      transform: true, // auto-transform payloads to DTO types
    }),
  );

  // Swagger
  const config = new DocumentBuilder()
    .setTitle('R-ainbow Birthday Campaign API')
    .setDescription(
      'Handles birthday discount campaigns — email delivery, ' +
        'in-app banner serving, and discount code management.',
    )
    .setVersion('1.0')
    .addBearerAuth()
    .addTag('Campaign', 'Birthday banner and campaign endpoints')
    .addTag('Discount', 'Discount code validation and redemption')
    .build();

  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('api', app, document, {
    swaggerOptions: {
      persistAuthorization: true, // keeps JWT across page refreshes
    },
  });

  await app.listen(process.env.PORT ?? 3000);
}
bootstrap();
