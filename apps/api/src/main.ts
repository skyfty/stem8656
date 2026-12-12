import multipart from '@fastify/multipart';
import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import {
  FastifyAdapter,
  NestFastifyApplication,
} from '@nestjs/platform-fastify';

import { AppModule } from './app.module';
import { ApiExceptionFilter } from './common/api-exception.filter';
import { EnvelopeInterceptor } from './common/envelope.interceptor';

async function bootstrap() {
  const adapter = new FastifyAdapter({
    bodyLimit: Number(process.env.MAX_UPLOAD_MB ?? 100) * 1024 * 1024,
  });
  const app = await NestFactory.create<NestFastifyApplication>(
    AppModule,
    adapter,
    { bufferLogs: true },
  );
  await app.register(multipart, {
    limits: {
      fileSize: 500 * 1024 * 1024,
      files: 1,
    },
  });

  app.setGlobalPrefix('api/v1');
  app.enableCors({
    credentials: true,
    origin: true,
  });
  app.useGlobalPipes(
    new ValidationPipe({
      transform: true,
      whitelist: false,
    }),
  );
  app.useGlobalInterceptors(new EnvelopeInterceptor());
  app.useGlobalFilters(new ApiExceptionFilter());

  const host = process.env.API_HOST ?? '0.0.0.0';
  const port = Number(process.env.API_PORT ?? 3000);
  await app.listen(port, host);
  console.log(`STEM86 API listening on http://${host}:${port}/api/v1`);
}

void bootstrap();
