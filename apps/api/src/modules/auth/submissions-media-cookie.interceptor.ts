import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { tap } from 'rxjs/operators';
import { extractJwtToken, setSubmissionsMediaCookie } from './auth-cookie';

@Injectable()
export class SubmissionsMediaCookieInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const httpContext = context.switchToHttp();
    const request = httpContext.getRequest<Record<string, unknown>>();
    const response = httpContext.getResponse<{
      setHeader(name: string, value: string | string[]): void;
      getHeader(name: string): number | string | string[] | undefined;
    }>();
    const token = extractJwtToken(request);
    const forwardedProtoHeader = request.headers as
      | Record<string, string | string[] | undefined>
      | undefined;
    const forwardedProto = Array.isArray(forwardedProtoHeader?.['x-forwarded-proto'])
      ? forwardedProtoHeader?.['x-forwarded-proto'][0]
      : forwardedProtoHeader?.['x-forwarded-proto'];
    const secure =
      forwardedProto === 'https' ||
      (typeof request.protocol === 'string' && request.protocol === 'https');

    return next.handle().pipe(
      tap((body) => {
        const bodyToken =
          body &&
          typeof body === 'object' &&
          'accessToken' in body &&
          typeof (body as { accessToken?: unknown }).accessToken === 'string'
            ? (body as { accessToken: string }).accessToken
            : null;

        if (bodyToken || token) {
          setSubmissionsMediaCookie(response, bodyToken ?? token ?? '', secure);
        }
      }),
    );
  }
}
