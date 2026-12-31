import 'reflect-metadata';
import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.setGlobalPrefix('api');
  const rawCors = process.env.CORS_ORIGIN || '*';
  const origin =
    rawCors === '*'
      ? '*'
      : rawCors
          .split(',')
          .map((o) => o.trim())
          .filter(Boolean);
  app.enableCors({ origin, credentials: origin !== '*' });
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: false,
    }),
  );
  app.enableShutdownHooks();

  const port = Number(process.env.PORT || process.env.API_PORT || 3001);
  await app.listen(port, '0.0.0.0');
  console.log(`VisionGuard API Gateway listening on port ${port}`);
}

bootstrap();
