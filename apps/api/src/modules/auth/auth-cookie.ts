const SUBMISSIONS_MEDIA_COOKIE = 'revayatbot_submissions_media_token';
const SUBMISSIONS_MEDIA_COOKIE_PATH = '/api/admin/submissions';
const SUBMISSIONS_MEDIA_COOKIE_MAX_AGE_SECONDS = 30 * 60;
const PUBLIC_SESSION_COOKIE = 'revayatbot_public_session_token';
const PUBLIC_SESSION_COOKIE_PATH = '/api/v1/my-submissions';
const PUBLIC_SESSION_COOKIE_MAX_AGE_SECONDS = 30 * 24 * 60 * 60;

type HttpRequestLike = {
  headers?: Record<string, string | string[] | undefined>;
  query?: Record<string, unknown>;
};

type HttpResponseLike = {
  setHeader(name: string, value: string | string[]): void;
  getHeader(name: string): number | string | string[] | undefined;
};

function normalizeHeaderValue(value?: string | string[]) {
  if (Array.isArray(value)) {
    return value.join('; ');
  }

  return value ?? '';
}

function parseCookieHeader(cookieHeader: string) {
  return cookieHeader
    .split(';')
    .map((part) => part.trim())
    .filter(Boolean)
    .reduce<Record<string, string>>((cookies, part) => {
      const separatorIndex = part.indexOf('=');
      if (separatorIndex <= 0) {
        return cookies;
      }

      const key = part.slice(0, separatorIndex).trim();
      const value = part.slice(separatorIndex + 1).trim();
      cookies[key] = decodeURIComponent(value);
      return cookies;
    }, {});
}

function createCookieValue(input: {
  name: string;
  token: string;
  path: string;
  maxAge: number;
  secure: boolean;
}) {
  return [
    `${input.name}=${encodeURIComponent(input.token)}`,
    `Max-Age=${input.maxAge}`,
    `Path=${input.path}`,
    'HttpOnly',
    'SameSite=Lax',
    input.secure ? 'Secure' : '',
  ]
    .filter(Boolean)
    .join('; ');
}

function readBearerToken(request: HttpRequestLike) {
  const authorizationHeader = normalizeHeaderValue(request.headers?.authorization);
  const match = authorizationHeader.match(/^Bearer\s+(.+)$/i);
  return match?.[1]?.trim() ?? null;
}

function readCookieToken(request: HttpRequestLike, cookieName: string) {
  const cookieHeader = normalizeHeaderValue(request.headers?.cookie);
  if (!cookieHeader) {
    return null;
  }

  return parseCookieHeader(cookieHeader)[cookieName] ?? null;
}

function readQueryToken(request: HttpRequestLike) {
  const rawValue = request.query?.access_token;
  if (typeof rawValue !== 'string') {
    return null;
  }

  const token = rawValue.trim();
  return token.length ? token : null;
}

export function extractJwtToken(request: HttpRequestLike) {
  return (
    readBearerToken(request) ??
    readCookieToken(request, PUBLIC_SESSION_COOKIE) ??
    readCookieToken(request, SUBMISSIONS_MEDIA_COOKIE) ??
    readQueryToken(request)
  );
}

export function setSubmissionsMediaCookie(
  response: HttpResponseLike,
  token: string,
  secure = false,
) {
  const cookieValue = createCookieValue({
    name: SUBMISSIONS_MEDIA_COOKIE,
    token,
    path: SUBMISSIONS_MEDIA_COOKIE_PATH,
    maxAge: SUBMISSIONS_MEDIA_COOKIE_MAX_AGE_SECONDS,
    secure,
  });
  const currentHeader = response.getHeader('Set-Cookie');

  if (!currentHeader) {
    response.setHeader('Set-Cookie', cookieValue);
    return;
  }

  const nextHeader = Array.isArray(currentHeader)
    ? [...currentHeader, cookieValue]
    : [String(currentHeader), cookieValue];
  response.setHeader('Set-Cookie', nextHeader);
}

export function clearSubmissionsMediaCookie(
  response: HttpResponseLike,
  secure = false,
) {
  const cleared = [
    `${SUBMISSIONS_MEDIA_COOKIE}=`,
    'Max-Age=0',
    `Path=${SUBMISSIONS_MEDIA_COOKIE_PATH}`,
    'HttpOnly',
    'SameSite=Lax',
    secure ? 'Secure' : '',
  ]
    .filter(Boolean)
    .join('; ');

  response.setHeader('Set-Cookie', cleared);
}

export function setPublicSessionCookie(
  response: HttpResponseLike,
  token: string,
  secure = false,
) {
  const cookieValue = createCookieValue({
    name: PUBLIC_SESSION_COOKIE,
    token,
    path: PUBLIC_SESSION_COOKIE_PATH,
    maxAge: PUBLIC_SESSION_COOKIE_MAX_AGE_SECONDS,
    secure,
  });
  const currentHeader = response.getHeader('Set-Cookie');

  if (!currentHeader) {
    response.setHeader('Set-Cookie', cookieValue);
    return;
  }

  const nextHeader = Array.isArray(currentHeader)
    ? [...currentHeader, cookieValue]
    : [String(currentHeader), cookieValue];
  response.setHeader('Set-Cookie', nextHeader);
}

export function clearPublicSessionCookie(
  response: HttpResponseLike,
  secure = false,
) {
  const cleared = [
    `${PUBLIC_SESSION_COOKIE}=`,
    'Max-Age=0',
    `Path=${PUBLIC_SESSION_COOKIE_PATH}`,
    'HttpOnly',
    'SameSite=Lax',
    secure ? 'Secure' : '',
  ]
    .filter(Boolean)
    .join('; ');

  response.setHeader('Set-Cookie', cleared);
}
