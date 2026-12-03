import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { ValidationPipe, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { SwaggerModule, DocumentBuilder } from "@nestjs/swagger";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import { AppModule } from "./app.module";

// Serialize BigInt (Prisma money columns) as strings in JSON responses.
(BigInt.prototype as unknown as { toJSON: () => string }).toJSON = function () {
  return this.toString();
};

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { bufferLogs: false });
  const config = app.get(ConfigService);
  const logger = new Logger("Bootstrap");

  // Behind a reverse proxy, trust its X-Forwarded-For so req.ip (rate limiting,
  // session records) is the real client and not the proxy.
  const trustProxy = config.get<string>("TRUST_PROXY", "false");
  app.set("trust proxy", trustProxy === "true" ? true : trustProxy === "false" ? false : Number(trustProxy));

  app.use(helmet());
  app.use(cookieParser());

  const origins = config
    .get<string>("CORS_ORIGINS", "http://localhost:3000")
    .split(",")
    .map((s) => s.trim());
  app.enableCors({ origin: origins, credentials: true });

  app.setGlobalPrefix(config.get<string>("API_GLOBAL_PREFIX", "api"));
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: false },
    }),
  );
  app.enableShutdownHooks();

  // The API map is useful in development but should not be public in production.
  const docsFlag = config.get<string>("ENABLE_API_DOCS");
  const docsEnabled = docsFlag ? docsFlag === "true" : config.get<string>("NODE_ENV") !== "production";
  if (docsEnabled) {
    const swaggerConfig = new DocumentBuilder()
      .setTitle("Escrow Platform API")
      .setDescription("Secure escrow transactions API. OpenAPI spec (spec §2, §17).")
      .setVersion("0.1.0")
      .addBearerAuth()
      .build();
    const document = SwaggerModule.createDocument(app, swaggerConfig);
    SwaggerModule.setup("api/docs", app, document);
  }

  const port = config.get<number>("API_PORT", 4000);
  await app.listen(port);
  logger.log(`API listening on http://localhost:${port}/${config.get("API_GLOBAL_PREFIX", "api")}`);
  if (docsEnabled) logger.log(`OpenAPI docs at http://localhost:${port}/api/docs`);
}

bootstrap().catch((err) => {
  // eslint-disable-next-line no-console
  console.error("Fatal bootstrap error:", err);
  process.exit(1);
});
