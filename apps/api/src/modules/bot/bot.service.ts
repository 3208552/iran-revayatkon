import { join } from 'node:path';
import { Injectable, Logger } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  BotSessionState,
  SubmissionContentType,
  SubmissionStatus,
} from '../../common/enums/app.enums';
import { BotSession } from '../../database/entities';
import { ConfigsService } from '../configs/configs.service';
import { SubmissionsService } from '../submissions/submissions.service';
import { UsersService } from '../users/users.service';
import { BaleApiError, BaleApiService } from './bale-api.service';

type BaleMessage = {
  message_id: number;
  chat: { id: number | string };
  from?: {
    id: number | string;
    username?: string;
    first_name?: string;
    last_name?: string;
  };
  text?: string;
  caption?: string;
  transcription?: string;
  voice?: {
    file_id: string;
    duration?: number;
    mime_type?: string;
    text?: string;
    caption?: string;
    transcription?: string;
  };
  audio?: {
    file_id: string;
    duration?: number;
    mime_type?: string;
    file_name?: string;
    text?: string;
    caption?: string;
    transcription?: string;
  };
  video?: {
    file_id: string;
    duration?: number;
    mime_type?: string;
    file_name?: string;
    text?: string;
    caption?: string;
    transcription?: string;
  };
  photo?: Array<{
    file_id: string;
    width?: number;
    height?: number;
    file_size?: number;
  }>;
  contact?: {
    phone_number?: string;
    first_name?: string;
    last_name?: string;
  };
  document?: {
    file_id: string;
    mime_type?: string;
    file_name?: string;
    text?: string;
    caption?: string;
    transcription?: string;
  };
};

type BaleUpdate = {
  update_id?: number;
  message?: BaleMessage;
  callback_query?: {
    id: string;
    from: {
      id: number | string;
      username?: string;
      first_name?: string;
      last_name?: string;
    };
    message?: BaleMessage;
    data?: string;
  };
};

type SessionDraft = {
  submissionId?: string;
  contentType?: SubmissionContentType;
  questionIndex?: number;
};

type TutorialItem = {
  key: string;
  title: string;
  description: string;
  guideText: string;
  imageUrl?: string;
};

const CALLBACKS = {
  MENU_SUBMIT: 'MENU_SUBMIT',
  MENU_MINE: 'MENU_MINE',
  MENU_HELP: 'MENU_HELP',
  MENU_ABOUT: 'MENU_ABOUT',
  MENU_VOICE: 'MENU_VOICE',
  MENU_VIDEO: 'MENU_VIDEO',
  MENU_IMAGE: 'MENU_IMAGE',
  TYPE_TEXT: 'TYPE_TEXT',
  TYPE_VOICE: 'TYPE_VOICE',
  TYPE_VIDEO: 'TYPE_VIDEO',
  TYPE_IMAGE: 'TYPE_IMAGE',
  FINISH_MEDIA: 'FINISH_MEDIA',
  CONFIRM_SEND: 'CONFIRM_SEND',
  CANCEL_SEND: 'CANCEL_SEND',
  EDIT_RESTART: 'EDIT_RESTART',
} as const;

@Injectable()
export class BotService {
  private readonly logger = new Logger(BotService.name);
  private isPolling = false;
  private isRecoveringPolling = false;

  constructor(
    @InjectRepository(BotSession)
    private readonly botSessionsRepository: Repository<BotSession>,
    private readonly usersService: UsersService,
    private readonly configsService: ConfigsService,
    private readonly submissionsService: SubmissionsService,
    private readonly baleApiService: BaleApiService,
  ) {}

  async initializeBotRuntime() {
    await this.syncWebhookConfig().catch((error) => {
      this.logger.warn(`webhook sync failed: ${String(error)}`);
    });
  }

  async syncWebhookConfig() {
    const webhookUrl = process.env.BOT_WEBHOOK_URL;
    const webhookEnabled =
      process.env.BOT_WEBHOOK_ENABLED === 'true' || Boolean(webhookUrl);

    if (!process.env.BOT_TOKEN) {
      return { mode: 'disabled', info: null };
    }

    if (webhookEnabled && webhookUrl) {
      await this.baleApiService.setWebhook(webhookUrl);
      const info = await this.baleApiService.getWebhookInfo();
      return { mode: 'webhook', info: info?.result ?? null };
    }

    await this.baleApiService.deleteWebhook();
    const info = await this.baleApiService.getWebhookInfo();
    return { mode: 'polling', info: info?.result ?? null };
  }

  async handleIncomingWebhook(update: Record<string, unknown>) {
    return this.handleUpdate(update as BaleUpdate);
  }

  @Interval(1000)
  async pollUpdates() {
    if (this.isPolling) {
      return;
    }

    const webhookEnabled =
      process.env.BOT_WEBHOOK_ENABLED === 'true' ||
      Boolean(process.env.BOT_WEBHOOK_URL);
    const pollingEnabled =
      this.configsService &&
      this.baleApiService &&
      process.env.BOT_POLLING_ENABLED !== 'false' &&
      !webhookEnabled;

    if (!pollingEnabled) {
      return;
    }

    let lastOffset = 0;
    this.isPolling = true;
    try {
      const rawLastOffset =
        await this.configsService.getByKey<number | string>(
          'bot_last_update_id',
        );
      lastOffset = this.normalizeUpdateOffset(rawLastOffset);
      if (rawLastOffset !== lastOffset) {
        await this.configsService.setSystemValue('bot_last_update_id', lastOffset);
      }

      const updates = await this.baleApiService.getUpdates(lastOffset + 1, 25);

      let latestOffset = lastOffset;
      for (const update of updates as BaleUpdate[]) {
        latestOffset = update.update_id ?? latestOffset;
        try {
          await this.handleUpdate(update);
        } catch (error) {
          this.logger.warn(
            `failed to process update ${String(update.update_id ?? 'unknown')}: ${String(error)}`,
          );
        }
      }

      if (latestOffset !== lastOffset) {
        await this.configsService.setSystemValue(
          'bot_last_update_id',
          latestOffset,
        );
      }
    } catch (error) {
      if (
        error instanceof BaleApiError &&
        (error.status === 400 || error.status === 409)
      ) {
        const detailSuffix = error.responseBody
          ? `: ${error.responseBody.slice(0, 300)}`
          : '';
        this.logger.warn(
          `polling failed at offset ${lastOffset + 1} with status ${error.status}${detailSuffix}`,
        );
        await this.recoverPollingState(lastOffset, error);
        return;
      }

      this.logger.warn(`polling failed: ${String(error)}`);
    } finally {
      this.isPolling = false;
    }
  }

  private normalizeUpdateOffset(value: unknown) {
    const normalized =
      typeof value === 'number'
        ? Math.trunc(value)
        : typeof value === 'string'
          ? Number.parseInt(value, 10)
          : Number.NaN;

    return Number.isFinite(normalized) && normalized >= 0 ? normalized : 0;
  }

  private async recoverPollingState(lastOffset: number, error: BaleApiError) {
    if (this.isRecoveringPolling) {
      return;
    }

    this.isRecoveringPolling = true;
    try {
      await this.syncWebhookConfig().catch((syncError) => {
        this.logger.warn(
          `polling recovery webhook sync failed: ${String(syncError)}`,
        );
      });

      const pendingUpdates = await this.baleApiService.getUpdates(0, 1);
      const earliestPendingOffset = pendingUpdates[0]?.update_id;
      if (typeof earliestPendingOffset === 'number') {
        const recoveredOffset = Math.max(earliestPendingOffset - 1, 0);
        if (recoveredOffset !== lastOffset) {
          await this.configsService.setSystemValue(
            'bot_last_update_id',
            recoveredOffset,
          );
          this.logger.warn(
            `polling state recovered from ${lastOffset} to ${recoveredOffset} after ${error.method} returned ${error.status}`,
          );
        }
        return;
      }

      this.logger.warn(
        `polling recovery completed after ${error.method} returned ${error.status}, but no pending updates were queued`,
      );
    } catch (recoveryError) {
      this.logger.warn(`polling recovery failed: ${String(recoveryError)}`);
    } finally {
      this.isRecoveringPolling = false;
    }
  }

  private async ensureSession(userId: string) {
    let session = await this.botSessionsRepository.findOne({
      where: { userId },
    });
    if (!session) {
      session = this.botSessionsRepository.create({
        userId,
        state: BotSessionState.IDLE,
        draft: {},
      });
      session = await this.botSessionsRepository.save(session);
    }
    return session;
  }

  private async saveSession(
    userId: string,
    state: BotSessionState,
    draft: SessionDraft,
  ) {
    const session = await this.ensureSession(userId);
    session.state = state;
    session.draft = draft;
    session.lastMessageAt = new Date().toISOString();
    return this.botSessionsRepository.save(session);
  }

  private async resetSession(userId: string) {
    return this.saveSession(userId, BotSessionState.IDLE, {});
  }

  private async getButtonLabels() {
    return (
      (await this.configsService.getByKey<Record<string, string>>(
        'button_labels',
      )) ?? {
        submit: 'ثبت روایت',
        voice: 'ارسال صوت',
        video: 'ارسال ویدیو',
        text: 'ارسال متن',
        image: 'ارسال تصویر',
        mine: 'روایت‌های من',
        help: 'آموزش ثبت روایت',
        about: 'درباره ما',
      }
    );
  }

  private async getAllowedContentTypes() {
    return (
      (await this.configsService.getByKey<SubmissionContentType[]>(
        'allowed_file_types',
      )) ?? [
        SubmissionContentType.TEXT,
        SubmissionContentType.VOICE,
        SubmissionContentType.VIDEO,
        SubmissionContentType.IMAGE,
      ]
    );
  }

  private async isMiniAppOnlyMode() {
    // Legacy bot flow remains in source for reference, but runtime is locked
    // to the Bale mini-app launcher until the project explicitly re-enables it.
    return true;
  }

  private async getBotLauncherConfig() {
    return (
      (await this.configsService.getByKey<{
        launchMode?: 'browser' | 'miniapp' | 'auto';
        imageUrl?: string;
        caption?: string;
        messageText?: string;
        buttonText?: string;
        miniAppUrl?: string;
      }>('bot_launcher')) ?? {}
    );
  }

  private async sendMiniAppLauncher(chatId: string | number) {
    const launcher = await this.getBotLauncherConfig();
    const miniAppUrl = this.baleApiService.buildPublicUrl(
      launcher.miniAppUrl ?? '/',
    );
    const buttonText = launcher.buttonText ?? 'جهت ثبت روایت کلیک کنید';
    const messageText = launcher.messageText?.trim() || buttonText;
    const captionText = launcher.caption?.trim() || '';
    const isHttpsMiniApp = /^https:\/\//i.test(miniAppUrl);
    const launchMode = launcher.launchMode ?? 'browser';
    const launcherButton =
      launchMode === 'miniapp'
        ? isHttpsMiniApp
          ? { text: buttonText, web_app: { url: miniAppUrl } }
          : { text: buttonText, url: miniAppUrl }
        : launchMode === 'auto'
          ? isHttpsMiniApp
            ? { text: buttonText, web_app: { url: miniAppUrl } }
            : { text: buttonText, url: miniAppUrl }
          : { text: buttonText, url: miniAppUrl };
    const replyMarkup = {
      inline_keyboard: [[launcherButton]],
    };

    await this.clearLegacyMiniAppKeyboard(chatId);

    if (launcher.imageUrl) {
      await this.baleApiService.sendPhoto(chatId, {
        ...this.resolveLauncherPhoto(launcher.imageUrl),
        ...(captionText ? { caption: captionText } : {}),
      });
    }

    return this.baleApiService.sendMessage(chatId, messageText, replyMarkup);
  }

  private async clearLegacyMiniAppKeyboard(chatId: string | number) {
    const cleanupMessage = await this.baleApiService.sendMessage(chatId, '\u2060', {
      remove_keyboard: true,
    });

    const messageId = Number(
      (cleanupMessage as { result?: { message_id?: number } } | null)?.result
        ?.message_id ?? Number.NaN,
    );

    if (Number.isFinite(messageId)) {
      await this.baleApiService.deleteMessage(chatId, messageId).catch(() => null);
    }
  }

  private resolveLauncherPhoto(imageUrl: string) {
    const normalizedUrl = imageUrl.split('?')[0];
    if (normalizedUrl === '/miniapp-banner.jpg') {
      const localPath =
        process.env.BOT_LAUNCHER_IMAGE_PATH ||
        join('/var/www/revayatbot/dashboard', 'miniapp-banner.jpg');

      return {
        filePath: localPath,
      };
    }

    return {
      url: imageUrl,
    };
  }

  private async getStoryQuestions() {
    return (
      (await this.configsService.getByKey<
        Array<{ key: string; label: string }>
      >('story_questions')) ?? []
    );
  }

  private getQuestionExample(questionKey?: string) {
    if (questionKey === 'eventDateText') {
      return 'نمونه تاریخ: 22 اسفند ماه 1404';
    }

    if (questionKey === 'city') {
      return 'نمونه موقعیت: استان / شهر / منطقه یا محله';
    }

    return null;
  }

  private async ensureAllowedContentType(
    chatId: string | number,
    contentType: SubmissionContentType,
  ) {
    const allowedContentTypes = await this.getAllowedContentTypes();
    if (allowedContentTypes.includes(contentType)) {
      return true;
    }

    await this.baleApiService.sendMessage(
      chatId,
      'این نوع محتوا در حال حاضر غیرفعال است.',
    );
    return false;
  }

  private async sendMainMenu(chatId: string | number) {
    if (await this.isMiniAppOnlyMode()) {
      return this.sendMiniAppLauncher(chatId);
    }

    const labels = await this.getButtonLabels();
    const allowedContentTypes = await this.getAllowedContentTypes();
    const welcomeText =
      (await this.configsService.getByKey<string>('welcome_text')) ??
      'به سامانه مردمی ثبت روایت خوش آمدید. از منوی زیر بخش موردنظر خود را انتخاب کنید.';

    const firstRow: Array<{ text: string; callback_data: string }> = [];
    if (allowedContentTypes.includes(SubmissionContentType.TEXT)) {
      firstRow.push({ text: labels.text, callback_data: CALLBACKS.TYPE_TEXT });
    }
    if (allowedContentTypes.includes(SubmissionContentType.VOICE)) {
      firstRow.push({
        text: labels.voice,
        callback_data: CALLBACKS.MENU_VOICE,
      });
    }
    if (allowedContentTypes.includes(SubmissionContentType.VIDEO)) {
      firstRow.push({
        text: labels.video,
        callback_data: CALLBACKS.MENU_VIDEO,
      });
    }

    const secondRow: Array<{ text: string; callback_data: string }> = [];
    if (allowedContentTypes.includes(SubmissionContentType.IMAGE)) {
      secondRow.push({
        text: labels.image,
        callback_data: CALLBACKS.MENU_IMAGE,
      });
    }
    secondRow.push({ text: labels.mine, callback_data: CALLBACKS.MENU_MINE });

    return this.baleApiService.sendMessage(chatId, welcomeText, {
      inline_keyboard: [
        [{ text: labels.submit, callback_data: CALLBACKS.MENU_SUBMIT }],
        firstRow,
        secondRow,
        [
          { text: labels.help, callback_data: CALLBACKS.MENU_HELP },
          { text: labels.about, callback_data: CALLBACKS.MENU_ABOUT },
        ],
      ].filter((row) => row.length > 0),
    });
  }

  private async promptContentType(chatId: string | number) {
    const labels = await this.getButtonLabels();
    const allowedContentTypes = await this.getAllowedContentTypes();
    const typeButtons: Array<Array<{ text: string; callback_data: string }>> =
      [];

    if (allowedContentTypes.includes(SubmissionContentType.TEXT)) {
      typeButtons.push([
        { text: labels.text, callback_data: CALLBACKS.TYPE_TEXT },
      ]);
    }
    if (allowedContentTypes.includes(SubmissionContentType.VOICE)) {
      typeButtons.push([
        { text: labels.voice, callback_data: CALLBACKS.TYPE_VOICE },
      ]);
    }
    if (allowedContentTypes.includes(SubmissionContentType.VIDEO)) {
      typeButtons.push([
        { text: labels.video, callback_data: CALLBACKS.TYPE_VIDEO },
      ]);
    }
    if (allowedContentTypes.includes(SubmissionContentType.IMAGE)) {
      typeButtons.push([
        { text: labels.image, callback_data: CALLBACKS.TYPE_IMAGE },
      ]);
    }

    return this.baleApiService.sendMessage(
      chatId,
      'نوع روایت را انتخاب کنید:',
      {
        inline_keyboard: typeButtons,
      },
    );
  }

  private async startSubmissionFlow(
    userId: string,
    chatId: string | number,
    contentType: SubmissionContentType,
  ) {
    if (!(await this.ensureAllowedContentType(chatId, contentType))) {
      return;
    }

    const existingSession = await this.ensureSession(userId);
    const existingDraft = (existingSession.draft ?? {}) as SessionDraft;
    if (
      existingDraft.submissionId &&
      existingSession.state !== BotSessionState.IDLE
    ) {
      await this.submissionsService.cancelDraft(existingDraft.submissionId);
    }

    const cooldownSeconds =
      (await this.configsService.getByKey<number>(
        'submission_cooldown_seconds',
      )) ?? 30;
    const eligibility = await this.submissionsService.ensureSubmissionAllowed(
      userId,
      cooldownSeconds,
    );

    if (!eligibility.allowed) {
      await this.resetSession(userId);
      await this.baleApiService.sendMessage(
        chatId,
        eligibility.reason as string,
      );
      return this.sendMainMenu(chatId);
    }

    const submission = await this.submissionsService.createDraft(
      userId,
      contentType,
    );
    await this.saveSession(userId, BotSessionState.WAITING_FOR_QUESTION, {
      submissionId: submission.id,
      contentType,
      questionIndex: 0,
    });

    return this.askNextQuestion(chatId, userId);
  }

  private async askNextQuestion(chatId: string | number, userId: string) {
    const session = await this.ensureSession(userId);
    const draft = (session.draft ?? {}) as SessionDraft;
    const questions = await this.getStoryQuestions();
    const question = questions[draft.questionIndex ?? 0];

    if (!question) {
      return this.promptForContent(chatId, userId, draft);
    }

    const exampleText = this.getQuestionExample(question.key);

    return this.baleApiService.sendMessage(
      chatId,
      [
        `پرسش ${Number(draft.questionIndex ?? 0) + 1} از ${questions.length}`,
        question.label,
        exampleText,
      ]
        .filter(Boolean)
        .join('\n\n'),
    );
  }

  private async promptForContent(
    chatId: string | number,
    userId: string,
    draft: SessionDraft,
  ) {
    await this.saveSession(userId, BotSessionState.WAITING_FOR_CONTENT, draft);

    const message =
      draft.contentType === SubmissionContentType.TEXT
        ? 'مرحله 3: لطفاً متن روایت خود را ارسال کنید.'
        : draft.contentType === SubmissionContentType.VOICE
          ? 'مرحله 3: لطفاً فایل صوتی روایت را ارسال کنید.'
          : draft.contentType === SubmissionContentType.VIDEO
            ? 'مرحله 3: لطفاً فایل ویدیوی روایت را ارسال کنید.'
            : 'مرحله 3: لطفاً تصویر روایت را ارسال کنید.';

    const replyMarkup =
      draft.contentType === SubmissionContentType.IMAGE
        ? {
            inline_keyboard: [
              [
                {
                  text: 'پایان ارسال عکس‌ها',
                  callback_data: CALLBACKS.FINISH_MEDIA,
                },
              ],
              [{ text: 'لغو', callback_data: CALLBACKS.CANCEL_SEND }],
            ],
          }
        : undefined;

    return this.baleApiService.sendMessage(chatId, message, replyMarkup);
  }

  private formatContentType(contentType?: SubmissionContentType) {
    switch (contentType) {
      case SubmissionContentType.TEXT:
        return 'متن';
      case SubmissionContentType.VOICE:
        return 'صوت';
      case SubmissionContentType.VIDEO:
        return 'ویدیو';
      case SubmissionContentType.IMAGE:
        return 'تصویر';
      default:
        return 'نامشخص';
    }
  }

  private formatStatus(status: SubmissionStatus) {
    switch (status) {
      case SubmissionStatus.PENDING_REVIEW:
      case SubmissionStatus.IN_REVIEW:
        return 'در حال بررسی';
      case SubmissionStatus.NEEDS_INFO:
        return 'نیاز به تکمیل';
      case SubmissionStatus.APPROVED:
        return 'تایید شده';
      case SubmissionStatus.REJECTED:
        return 'رد شده';
      default:
        return 'وضعیت نامشخص';
    }
  }

  private async sendPreview(
    chatId: string | number,
    userId: string,
    draft: SessionDraft,
  ) {
    const submission = await this.submissionsService.getByIdDetailed(
      draft.submissionId as string,
    );
    await this.saveSession(
      userId,
      BotSessionState.WAITING_FOR_CONFIRMATION,
      draft,
    );

    const preview = [
      'پیش‌نمایش روایت شما',
      `نوع روایت: ${this.formatContentType(draft.contentType)}`,
      `زمان رویداد: ${submission.eventDateText ?? 'نامشخص'}`,
      `موقعیت جغرافیایی: ${submission.city ?? 'نامشخص'}`,
      submission.contentText
        ? `متن روایت: ${submission.contentText.slice(0, 240)}`
        : 'فایل رسانه پیوست شده است.',
    ].join('\n');

    return this.baleApiService.sendMessage(chatId, preview, {
      inline_keyboard: [
        [{ text: 'ثبت و ارسال نهایی', callback_data: CALLBACKS.CONFIRM_SEND }],
        [{ text: 'شروع دوباره', callback_data: CALLBACKS.EDIT_RESTART }],
        [{ text: 'لغو', callback_data: CALLBACKS.CANCEL_SEND }],
      ],
    });
  }

  private async sendStaticText(
    chatId: string | number,
    key: 'help_text' | 'about_project',
  ) {
    const text =
      (await this.configsService.getByKey<string>(key)) ??
      'متن این بخش هنوز تنظیم نشده است.';
    return this.baleApiService.sendMessage(chatId, text);
  }

  private async sendTutorials(chatId: string | number) {
    const tutorials =
      (await this.configsService.getByKey<TutorialItem[]>('tutorials')) ?? [];

    if (!tutorials.length) {
      return this.sendStaticText(chatId, 'help_text');
    }

    for (const [index, item] of tutorials.entries()) {
      const text = [
        `${index + 1}. ${item.title}`,
        item.description,
        `راهنما: ${item.guideText}`,
      ]
        .filter(Boolean)
        .join('\n');

      if (item.imageUrl) {
        const sentPhoto = await this.baleApiService.sendPhoto(chatId, {
          url: item.imageUrl,
          caption: text,
        });
        if (sentPhoto) {
          continue;
        }
      }

      await this.baleApiService.sendMessage(chatId, text);
    }

    return null;
  }

  private async showMySubmissions(chatId: string | number, userId: string) {
    const items = await this.submissionsService.listMine(userId);
    if (!items.length) {
      return this.baleApiService.sendMessage(
        chatId,
        'هنوز روایتی توسط شما ثبت نشده است.',
      );
    }

    const text = items
      .map(
        (item, index) =>
          `${index + 1}. ${item.title ?? 'روایت بدون عنوان'}\nوضعیت: ${this.formatStatus(
            item.status,
          )}`,
      )
      .join('\n\n');

    return this.baleApiService.sendMessage(chatId, text);
  }

  private async handleCallback(update: BaleUpdate) {
    const callback = update.callback_query;
    if (!callback?.data || !callback.message) {
      return;
    }

    const chatId = callback.message.chat.id;
    const user = await this.usersService.touchFromBaleProfile(callback.from);
    const session = await this.ensureSession(user.id);
    const draft = (session.draft ?? {}) as SessionDraft;

    await this.baleApiService.answerCallbackQuery(callback.id);

    if (await this.isMiniAppOnlyMode()) {
      await this.resetSession(user.id);
      await this.baleApiService.sendMessage(
        chatId,
        'فرآیند قدیمی غیرفعال شده است و ثبت روایت فقط از طریق مینی‌اپ انجام می‌شود.',
      );
      return this.sendMiniAppLauncher(chatId);
    }

    if (callback.data === CALLBACKS.MENU_SUBMIT) {
      await this.saveSession(user.id, BotSessionState.WAITING_FOR_TYPE, {});
      return this.promptContentType(chatId);
    }
    if (
      callback.data === CALLBACKS.MENU_VOICE ||
      callback.data === CALLBACKS.TYPE_VOICE
    ) {
      return this.startSubmissionFlow(
        user.id,
        chatId,
        SubmissionContentType.VOICE,
      );
    }
    if (
      callback.data === CALLBACKS.MENU_VIDEO ||
      callback.data === CALLBACKS.TYPE_VIDEO
    ) {
      return this.startSubmissionFlow(
        user.id,
        chatId,
        SubmissionContentType.VIDEO,
      );
    }
    if (
      callback.data === CALLBACKS.MENU_IMAGE ||
      callback.data === CALLBACKS.TYPE_IMAGE
    ) {
      return this.startSubmissionFlow(
        user.id,
        chatId,
        SubmissionContentType.IMAGE,
      );
    }
    if (callback.data === CALLBACKS.TYPE_TEXT) {
      return this.startSubmissionFlow(
        user.id,
        chatId,
        SubmissionContentType.TEXT,
      );
    }
    if (callback.data === CALLBACKS.MENU_HELP) {
      return this.sendTutorials(chatId);
    }
    if (callback.data === CALLBACKS.MENU_ABOUT) {
      return this.sendStaticText(chatId, 'about_project');
    }
    if (callback.data === CALLBACKS.MENU_MINE) {
      return this.showMySubmissions(chatId, user.id);
    }
    if (callback.data === CALLBACKS.FINISH_MEDIA) {
      if (
        session.state !== BotSessionState.WAITING_FOR_CONTENT ||
        draft.contentType !== SubmissionContentType.IMAGE ||
        !draft.submissionId
      ) {
        return this.baleApiService.sendMessage(
          chatId,
          'ابتدا تصویرهای روایت را ارسال کنید.',
        );
      }

      const submission = await this.submissionsService.getByIdDetailed(
        draft.submissionId,
      );
      const imageCount =
        submission.mediaFiles?.filter((mediaFile) => mediaFile.kind === 'ORIGINAL')
          .length ?? 0;

      if (!imageCount) {
        return this.baleApiService.sendMessage(
          chatId,
          'هنوز عکسی ثبت نشده است. ابتدا یک یا چند عکس بفرستید.',
        );
      }

      return this.sendPreview(chatId, user.id, draft);
    }
    if (callback.data === CALLBACKS.CONFIRM_SEND && draft.submissionId) {
      await this.submissionsService.finalizeDraft(draft.submissionId);
      await this.resetSession(user.id);
      const thankYouText =
        (await this.configsService.getByKey<string>('thank_you_text')) ??
        'روایت شما ثبت شد و برای بررسی کارشناسی در صف بررسی قرار گرفت.';
      await this.baleApiService.sendMessage(chatId, thankYouText);
      return this.sendMainMenu(chatId);
    }
    if (callback.data === CALLBACKS.CANCEL_SEND && draft.submissionId) {
      await this.submissionsService.cancelDraft(draft.submissionId);
      await this.resetSession(user.id);
      await this.baleApiService.sendMessage(chatId, 'فرآیند ثبت روایت لغو شد.');
      return this.sendMainMenu(chatId);
    }
    if (callback.data === CALLBACKS.EDIT_RESTART) {
      if (draft.submissionId) {
        await this.submissionsService.cancelDraft(draft.submissionId);
      }
      await this.resetSession(user.id);
      if (draft.contentType) {
        return this.startSubmissionFlow(user.id, chatId, draft.contentType);
      }
      return this.sendMainMenu(chatId);
    }
  }

  private getPhotoFileId(message: BaleMessage) {
    const last = message.photo?.[message.photo.length - 1];
    return last?.file_id;
  }

  private readStringPath(source: unknown, path: string[]) {
    let current: unknown = source;
    for (const segment of path) {
      if (!current || typeof current !== 'object' || !(segment in current)) {
        return null;
      }
      current = (current as Record<string, unknown>)[segment];
    }

    if (typeof current !== 'string') {
      return null;
    }

    const value = current.trim();
    return value.length ? value : null;
  }

  private extractProvidedTranscription(
    message: BaleMessage,
    contentType: SubmissionContentType,
  ) {
    if (
      ![SubmissionContentType.VOICE, SubmissionContentType.VIDEO].includes(
        contentType,
      )
    ) {
      return null;
    }

    const preferredPaths = [
      ['transcription'],
      ['voice', 'transcription'],
      ['audio', 'transcription'],
      ['video', 'transcription'],
      ['document', 'transcription'],
      ['speech_text'],
      ['voice', 'speech_text'],
      ['audio', 'speech_text'],
      ['video', 'speech_text'],
      ['document', 'speech_text'],
      ['transcript'],
      ['voice', 'transcript'],
      ['audio', 'transcript'],
      ['video', 'transcript'],
      ['document', 'transcript'],
    ];

    for (const path of preferredPaths) {
      const value = this.readStringPath(message, path);
      if (value) {
        return {
          text: value,
          sourceField: path.join('.'),
        };
      }
    }

    const fallbackPaths = [
      ['caption'],
      ['text'],
      ['voice', 'caption'],
      ['voice', 'text'],
      ['audio', 'caption'],
      ['audio', 'text'],
      ['video', 'caption'],
      ['video', 'text'],
      ['document', 'caption'],
      ['document', 'text'],
    ];

    for (const path of fallbackPaths) {
      const value = this.readStringPath(message, path);
      if (value) {
        return {
          text: value,
          sourceField: path.join('.'),
        };
      }
    }

    return null;
  }

  private async handleContentMessage(
    chatId: string | number,
    userId: string,
    draft: SessionDraft,
    message: BaleMessage,
  ) {
    if (!draft.submissionId || !draft.contentType) {
      await this.resetSession(userId);
      return this.sendMainMenu(chatId);
    }

    if (draft.contentType === SubmissionContentType.TEXT) {
      if (!message.text) {
        return this.baleApiService.sendMessage(
          chatId,
          'لطفا متن روایت را ارسال کنید.',
        );
      }

      await this.submissionsService.attachTextContent(
        draft.submissionId,
        message.text,
      );
      return this.sendPreview(chatId, userId, draft);
    }

    let fileId: string | undefined;
    let fileName = 'media.bin';
    let mimeType = 'application/octet-stream';
    let metadata: Record<string, unknown> = {};

    if (draft.contentType === SubmissionContentType.VOICE) {
      if (message.voice?.file_id) {
        fileId = message.voice.file_id;
        fileName = 'voice.ogg';
        mimeType = message.voice.mime_type ?? 'audio/ogg';
        metadata = { duration: message.voice.duration ?? null };
      } else if (message.audio?.file_id) {
        fileId = message.audio.file_id;
        fileName = message.audio.file_name ?? 'audio.mp3';
        mimeType = message.audio.mime_type ?? 'audio/mpeg';
        metadata = { duration: message.audio.duration ?? null };
      }
    }

    if (draft.contentType === SubmissionContentType.VIDEO) {
      if (message.video?.file_id) {
        fileId = message.video.file_id;
        fileName = message.video.file_name ?? 'video.mp4';
        mimeType = message.video.mime_type ?? 'video/mp4';
        metadata = { duration: message.video.duration ?? null };
      } else if (
        message.document?.file_id &&
        message.document.mime_type?.startsWith('video/')
      ) {
        fileId = message.document.file_id;
        fileName = message.document.file_name ?? 'video.mp4';
        mimeType = message.document.mime_type;
      }
    }

    if (draft.contentType === SubmissionContentType.IMAGE) {
      if (this.getPhotoFileId(message)) {
        fileId = this.getPhotoFileId(message);
        fileName = 'image.jpg';
        mimeType = 'image/jpeg';
      } else if (
        message.document?.file_id &&
        message.document.mime_type?.startsWith('image/')
      ) {
        fileId = message.document.file_id;
        fileName = message.document.file_name ?? 'image.jpg';
        mimeType = message.document.mime_type;
      }
    }

    if (!fileId) {
      const prompt =
        draft.contentType === SubmissionContentType.VOICE
          ? 'لطفا فایل صوتی معتبر ارسال کنید.'
          : draft.contentType === SubmissionContentType.VIDEO
            ? 'لطفا فایل ویدیویی معتبر ارسال کنید.'
            : 'لطفا تصویر معتبر ارسال کنید.';
      return this.baleApiService.sendMessage(chatId, prompt);
    }

    const file = await this.baleApiService.downloadFile(fileId);
    const resolvedMimeType =
      file.mimeType && file.mimeType !== 'application/octet-stream'
        ? file.mimeType
        : mimeType;
    const resolvedFileName =
      file.fileName && /\.[a-z0-9]{2,6}$/i.test(file.fileName)
        ? file.fileName
        : fileName;

    const submission = await this.submissionsService.attachMediaBuffer(
      draft.submissionId,
      userId,
      {
        fileName: resolvedFileName,
        mimeType: resolvedMimeType,
        buffer: file.buffer,
        metadata: {
          ...metadata,
          filePath: file.filePath,
          sourceFileName: fileName,
          sourceMimeType: mimeType,
          downloadedFileName: file.fileName,
          downloadedMimeType: file.mimeType,
        },
      },
    );

    if (draft.contentType === SubmissionContentType.IMAGE) {
      const imageCount =
        submission.mediaFiles?.filter((mediaFile) => mediaFile.kind === 'ORIGINAL')
          .length ?? 0;

      return this.baleApiService.sendMessage(
        chatId,
        `عکس ${imageCount} ثبت شد. اگر عکس دیگری دارید بفرستید، وگرنه دکمه «پایان ارسال عکس‌ها» را بزنید.`,
        {
          inline_keyboard: [
            [
              {
                text: 'پایان ارسال عکس‌ها',
                callback_data: CALLBACKS.FINISH_MEDIA,
              },
            ],
            [{ text: 'شروع دوباره', callback_data: CALLBACKS.EDIT_RESTART }],
            [{ text: 'لغو', callback_data: CALLBACKS.CANCEL_SEND }],
          ],
        },
      );
    }

    const providedTranscription = this.extractProvidedTranscription(
      message,
      draft.contentType,
    );
    if (providedTranscription) {
      await this.submissionsService.attachTranscriptionText(
        draft.submissionId,
        {
          text: providedTranscription.text,
          metadata: {
            source: 'bale-payload',
            sourceField: providedTranscription.sourceField,
          },
        },
      );
    }

    return this.sendPreview(chatId, userId, draft);
  }

  private async handleMessage(update: BaleUpdate) {
    const message = update.message;
    if (!message?.from) {
      return;
    }

    const chatId = message.chat.id;
    const user = await this.usersService.touchFromBaleProfile(message.from);
    if (message.contact?.phone_number) {
      await this.usersService.updatePhone(
        user.id,
        String(message.contact.phone_number),
      );
    }

    const session = await this.ensureSession(user.id);
    const draft = (session.draft ?? {}) as SessionDraft;

    if (message.text === '/start' || message.text === '/menu') {
      await this.resetSession(user.id);
      return this.sendMainMenu(chatId);
    }

    if (await this.isMiniAppOnlyMode()) {
      await this.resetSession(user.id);
      return this.sendMiniAppLauncher(chatId);
    }

    if (
      session.state === BotSessionState.WAITING_FOR_QUESTION &&
      draft.submissionId
    ) {
      if (!message.text) {
        return this.baleApiService.sendMessage(
          chatId,
          'لطفا پاسخ را به‌صورت متنی ارسال کنید.',
        );
      }

      const questions = await this.getStoryQuestions();
      const currentQuestion = questions[draft.questionIndex ?? 0];
      if (!currentQuestion) {
        return this.promptForContent(chatId, user.id, draft);
      }

      await this.submissionsService.setGuidedAnswer(
        draft.submissionId,
        currentQuestion.key,
        message.text,
      );

      const nextDraft = {
        ...draft,
        questionIndex: Number(draft.questionIndex ?? 0) + 1,
      };
      await this.saveSession(
        user.id,
        BotSessionState.WAITING_FOR_QUESTION,
        nextDraft,
      );
      return this.askNextQuestion(chatId, user.id);
    }

    if (session.state === BotSessionState.WAITING_FOR_CONTENT) {
      return this.handleContentMessage(chatId, user.id, draft, message);
    }

    if (session.state === BotSessionState.WAITING_FOR_CONFIRMATION) {
      return this.baleApiService.sendMessage(
        chatId,
        'برای ثبت نهایی یا لغو، از دکمه‌های پیش‌نمایش استفاده کنید.',
      );
    }

    return this.sendMainMenu(chatId);
  }

  async handleUpdate(update: BaleUpdate) {
    if (update.callback_query) {
      return this.handleCallback(update);
    }

    if (update.message) {
      return this.handleMessage(update);
    }
  }
}
