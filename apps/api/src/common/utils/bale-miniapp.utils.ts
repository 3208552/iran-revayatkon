import { createHmac, timingSafeEqual } from 'node:crypto';

export type BaleMiniAppUser = {
  id: number;
  first_name: string;
  username?: string;
  photo_url?: string;
  allows_write_to_pm?: boolean;
};

export type BaleMiniAppInitData = {
  query_id?: string;
  auth_date?: number;
  hash?: string;
  user?: BaleMiniAppUser;
};

function parseUser(rawValue: string | null) {
  if (!rawValue) {
    return undefined;
  }

  try {
    return JSON.parse(rawValue) as BaleMiniAppUser;
  } catch {
    return undefined;
  }
}

export function parseBaleInitData(initData: string): BaleMiniAppInitData {
  const params = new URLSearchParams(initData);
  const authDate = params.get('auth_date');

  return {
    query_id: params.get('query_id') ?? undefined,
    auth_date: authDate ? Number(authDate) : undefined,
    hash: params.get('hash') ?? undefined,
    user: parseUser(params.get('user')),
  };
}

function buildDataCheckString(params: URLSearchParams) {
  return [...params.entries()]
    .filter(([key]) => key !== 'hash')
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([key, value]) => `${key}=${value}`)
    .join('\n');
}

function buildSecretKey(botToken: string) {
  return createHmac('sha256', 'WebAppData').update(botToken).digest();
}

export function verifyBaleInitData(
  initData: string,
  botToken: string,
  maxAgeSeconds = 60 * 60 * 24,
) {
  if (!initData.trim() || !botToken.trim()) {
    return {
      isValid: false,
      reason: 'missing_init_data',
      parsed: undefined as BaleMiniAppInitData | undefined,
    };
  }

  const params = new URLSearchParams(initData);
  const hash = params.get('hash');

  if (!hash) {
    return {
      isValid: false,
      reason: 'missing_hash',
      parsed: undefined as BaleMiniAppInitData | undefined,
    };
  }

  const dataCheckString = buildDataCheckString(params);
  const secretKey = buildSecretKey(botToken);
  const computedHash = createHmac('sha256', secretKey)
    .update(dataCheckString)
    .digest('hex');

  const parsed = parseBaleInitData(initData);
  const receivedHash = Buffer.from(hash, 'utf8');
  const expectedHash = Buffer.from(computedHash, 'utf8');

  if (
    receivedHash.length !== expectedHash.length ||
    !timingSafeEqual(receivedHash, expectedHash)
  ) {
    return {
      isValid: false,
      reason: 'invalid_hash',
      parsed,
    };
  }

  const authDate = parsed.auth_date ?? 0;
  const ageSeconds = Math.abs(Math.floor(Date.now() / 1000) - authDate);
  if (authDate && ageSeconds > maxAgeSeconds) {
    return {
      isValid: false,
      reason: 'expired',
      parsed,
    };
  }

  return {
    isValid: true,
    reason: null,
    parsed,
  };
}
