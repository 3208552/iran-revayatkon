type EnvMap = Record<string, unknown>;

export function envValidation(config: EnvMap) {
  const normalizedConfig = { ...config };

  if (!normalizedConfig.PORT) {
    normalizedConfig.PORT = 3000;
  }

  if (!normalizedConfig.JWT_SECRET) {
    normalizedConfig.JWT_SECRET = 'change-me-in-production';
  }

  if (!normalizedConfig.JWT_EXPIRES_IN) {
    normalizedConfig.JWT_EXPIRES_IN = '7d';
  }

  if (!normalizedConfig.STORAGE_DRIVER) {
    normalizedConfig.STORAGE_DRIVER = 'local';
  }

  if (!normalizedConfig.STORAGE_PATH) {
    normalizedConfig.STORAGE_PATH = './uploads';
  }

  if (!normalizedConfig.BALE_API_BASE) {
    normalizedConfig.BALE_API_BASE = 'https://tapi.bale.ai';
  }

  if (!normalizedConfig.BOT_POLLING_ENABLED) {
    normalizedConfig.BOT_POLLING_ENABLED = normalizedConfig.BOT_WEBHOOK_URL
      ? 'false'
      : 'true';
  }

  if (!normalizedConfig.BOT_WEBHOOK_SECRET) {
    normalizedConfig.BOT_WEBHOOK_SECRET = 'change-me-webhook-secret';
  }

  return normalizedConfig;
}
