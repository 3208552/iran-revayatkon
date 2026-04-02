import { readFile } from 'node:fs/promises';
import { basename } from 'node:path';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios, { type AxiosRequestConfig } from 'axios';
import { lookup as lookupMimeType } from 'mime-types';

const BALE_REQUEST_TIMEOUT_MS = 15_000;

type InlineKeyboardButton = {
  text: string;
  callback_data?: string;
  url?: string;
  web_app?: {
    url: string;
  };
};

type InlineKeyboard = {
  inline_keyboard: Array<InlineKeyboardButton[]>;
};

type ReplyKeyboardButton = {
  text: string;
  request_contact?: boolean;
  web_app?: {
    url: string;
  };
};

type ReplyKeyboard = {
  keyboard: Array<ReplyKeyboardButton[]>;
  resize_keyboard?: boolean;
  one_time_keyboard?: boolean;
  selective?: boolean;
};

type RemoveKeyboardReplyMarkup = {
  remove_keyboard: true;
};

type ReplyMarkup = InlineKeyboard | ReplyKeyboard | RemoveKeyboardReplyMarkup;

type BaleApiEnvelope<T> = {
  ok: boolean;
  result: T;
};

export class BaleApiError extends Error {
  constructor(
    readonly method: string,
    message: string,
    readonly status?: number,
    readonly responseBody?: string,
  ) {
    super(message);
    this.name = 'BaleApiError';
  }
}

@Injectable()
export class BaleApiService {
  private readonly logger = new Logger(BaleApiService.name);

  constructor(private readonly configService: ConfigService) {}

  private get token() {
    return this.configService.get<string>('BOT_TOKEN');
  }

  private get apiBase() {
    return this.configService.get<string>(
      'BALE_API_BASE',
      'https://tapi.bale.ai',
    );
  }

  private get isEnabled() {
    return Boolean(this.token);
  }

  private buildProxyConfig(): AxiosRequestConfig['proxy'] | undefined {
    const proxyUrl = this.configService.get<string>('BALE_HTTP_PROXY');

    if (!proxyUrl) {
      return undefined;
    }

    try {
      const parsed = new URL(proxyUrl);
      return {
        protocol: parsed.protocol.replace(':', ''),
        host: parsed.hostname,
        port: Number(parsed.port || (parsed.protocol === 'https:' ? 443 : 80)),
        auth: parsed.username
          ? {
              username: decodeURIComponent(parsed.username),
              password: decodeURIComponent(parsed.password),
            }
          : undefined,
      };
    } catch (error) {
      this.logger.warn(`invalid BALE proxy URL: ${String(error)}`);
      return undefined;
    }
  }

  private buildRequestConfig(
    config: AxiosRequestConfig = {},
  ): AxiosRequestConfig {
    const proxy = this.buildProxyConfig();
    return {
      timeout: BALE_REQUEST_TIMEOUT_MS,
      proxy: proxy ?? false,
      ...config,
    };
  }

  private toBaleApiError(method: string, error: unknown) {
    if (error instanceof BaleApiError) {
      return error;
    }

    if (axios.isAxiosError(error)) {
      const status = error.response?.status;
      const responseBody =
        typeof error.response?.data === 'string'
          ? error.response.data
          : error.response?.data
            ? JSON.stringify(error.response.data)
            : undefined;

      return new BaleApiError(
        method,
        `${method} failed${status ? ` with status ${status}` : ''}${responseBody ? `: ${responseBody}` : ''}`,
        status,
        responseBody,
      );
    }

    return new BaleApiError(method, `${method} failed: ${String(error)}`);
  }

  private async apiGet<T>(method: string, params?: Record<string, unknown>) {
    if (!this.isEnabled) {
      return null;
    }

    try {
      const response = await axios.get<T>(
        `${this.apiBase}/bot${this.token}/${method}`,
        this.buildRequestConfig({
          params,
        }),
      );
      return response.data;
    } catch (error) {
      throw this.toBaleApiError(method, error);
    }
  }

  private async apiPost<T>(method: string, payload?: Record<string, unknown>) {
    if (!this.isEnabled) {
      return null;
    }

    try {
      const response = await axios.post<T>(
        `${this.apiBase}/bot${this.token}/${method}`,
        payload ?? {},
        this.buildRequestConfig({
          headers: {
            'Content-Type': 'application/json',
          },
        }),
      );
      return response.data;
    } catch (error) {
      throw this.toBaleApiError(method, error);
    }
  }

  private async apiPostForm<T>(method: string, payload: FormData) {
    if (!this.isEnabled) {
      return null;
    }

    try {
      const response = await axios.post<T>(
        `${this.apiBase}/bot${this.token}/${method}`,
        payload,
        this.buildRequestConfig(),
      );
      return response.data;
    } catch (error) {
      throw this.toBaleApiError(method, error);
    }
  }

  private resolvePublicUrl(url: string) {
    if (/^https?:\/\//.test(url)) {
      return url;
    }

    const publicBaseUrl =
      this.configService.get<string>('PUBLIC_BASE_URL') ||
      `http://127.0.0.1:${this.configService.get<string>('PORT', '3000')}`;

    return `${publicBaseUrl.replace(/\/+$/, '')}/${url.replace(/^\/+/, '')}`;
  }

  buildPublicUrl(url: string) {
    return this.resolvePublicUrl(url);
  }

  async getUpdates(offset = 0, limit = 20) {
    const proxyConfig = this.buildProxyConfig();

    if (!proxyConfig) {
      const url = new URL(`${this.apiBase}/bot${this.token}/getUpdates`);
      url.searchParams.set('offset', String(offset));
      url.searchParams.set('limit', String(limit));

      const response = await fetch(url, {
        signal: AbortSignal.timeout(BALE_REQUEST_TIMEOUT_MS),
      });
      if (!response.ok) {
        const responseBody = await response.text();
        throw new BaleApiError(
          'getUpdates',
          `getUpdates failed with status ${response.status}: ${responseBody}`,
          response.status,
          responseBody,
        );
      }

      const envelope =
        (await response.json()) as BaleApiEnvelope<Record<string, unknown>[]>;
      return envelope?.result ?? [];
    }

    const response = await this.apiGet<
      BaleApiEnvelope<Record<string, unknown>[]>
    >('getUpdates', {
      offset,
      limit,
    });

    return response?.result ?? [];
  }

  async sendMessage(
    chatId: string | number,
    text: string,
    replyMarkup?: ReplyMarkup,
  ) {
    if (!this.isEnabled) {
      return null;
    }

    try {
      return await this.apiPost('sendMessage', {
        chat_id: chatId,
        text,
        reply_markup: replyMarkup,
        parse_mode: 'HTML',
      });
    } catch (error) {
      this.logger.warn(`sendMessage failed: ${String(error)}`);
      return null;
    }
  }

  async sendPhoto(
    chatId: string | number,
    input: {
      caption?: string;
      url?: string;
      filePath?: string;
      buffer?: Buffer;
      fileName?: string;
      mimeType?: string;
      replyMarkup?: ReplyMarkup;
    },
  ) {
    if (!this.isEnabled) {
      return null;
    }

    try {
      let buffer = input.buffer;
      let fileName = input.fileName ?? 'photo.jpg';
      let mimeType = input.mimeType ?? 'image/jpeg';

      if (!buffer && input.filePath) {
        buffer = await readFile(input.filePath);
        fileName = basename(input.filePath) || fileName;
        mimeType = String(lookupMimeType(fileName) || mimeType);
      }

      if (!buffer && input.url) {
        const resolvedUrl = this.resolvePublicUrl(input.url);
        const response = await axios.get<ArrayBuffer>(
          resolvedUrl,
          this.buildRequestConfig({
            responseType: 'arraybuffer',
          }),
        );
        buffer = Buffer.from(response.data);
        fileName = basename(new URL(resolvedUrl).pathname) || fileName;
        mimeType = String(lookupMimeType(fileName) || mimeType);
      }

      if (!buffer) {
        throw new Error('photo payload is empty');
      }

      const photoBuffer = new ArrayBuffer(buffer.byteLength);
      new Uint8Array(photoBuffer).set(buffer);
      const formData = new FormData();
      formData.append('chat_id', String(chatId));
      formData.append(
        'photo',
        new Blob([photoBuffer], { type: mimeType }),
        fileName,
      );
      if (input.caption) {
        formData.append('caption', input.caption);
        formData.append('parse_mode', 'HTML');
      }
      if (input.replyMarkup) {
        formData.append('reply_markup', JSON.stringify(input.replyMarkup));
      }

      return await this.apiPostForm('sendPhoto', formData);
    } catch (error) {
      this.logger.warn(`sendPhoto failed: ${String(error)}`);
      return null;
    }
  }

  async answerCallbackQuery(callbackQueryId: string, text?: string) {
    if (!this.isEnabled) {
      return null;
    }

    try {
      return await this.apiPost('answerCallbackQuery', {
        callback_query_id: callbackQueryId,
        text,
      });
    } catch (error) {
      if (axios.isAxiosError(error) && error.response?.status === 400) {
        this.logger.debug(
          `answerCallbackQuery ignored for expired callback ${callbackQueryId}`,
        );
        return null;
      }

      this.logger.warn(`answerCallbackQuery failed: ${String(error)}`);
      return null;
    }
  }

  async deleteMessage(chatId: string | number, messageId: number) {
    if (!this.isEnabled) {
      return null;
    }

    try {
      return await this.apiPost('deleteMessage', {
        chat_id: chatId,
        message_id: messageId,
      });
    } catch (error) {
      this.logger.warn(`deleteMessage failed: ${String(error)}`);
      return null;
    }
  }

  async getFile(fileId: string) {
    const response = await this.apiGet<{
      ok: boolean;
      result: { file_path: string };
    }>('getFile', { file_id: fileId });

    return response?.result;
  }

  async setWebhook(url: string) {
    return this.apiPost('setWebhook', { url });
  }

  async deleteWebhook() {
    return this.apiPost('deleteWebhook');
  }

  async getWebhookInfo() {
    return this.apiGet<{ ok: boolean; result: Record<string, unknown> }>(
      'getWebhookInfo',
    );
  }

  async downloadFile(fileId: string) {
    const file = await this.getFile(fileId);
    if (!file?.file_path) {
      throw new Error('Bale file path not found.');
    }

    const fileUrl = `${this.apiBase}/file/bot${this.token}/${file.file_path}`;
    const response = await axios.get<ArrayBuffer>(
      fileUrl,
      this.buildRequestConfig({
        responseType: 'arraybuffer',
      }),
    );

    const fileName = basename(file.file_path);
    const mimeType = lookupMimeType(fileName) || 'application/octet-stream';

    return {
      buffer: Buffer.from(response.data),
      fileName,
      mimeType: String(mimeType),
      filePath: file.file_path,
    };
  }
}
