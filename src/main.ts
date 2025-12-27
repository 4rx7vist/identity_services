import { NestFactory } from '@nestjs/core';
import { Logger } from '@nestjs/common';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import { AppModule } from './app.module';

async function bootstrap() {
  const logger = new Logger('Bootstrap');
  const app = await NestFactory.create(AppModule);

  // Prefijo global /api
  app.setGlobalPrefix('api');

  // Configuración Swagger
  const config = new DocumentBuilder()
    .setTitle('Zelify API Prod')
    .setDescription('Microservicio de Identidad')
    .setVersion('1.0')
    .build();
  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('api/docs', app, document);

  const port = process.env.PORT ?? 3000;
  await app.listen(port);

  logger.log(`🚀 App running on: http://localhost:${port}/api`);
  logger.log(`📄 Swagger docs: http://localhost:${port}/api/docs`);
}
bootstrap();
