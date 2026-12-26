import {
  applyDecorators,
  BadRequestException,
  CallHandler,
  ExecutionContext,
  Injectable,
  Logger,
  NestInterceptor,
  UseInterceptors,
} from "@nestjs/common";
import { HTTP_CODE_METADATA } from "@nestjs/common/constants";
import { Reflector } from "@nestjs/core";
import { ApiHeader } from "@nestjs/swagger";
import { createHash } from "node:crypto";
import type { Request, Response } from "express";
import { catchError, concatMap, from, Observable, of, throwError } from "rxjs";
import type { AuthUser } from "../decorators/current-user.decorator";
import { IdempotencyService } from "./idempotency.service";

export const IDEMPOTENCY_HEADER = "idempotency-key";
// Visible ASCII, 1–255 chars (a UUID is the usual choice).
const KEY_PATTERN = /^[\x21-\x7e]{1,255}$/;

export function hashRequest(method: string, path: string, body: unknown): string {
  return createHash("sha256")
    .update(JSON.stringify([method.toUpperCase(), path, body ?? null]))
    .digest("hex");
}

/**
 * Honours an optional `Idempotency-Key` header. The first request with a key runs
 * normally and its successful response is stored; a retry with the same key and
 * payload gets that stored response (with `Idempotent-Replayed: true`) instead of
 * running again. Reusing a key with a different payload is a 422; a retry while
 * the first is still running is a 409. Failed requests are forgotten so the same
 * key can be retried. Requests without the header are untouched.
 *
 * Runs after the guards, so keys are scoped to the authenticated user.
 */
@Injectable()
export class IdempotencyInterceptor implements NestInterceptor {
  private readonly logger = new Logger(IdempotencyInterceptor.name);

  constructor(
    private readonly idempotency: IdempotencyService,
    private readonly reflector: Reflector,
  ) {}

  async intercept(context: ExecutionContext, next: CallHandler): Promise<Observable<unknown>> {
    const http = context.switchToHttp();
    const req = http.getRequest<Request & { user?: AuthUser }>();
    const res = http.getResponse<Response>();

    const raw = req.header(IDEMPOTENCY_HEADER);
    if (raw === undefined) return next.handle();
    const key = raw.trim();
    if (!KEY_PATTERN.test(key)) {
      throw new BadRequestException("Idempotency-Key must be 1–255 visible ASCII characters.");
    }
    const userId = req.user?.id;
    if (!userId) return next.handle(); // only authenticated routes are keyed

    const path = req.originalUrl.split("?")[0] ?? req.originalUrl;
    const requestHash = hashRequest(req.method, path, req.body);
    const claim = await this.idempotency.claim(userId, key, requestHash);

    if (claim.kind === "replay") {
      res.setHeader("Idempotent-Replayed", "true");
      // Same route, so Nest applies the same status code it did the first time.
      return of(claim.responseBody);
    }

    const statusCode =
      this.reflector.get<number | undefined>(HTTP_CODE_METADATA, context.getHandler()) ??
      (req.method === "POST" ? 201 : 200);

    return next.handle().pipe(
      concatMap((body) =>
        from(
          this.idempotency.complete(userId, key, statusCode, body).then(
            () => body,
            (err: unknown) => {
              // The action already succeeded; don't fail the response over the cache.
              this.logger.error(`Couldn't store idempotent response for key ${key}: ${String(err)}`);
              return body;
            },
          ),
        ),
      ),
      catchError((err: unknown) =>
        from(
          this.idempotency.release(userId, key).catch((releaseErr: unknown) => {
            this.logger.error(`Couldn't release idempotency key ${key}: ${String(releaseErr)}`);
          }),
        ).pipe(concatMap(() => throwError(() => err))),
      ),
    );
  }
}

/** Accept an optional Idempotency-Key header on this route. */
export function Idempotent(): MethodDecorator & ClassDecorator {
  return applyDecorators(
    UseInterceptors(IdempotencyInterceptor),
    ApiHeader({
      name: "Idempotency-Key",
      required: false,
      description:
        "Unique key (e.g. a UUID) for this attempt. Retrying with the same key returns the original result instead of repeating the action.",
    }),
  );
}
