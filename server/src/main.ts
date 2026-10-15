import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { API_DOCS_PATH, API_PREFIX, configureApp } from './app.setup.js';
import { APP_CONFIG, type AppConfig } from './config/configuration.js';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule, { bufferLogs: false });
  configureApp(app);
  app.enableShutdownHooks();
  const { port } = app.get(ConfigService).getOrThrow<AppConfig>(APP_CONFIG);
  await app.listen(port);
  const logger = new Logger('Bootstrap');
  logger.log(`API: http://localhost:${port}/${API_PREFIX} · Swagger: http://localhost:${port}/${API_DOCS_PATH}`);
}

await bootstrap();
