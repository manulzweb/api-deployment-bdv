import {
  HttpStatus,
  Injectable,
  type CallHandler,
  type ExecutionContext,
  type NestInterceptor,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { type Observable, tap } from 'rxjs';

/**
 * Sets `Location` on every creation (POST answered with 201) whose body has
 * an `id`: the URL of the new resource, the collection plus that id.
 */
@Injectable()
export class LocationHeaderInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const http = context.switchToHttp();
    const request = http.getRequest<Request>();
    const response = http.getResponse<Response>();

    return next.handle().pipe(
      tap((body) => {
        if (request.method !== 'POST') return;
        if (response.statusCode !== HttpStatus.CREATED) return;
        const id = createdId(body);
        if (!id) return;

        response.location(`${request.path}/${encodeURIComponent(id)}`);
      }),
    );
  }
}

function createdId(body: unknown): string | null {
  if (typeof body !== 'object' || body === null || !('id' in body)) return null;
  return typeof body.id === 'string' ? body.id : null;
}
