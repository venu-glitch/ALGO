import 'reflect-metadata';
import * as fs from 'node:fs';
import * as path from 'node:path';
import express from 'express';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.enableCors({
    origin: true,
    credentials: true,
  });

  // Serve built Web App (apps/web/dist) on the same unified URL when present
  const webDist = path.resolve(__dirname, '../../web/dist');
  if (fs.existsSync(webDist)) {
    const server = app.getHttpAdapter().getInstance();
    server.use(express.static(webDist));
    server.get(/^(?!\/v1(\/|$)).*/, (_req: express.Request, res: express.Response) => {
      res.sendFile(path.join(webDist, 'index.html'));
    });
  }

  const port = Number(process.env.PORT || 4000);
  await app.listen(port, '0.0.0.0');
  console.log(`ALGO unified server listening on http://localhost:${port}`);
}

bootstrap();
