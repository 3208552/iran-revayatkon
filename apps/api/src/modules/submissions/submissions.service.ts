import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Like, Not, Repository, SelectQueryBuilder } from 'typeorm';
import {
  MediaKind,
  SubmissionContentType,
  SubmissionStatus,
  UserRole,
} from '../../common/enums/app.enums';
import { countWords, similarityScore } from '../../common/utils/text.utils';
import { Category, MediaFile, Submission, User } from '../../database/entities';
import { AdminLogsService } from '../admin-logs/admin-logs.service';
import { AiService } from '../ai/ai.service';
import { CategoriesService } from '../categories/categories.service';
import { StorageService } from '../storage/storage.service';
import { FilterSubmissionsDto } from './dto/filter-submissions.dto';
import {
  RequestInfoDto,
  ReviewActionDto,
  UpdateSubmissionDto,
} from './dto/review-submission.dto';

type MediaInput = {
  fileName: string;
  mimeType: string;
  buffer: Buffer;
  kind?: MediaKind;
  caption?: string | null;
  durationSeconds?: number | null;
  orderIndex?: number;
  metadata?: Record<string, unknown>;
};

type TranscriptionInput = {
  text: string;
  metadata?: Record<string, unknown>;
};

type MiniAppMediaInput = {
  fileName: string;
  mimeType: string;
  buffer: Buffer;
  caption?: string | null;
  durationSeconds?: number | null;
  metadata?: Record<string, unknown>;
};

type MiniAppSubmissionInput = {
  userId: string;
  narratorName: string;
  province: string;
  city: string;
  narrativeDomain: string;
  narrativeDomainOther?: string | null;
  phoneNumber?: string | null;
  eventDateText: string;
  eventDateGregorian: string;
  textNarrative?: string | null;
  sourcePlatform?: string | null;
  initDataUnsafe?: Record<string, unknown> | null;
  audioFiles?: MiniAppMediaInput[];
  imageFiles?: MiniAppMediaInput[];
  videoFiles?: MiniAppMediaInput[];
};

type MiniAppDraftFinalizeInput = {
  draftId: string;
  userId: string;
  narratorName: string;
  province: string;
  city: string;
  narrativeDomain: string;
  narrativeDomainOther?: string | null;
  phoneNumber?: string | null;
  eventDateText: string;
  eventDateGregorian: string;
  textNarrative?: string | null;
  sourcePlatform?: string | null;
  initDataUnsafe?: Record<string, unknown> | null;
  keepMediaIds?: string[];
  imageCaptionsByMediaId?: Record<string, string>;
  mediaOrder?: string[];
};

const MIN_EVENT_DATE_ISO = '2026-02-20';
const MIN_NARRATIVE_WORDS = 5;
const MIN_VIDEO_DURATION_SECONDS = 5;

@Injectable()
export class SubmissionsService {
  private readonly logger = new Logger(SubmissionsService.name);

  constructor(
    @InjectRepository(Submission)
    private readonly submissionsRepository: Repository<Submission>,
    @InjectRepository(MediaFile)
    private readonly mediaFilesRepository: Repository<MediaFile>,
    @InjectRepository(Category)
    private readonly categoriesRepository: Repository<Category>,
    @InjectRepository(User)
    private readonly usersRepository: Repository<User>,
    private readonly aiService: AiService,
    private readonly storageService: StorageService,
    private readonly categoriesService: CategoriesService,
    private readonly adminLogsService: AdminLogsService,
  ) {}

  private applyDateRange(
    query: SelectQueryBuilder<Submission>,
    filters?: Pick<FilterSubmissionsDto, 'dateFrom' | 'dateTo'>,
  ) {
    if (filters?.dateFrom) {
      query.andWhere('submission.createdAt >= :dateFrom', {
        dateFrom: filters.dateFrom,
      });
    }

    if (filters?.dateTo) {
      query.andWhere('submission.createdAt <= :dateTo', {
        dateTo: filters.dateTo,
      });
    }

    return query;
  }

  private async persistSubmission(submission: Submission) {
    const payload: Partial<Submission> & {
      user?: User;
      reviewer?: User | null;
      category?: Category | null;
      mediaFiles?: MediaFile[];
    } = { ...submission };
    delete payload.user;
    delete payload.reviewer;
    delete payload.category;
    delete payload.mediaFiles;
    return this.submissionsRepository.save(payload);
  }

  private normalizeDateOnly(value: string) {
    const trimmed = value.trim();
    if (!trimmed) {
      throw new BadRequestException('تاریخ روایت الزامی است.');
    }

    const normalized = trimmed.includes('T') ? trimmed.slice(0, 10) : trimmed;
    const parsed = new Date(normalized);
    if (Number.isNaN(parsed.getTime())) {
      throw new BadRequestException('فرمت تاریخ روایت معتبر نیست.');
    }

    return parsed.toISOString().slice(0, 10);
  }

  private normalizeIranianMobile(value?: string | null) {
    if (!value?.trim()) {
      return null;
    }

    let normalized = value
      .replace(/[۰-۹]/g, (digit) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(digit)))
      .replace(/[^\d+]/g, '');

    if (normalized.startsWith('+98')) {
      normalized = `0${normalized.slice(3)}`;
    } else if (normalized.startsWith('0098')) {
      normalized = `0${normalized.slice(4)}`;
    } else if (normalized.startsWith('98')) {
      normalized = `0${normalized.slice(2)}`;
    }

    normalized = normalized.replace(/\D/g, '').slice(0, 11);
    return normalized || null;
  }

  private buildTrackingCode(submissionId: string) {
    return submissionId.slice(0, 8).toUpperCase();
  }

  private buildQuickSubmissionTitle(submission: Submission) {
    const narrator = submission.narratorName?.trim();
    if (narrator && narrator.length > 1) {
      return `روایت ${narrator}`;
    }

    const domain =
      submission.narrativeDomain?.trim() ??
      submission.narrativeDomainOther?.trim() ??
      '';
    if (domain) {
      return `روایت ${domain}`;
    }

    return `روایت ${this.buildTrackingCode(submission.id)}`;
  }

  private buildQuickSubmissionSummary(submission: Submission) {
    const candidate =
      submission.summary?.trim() ||
      submission.eventDescription?.trim() ||
      submission.contentText?.trim() ||
      '';

    if (candidate) {
      return candidate.slice(0, 180);
    }

    return `روایت شما با کد پیگیری ${this.buildTrackingCode(submission.id)} ثبت شد و در صف بررسی قرار گرفت.`;
  }

  private async markSubmissionPendingReview(submissionId: string) {
    const submission = await this.getById(submissionId);
    submission.status = SubmissionStatus.PENDING_REVIEW;
    submission.submittedAt = submission.submittedAt ?? new Date().toISOString();
    submission.title = submission.title?.trim() || this.buildQuickSubmissionTitle(submission);
    submission.summary =
      submission.summary?.trim() || this.buildQuickSubmissionSummary(submission);
    return this.persistSubmission(submission);
  }

  private queueSubmissionPostProcessing(submissionId: string) {
    setTimeout(() => {
      void this.finalizeDraft(submissionId).catch((error: unknown) => {
        const message =
          error instanceof Error ? error.message : 'Unknown submission finalization error';
        const stack = error instanceof Error ? error.stack : undefined;
        this.logger.error(
          `Post-processing failed for submission ${submissionId}: ${message}`,
          stack,
        );
      });
    }, 0);
  }

  private validateMiniAppSubmission(input: MiniAppSubmissionInput) {
    const textNarrative = input.textNarrative?.trim() ?? '';
    const hasAnyMedia = Boolean(
      input.audioFiles?.length || input.imageFiles?.length || input.videoFiles?.length,
    );

    if (!textNarrative && !hasAnyMedia) {
      throw new BadRequestException(
        'حداقل یکی از محتواهای متن، صدا، تصویر یا ویدئو باید ارسال شود.',
      );
    }

    if (textNarrative && countWords(textNarrative) < MIN_NARRATIVE_WORDS) {
      throw new BadRequestException(
        `متن روایت باید حداقل ${MIN_NARRATIVE_WORDS} کلمه باشد.`,
      );
    }

    const eventDate = this.normalizeDateOnly(input.eventDateGregorian);
    const today = new Date().toISOString().slice(0, 10);
    if (eventDate < MIN_EVENT_DATE_ISO || eventDate > today) {
      throw new BadRequestException(
        'تاریخ روایت باید بین ۱ اسفند ۱۴۰۴ و روز جاری باشد.',
      );
    }

    const normalizedPhoneNumber = this.normalizeIranianMobile(input.phoneNumber);
    if (normalizedPhoneNumber && !/^09\d{9}$/.test(normalizedPhoneNumber)) {
      throw new BadRequestException('شماره موبایل باید با ۰۹ شروع شود و ۱۱ رقمی باشد.');
    }
    input.phoneNumber = normalizedPhoneNumber;

    input.videoFiles?.forEach((videoFile, index) => {
      if (
        videoFile.durationSeconds != null &&
        videoFile.durationSeconds <= MIN_VIDEO_DURATION_SECONDS
      ) {
        throw new BadRequestException(
          `مدت ویدئوی ${index + 1} باید بیشتر از ${MIN_VIDEO_DURATION_SECONDS} ثانیه باشد.`,
        );
      }
    });

    return eventDate;
  }

  private validateMiniAppDraftState(input: {
    textNarrative?: string | null;
    phoneNumber?: string | null;
    eventDateGregorian: string;
    hasAnyMedia: boolean;
    videoDurations?: Array<number | null | undefined>;
  }) {
    const textNarrative = input.textNarrative?.trim() ?? '';
    if (!textNarrative && !input.hasAnyMedia) {
      throw new BadRequestException(
        'حداقل یکی از محتواهای متن، صدا، تصویر یا ویدئو باید ارسال شود.',
      );
    }

    if (textNarrative && countWords(textNarrative) < MIN_NARRATIVE_WORDS) {
      throw new BadRequestException(
        `متن روایت باید حداقل ${MIN_NARRATIVE_WORDS} کلمه باشد.`,
      );
    }

    const eventDate = this.normalizeDateOnly(input.eventDateGregorian);
    const today = new Date().toISOString().slice(0, 10);
    if (eventDate < MIN_EVENT_DATE_ISO || eventDate > today) {
      throw new BadRequestException(
        'تاریخ روایت باید بین ۱ اسفند ۱۴۰۴ و روز جاری باشد.',
      );
    }

    const normalizedPhoneNumber = this.normalizeIranianMobile(input.phoneNumber);
    if (normalizedPhoneNumber && !/^09\d{9}$/.test(normalizedPhoneNumber)) {
      throw new BadRequestException('شماره موبایل باید با 09 شروع شود و 11 رقمی باشد.');
    }

    (input.videoDurations ?? []).forEach((durationSeconds, index) => {
      if (
        durationSeconds != null &&
        durationSeconds <= MIN_VIDEO_DURATION_SECONDS
      ) {
        throw new BadRequestException(
          `مدت ویدئوی ${index + 1} باید بیشتر از ${MIN_VIDEO_DURATION_SECONDS} ثانیه باشد.`,
        );
      }
    });

    return {
      eventDate,
      normalizedPhoneNumber,
    };
  }

  async createDraft(userId: string, contentType: SubmissionContentType) {
    const draft = this.submissionsRepository.create({
      userId,
      contentType,
      status: SubmissionStatus.DRAFT,
      guidedAnswers: {},
    });
    return this.submissionsRepository.save(draft);
  }

  async createMiniAppNarrative(input: MiniAppSubmissionInput) {
    const normalizedEventDate = this.validateMiniAppSubmission(input);
    const textNarrative = input.textNarrative?.trim() ?? '';
    const primaryNarrativeText =
      textNarrative ||
      input.imageFiles?.find((item) => item.caption?.trim())?.caption?.trim() ||
      null;

    const draft = this.submissionsRepository.create({
      userId: input.userId,
      contentType: SubmissionContentType.MIXED,
      status: SubmissionStatus.DRAFT,
      narratorName: input.narratorName,
      province: input.province,
      city: input.city,
      narrativeDomain: input.narrativeDomain,
      narrativeDomainOther: input.narrativeDomainOther ?? null,
      phoneNumber: input.phoneNumber ?? null,
      eventDateText: input.eventDateText,
      eventDateGregorian: normalizedEventDate,
      registrationDate: new Date().toISOString(),
      sourcePlatform: input.sourcePlatform ?? 'mini-app',
      eventDescription: primaryNarrativeText?.slice(0, 500) ?? null,
      contentText: textNarrative || null,
      guidedAnswers: {
        narratorName: input.narratorName,
        province: input.province,
        city: input.city,
        narrativeDomain: input.narrativeDomain,
        eventDateText: input.eventDateText,
      },
      aiMetadata: input.initDataUnsafe
        ? {
            miniAppContext: input.initDataUnsafe,
          }
        : null,
    });

    const savedDraft = await this.submissionsRepository.save(draft);
    let orderIndex = 0;

    for (const audioFile of input.audioFiles ?? []) {
      await this.attachMediaBuffer(savedDraft.id, input.userId, {
        fileName: audioFile.fileName,
        mimeType: audioFile.mimeType,
        buffer: audioFile.buffer,
        durationSeconds: audioFile.durationSeconds ?? null,
        orderIndex: orderIndex++,
        metadata: audioFile.metadata,
      });
    }

    for (const imageFile of input.imageFiles ?? []) {
      await this.attachMediaBuffer(savedDraft.id, input.userId, {
        fileName: imageFile.fileName,
        mimeType: imageFile.mimeType,
        buffer: imageFile.buffer,
        caption: imageFile.caption ?? null,
        orderIndex: orderIndex++,
        metadata: imageFile.metadata,
      });
    }

    for (const videoFile of input.videoFiles ?? []) {
      await this.attachMediaBuffer(savedDraft.id, input.userId, {
        fileName: videoFile.fileName,
        mimeType: videoFile.mimeType,
        buffer: videoFile.buffer,
        durationSeconds: videoFile.durationSeconds ?? null,
        orderIndex: orderIndex++,
        metadata: videoFile.metadata,
      });
    }

    const queuedSubmission = await this.markSubmissionPendingReview(savedDraft.id);
    this.queueSubmissionPostProcessing(savedDraft.id);
    return queuedSubmission;
  }

  async getOrCreateMiniAppDraft(input: {
    userId: string;
    sourcePlatform?: string | null;
    initDataUnsafe?: Record<string, unknown> | null;
  }) {
    const existingDraft = await this.submissionsRepository.findOne({
      where: {
        userId: input.userId,
        status: SubmissionStatus.DRAFT,
      },
      relations: {
        mediaFiles: true,
        user: true,
        reviewer: true,
        category: true,
      },
      order: { createdAt: 'DESC' },
    });

    if (existingDraft) {
      return existingDraft;
    }

    const draft = this.submissionsRepository.create({
      userId: input.userId,
      contentType: SubmissionContentType.MIXED,
      status: SubmissionStatus.DRAFT,
      sourcePlatform: input.sourcePlatform ?? 'mini-app',
      registrationDate: new Date().toISOString(),
      guidedAnswers: {},
      aiMetadata: input.initDataUnsafe
        ? {
            miniAppContext: input.initDataUnsafe,
          }
        : null,
    });

    return this.submissionsRepository.save(draft);
  }

  async ensureSubmissionAllowed(userId: string, cooldownSeconds: number) {
    const activeDraft = await this.submissionsRepository.findOne({
      where: {
        userId,
        status: SubmissionStatus.DRAFT,
      },
      order: { createdAt: 'DESC' },
    });

    if (activeDraft) {
      return {
        allowed: false,
        reason: 'یک پیش‌نویس فعال برای شما وجود دارد. آن را تکمیل یا لغو کنید.',
      };
    }

    const latest = await this.submissionsRepository.findOne({
      where: { userId },
      order: { createdAt: 'DESC' },
    });

    if (!latest) {
      return { allowed: true };
    }

    const lastActivity = latest.submittedAt
      ? new Date(latest.submittedAt).getTime()
      : latest.createdAt.getTime();
    const remainingMs = lastActivity + cooldownSeconds * 1000 - Date.now();

    if (remainingMs > 0) {
      const seconds = Math.ceil(remainingMs / 1000);
      return {
        allowed: false,
        reason: `برای جلوگیری از اسپم، لطفا ${seconds} ثانیه دیگر دوباره تلاش کنید.`,
      };
    }

    return { allowed: true };
  }

  async cancelDraft(submissionId: string) {
    const submission = await this.getById(submissionId);
    submission.status = SubmissionStatus.CANCELED;
    return this.persistSubmission(submission);
  }

  async setGuidedAnswer(submissionId: string, key: string, value: string) {
    const submission = await this.getById(submissionId);
    submission.guidedAnswers = {
      ...(submission.guidedAnswers ?? {}),
      [key]: value,
    };

    if (key === 'subjectPerson') {
      submission.subjectPerson = value;
    }
    if (key === 'eventDateText') {
      submission.eventDateText = value;
    }
    if (key === 'city') {
      submission.city = value;
    }
    if (key === 'eventDescription') {
      submission.eventDescription = value;
    }
    if (key === 'personRole') {
      submission.personRole = value;
    }

    return this.persistSubmission(submission);
  }

  async setInterviewTarget(submissionId: string, interviewTarget: string) {
    const submission = await this.getById(submissionId);
    submission.interviewTarget = interviewTarget;
    return this.persistSubmission(submission);
  }

  async attachTextContent(submissionId: string, text: string) {
    const submission = await this.getById(submissionId);
    submission.contentText = text;
    return this.persistSubmission(submission);
  }

  async attachMediaBuffer(
    submissionId: string,
    userId: string,
    mediaInput: MediaInput,
  ) {
    const submission = await this.getById(submissionId);
    const stored = await this.storageService.saveBuffer(
      userId,
      submissionId,
      mediaInput.fileName,
      mediaInput.buffer,
      mediaInput.mimeType,
    );

    const mediaFile = this.mediaFilesRepository.create({
      submissionId,
      userId,
      kind: mediaInput.kind ?? MediaKind.ORIGINAL,
      mimeType: mediaInput.mimeType,
      originalName: stored.originalName,
      storagePath: stored.storagePath,
      publicUrl: stored.publicUrl,
      sizeBytes: stored.sizeBytes,
      caption: mediaInput.caption ?? null,
      durationSeconds: mediaInput.durationSeconds ?? null,
      orderIndex: mediaInput.orderIndex ?? 0,
      metadata: mediaInput.metadata ?? null,
    });

    await this.mediaFilesRepository.save(mediaFile);
    submission.mediaFiles = [...(submission.mediaFiles ?? []), mediaFile];
    return submission;
  }

  async getOwnedDraft(submissionId: string, userId: string) {
    const submission = await this.submissionsRepository.findOne({
      where: {
        id: submissionId,
        userId,
        status: SubmissionStatus.DRAFT,
      },
      relations: {
        user: true,
        reviewer: true,
        category: true,
        mediaFiles: true,
      },
    });

    if (!submission) {
      throw new NotFoundException('پیش‌نویس روایت موردنظر پیدا نشد.');
    }

    return submission;
  }

  async attachOwnedDraftMedia(
    submissionId: string,
    userId: string,
    mediaInput: MediaInput,
  ) {
    const submission = await this.getOwnedDraft(submissionId, userId);
    const stored = await this.storageService.saveBuffer(
      userId,
      submissionId,
      mediaInput.fileName,
      mediaInput.buffer,
      mediaInput.mimeType,
    );

    const mediaFile = this.mediaFilesRepository.create({
      submissionId,
      userId,
      kind: mediaInput.kind ?? MediaKind.ORIGINAL,
      mimeType: mediaInput.mimeType,
      originalName: stored.originalName,
      storagePath: stored.storagePath,
      publicUrl: stored.publicUrl,
      sizeBytes: stored.sizeBytes,
      caption: mediaInput.caption ?? null,
      durationSeconds: mediaInput.durationSeconds ?? null,
      orderIndex:
        mediaInput.orderIndex ?? (submission.mediaFiles?.length ?? 0),
      metadata: mediaInput.metadata ?? null,
    });

    await this.mediaFilesRepository.save(mediaFile);
    return mediaFile;
  }

  async removeOwnedDraftMedia(
    submissionId: string,
    userId: string,
    mediaId: string,
  ) {
    await this.getOwnedDraft(submissionId, userId);
    const mediaFile = await this.mediaFilesRepository.findOne({
      where: {
        id: mediaId,
        submissionId,
        userId,
      },
    });

    if (!mediaFile) {
      throw new NotFoundException('فایل انتخاب‌شده در این پیش‌نویس پیدا نشد.');
    }

    await this.storageService.deleteBuffer(mediaFile.storagePath);
    await this.mediaFilesRepository.remove(mediaFile);
    return { removed: true };
  }

  private async persistTranscriptionAsset(
    submission: Submission,
    input: TranscriptionInput,
  ) {
    const asset = await this.storageService.saveText(
      submission.userId,
      submission.id,
      'transcription.txt',
      input.text,
    );
    const existing = submission.mediaFiles?.find(
      (mediaFile) => mediaFile.kind === MediaKind.TRANSCRIPTION,
    );

    if (existing) {
      existing.mimeType = 'text/plain; charset=utf-8';
      existing.originalName = asset.originalName;
      existing.storagePath = asset.storagePath;
      existing.publicUrl = asset.publicUrl;
      existing.sizeBytes = asset.sizeBytes;
      existing.metadata = {
        ...(existing.metadata ?? {}),
        ...(input.metadata ?? {}),
      };
      await this.mediaFilesRepository.save(existing);
      return existing;
    }

    const mediaFile = this.mediaFilesRepository.create({
      submissionId: submission.id,
      userId: submission.userId,
      kind: MediaKind.TRANSCRIPTION,
      mimeType: 'text/plain; charset=utf-8',
      originalName: asset.originalName,
      storagePath: asset.storagePath,
      publicUrl: asset.publicUrl,
      sizeBytes: asset.sizeBytes,
      metadata: input.metadata ?? null,
    });
    await this.mediaFilesRepository.save(mediaFile);
    submission.mediaFiles = [...(submission.mediaFiles ?? []), mediaFile];
    return mediaFile;
  }

  async attachTranscriptionText(
    submissionId: string,
    input: TranscriptionInput | string,
  ) {
    const normalizedInput =
      typeof input === 'string' ? { text: input, metadata: undefined } : input;
    const text = normalizedInput.text.trim();
    const submission = await this.getById(submissionId);

    if (!text) {
      return submission;
    }

    submission.transcriptionText = text;
    await this.persistSubmission(submission);
    await this.persistTranscriptionAsset(submission, {
      text,
      metadata: normalizedInput.metadata,
    });
    return submission;
  }

  async getById(id: string) {
    const submission = await this.submissionsRepository.findOne({
      where: { id },
      relations: {
        user: true,
        reviewer: true,
        category: true,
        mediaFiles: true,
      },
    });
    if (!submission) {
      throw new NotFoundException('روایت پیدا نشد.');
    }
    return submission;
  }

  async getByIdDetailed(id: string) {
    return this.getById(id);
  }

  async getMediaForDownload(submissionId: string, mediaId: string) {
    await this.getById(submissionId);
    const mediaFile = await this.mediaFilesRepository.findOne({
      where: { id: mediaId, submissionId },
    });

    if (!mediaFile) {
      throw new NotFoundException('فایل موردنظر برای این روایت پیدا نشد.');
    }

    return mediaFile;
  }

  async readMediaBuffer(submissionId: string, mediaId: string) {
    const mediaFile = await this.getMediaForDownload(submissionId, mediaId);
    const buffer = await this.storageService.readBuffer(mediaFile.storagePath);
    return {
      mediaFile,
      buffer,
    };
  }

  async readPublishedMediaBuffer(submissionId: string, mediaId: string) {
    await this.getPublishedById(submissionId);
    const mediaFile = await this.mediaFilesRepository.findOne({
      where: { id: mediaId, submissionId },
    });

    if (!mediaFile) {
      throw new NotFoundException('فایل رسانه‌ای منتشرشده پیدا نشد.');
    }

    const buffer = await this.storageService.readBuffer(mediaFile.storagePath);
    return {
      mediaFile,
      buffer,
    };
  }

  async getPublishedById(id: string) {
    const submission = await this.submissionsRepository.findOne({
      where: { id, isPublished: true },
      relations: {
        user: true,
        reviewer: true,
        category: true,
        mediaFiles: true,
      },
    });

    if (!submission) {
      throw new NotFoundException('روایت منتشرشده پیدا نشد.');
    }

    return submission;
  }

  private composeNarrativeText(submission: Submission) {
    const guided = submission.guidedAnswers ?? {};
    const guidedText = Object.entries(guided)
      .map(([key, value]) => `${key}: ${value}`)
      .join('\n');
    const captionsText = (submission.mediaFiles ?? [])
      .map((mediaFile) => mediaFile.caption?.trim())
      .filter((caption): caption is string => Boolean(caption))
      .join('\n');

    return [
      submission.narratorName ? `narrator: ${submission.narratorName}` : null,
      submission.province ? `province: ${submission.province}` : null,
      submission.city ? `city: ${submission.city}` : null,
      submission.narrativeDomain
        ? `narrativeDomain: ${submission.narrativeDomain}`
        : null,
      guidedText,
      submission.eventDescription,
      submission.contentText,
      submission.transcriptionText,
      captionsText,
    ]
      .filter(Boolean)
      .join('\n\n');
  }

  private isAudioLikeMimeType(mimeType?: string | null) {
    const normalized = (mimeType ?? '').toLowerCase();
    return (
      normalized.startsWith('audio/') ||
      normalized === 'application/ogg' ||
      normalized.endsWith('/ogg')
    );
  }

  private isVideoLikeMimeType(mimeType?: string | null) {
    return (mimeType ?? '').toLowerCase().startsWith('video/');
  }

  private async determineDuplicateScore(submission: Submission, text: string) {
    const others = await this.submissionsRepository.find({
      where: {
        id: Not(submission.id),
        status: Not(SubmissionStatus.DRAFT),
      },
      take: 40,
      order: { createdAt: 'DESC' },
    });

    return others.reduce((best, current) => {
      const currentText = this.composeNarrativeText(current);
      return Math.max(best, similarityScore(text, currentText));
    }, 0);
  }

  async finalizeDraft(submissionId: string) {
    const submission = await this.getById(submissionId);
    submission.status = SubmissionStatus.PENDING_REVIEW;
    submission.submittedAt = submission.submittedAt ?? new Date().toISOString();

    const transcribableMedia = (submission.mediaFiles ?? [])
      .filter((mediaFile) => mediaFile.kind === MediaKind.ORIGINAL)
      .filter(
        (mediaFile) =>
          this.isAudioLikeMimeType(mediaFile.mimeType) ||
          this.isVideoLikeMimeType(mediaFile.mimeType),
      )
      .sort((left, right) => (left.orderIndex ?? 0) - (right.orderIndex ?? 0));

    if (transcribableMedia.length && !submission.transcriptionText) {
      const transcriptionChunks: string[] = [];

      for (const mediaFile of transcribableMedia) {
        try {
          const localMediaPath = await this.storageService.ensureLocalFile(
            mediaFile.storagePath,
            mediaFile.originalName ?? 'media.bin',
          );
          const audioPath = await this.aiService.extractAudioIfNeeded(
            localMediaPath,
            mediaFile.mimeType,
          );
          const transcriptionText =
            (await this.aiService.transcribeFile(audioPath)).trim();
          if (transcriptionText) {
            transcriptionChunks.push(transcriptionText);
          }
        } catch {
          // Do not fail the whole submission because one media file could not be transcribed.
        }
      }

      if (transcriptionChunks.length) {
        const combinedTranscription = transcriptionChunks.join('\n\n');
        await this.attachTranscriptionText(submission.id, {
          text: combinedTranscription,
          metadata: {
            source: 'pipeline',
            mediaCount: transcribableMedia.length,
          },
        });
        submission.transcriptionText = combinedTranscription;
      }
    }

    const narrativeText = this.composeNarrativeText(submission);
    const insights = await this.aiService.generateInsights({
      text: narrativeText,
      city: submission.city,
      answersCount: Object.keys(submission.guidedAnswers ?? {}).length,
    });

    const category =
      (await this.categoriesService.findByTitle(insights.categoryTitle)) ??
      (await this.categoriesRepository.findOne({
        where: { title: Like(`%${insights.categoryTitle}%`) },
      }));

    submission.title = insights.title;
    submission.summary = insights.summary;
    submission.keywords = insights.keywords;
    submission.suggestions = insights.suggestions;
    submission.qualityScore = insights.qualityScore;
    submission.duplicateScore = await this.determineDuplicateScore(
      submission,
      narrativeText,
    );
    submission.categoryId = category?.id ?? null;
    submission.aiMetadata = {
      categoryTitle: insights.categoryTitle,
      processedAt: new Date().toISOString(),
    };

    return this.persistSubmission(submission);
  }

  async finalizeMiniAppDraft(input: MiniAppDraftFinalizeInput) {
    const submission = await this.getOwnedDraft(input.draftId, input.userId);
    const requestedKeepMediaIds = input.keepMediaIds
      ? new Set(input.keepMediaIds.filter(Boolean))
      : null;
    const imageCaptionsByMediaId = input.imageCaptionsByMediaId ?? {};
    const mediaOrderMap = new Map(
      (input.mediaOrder ?? []).map((mediaId, index) => [mediaId, index]),
    );

    for (const mediaFile of submission.mediaFiles ?? []) {
      if (mediaFile.kind !== MediaKind.ORIGINAL) {
        continue;
      }

      if (requestedKeepMediaIds && !requestedKeepMediaIds.has(mediaFile.id)) {
        await this.storageService.deleteBuffer(mediaFile.storagePath);
        await this.mediaFilesRepository.remove(mediaFile);
        continue;
      }

      const nextCaption = imageCaptionsByMediaId[mediaFile.id];
      if (typeof nextCaption === 'string') {
        mediaFile.caption = nextCaption.trim() || null;
      }

      if (mediaOrderMap.has(mediaFile.id)) {
        mediaFile.orderIndex = mediaOrderMap.get(mediaFile.id) ?? mediaFile.orderIndex;
      }

      await this.mediaFilesRepository.save(mediaFile);
    }

    const remainingOriginalMedia = await this.mediaFilesRepository.find({
      where: {
        submissionId: submission.id,
        userId: input.userId,
        kind: MediaKind.ORIGINAL,
      },
      order: {
        orderIndex: 'ASC',
        createdAt: 'ASC',
      },
    });

    const { eventDate, normalizedPhoneNumber } =
      this.validateMiniAppDraftState({
        textNarrative: input.textNarrative,
        phoneNumber: input.phoneNumber,
        eventDateGregorian: input.eventDateGregorian,
        hasAnyMedia: remainingOriginalMedia.length > 0,
        videoDurations: remainingOriginalMedia
          .filter((mediaFile) => this.isVideoLikeMimeType(mediaFile.mimeType))
          .map((mediaFile) => mediaFile.durationSeconds),
      });

    const textNarrative = input.textNarrative?.trim() ?? '';
    const primaryNarrativeText =
      textNarrative ||
      remainingOriginalMedia.find((item) => item.caption?.trim())?.caption?.trim() ||
      null;

    submission.mediaFiles = remainingOriginalMedia;
    submission.contentType = SubmissionContentType.MIXED;
    submission.narratorName = input.narratorName.trim();
    submission.province = input.province.trim();
    submission.city = input.city.trim();
    submission.narrativeDomain = input.narrativeDomain.trim();
    submission.narrativeDomainOther = input.narrativeDomainOther?.trim() || null;
    submission.phoneNumber = normalizedPhoneNumber;
    submission.eventDateText = input.eventDateText.trim();
    submission.eventDateGregorian = eventDate;
    submission.registrationDate =
      submission.registrationDate ?? new Date().toISOString();
    submission.sourcePlatform =
      input.sourcePlatform ?? submission.sourcePlatform ?? 'mini-app';
    submission.eventDescription = primaryNarrativeText?.slice(0, 500) ?? null;
    submission.contentText = textNarrative || null;
    submission.guidedAnswers = {
      ...(submission.guidedAnswers ?? {}),
      narratorName: input.narratorName.trim(),
      province: input.province.trim(),
      city: input.city.trim(),
      narrativeDomain: input.narrativeDomain.trim(),
      eventDateText: input.eventDateText.trim(),
    };
    submission.aiMetadata = input.initDataUnsafe
      ? {
          ...(submission.aiMetadata ?? {}),
          miniAppContext: input.initDataUnsafe,
        }
      : submission.aiMetadata;

    await this.persistSubmission(submission);
    const queuedSubmission = await this.markSubmissionPendingReview(submission.id);
    this.queueSubmissionPostProcessing(submission.id);
    return queuedSubmission;
  }

  async listForAdmin(filters: FilterSubmissionsDto) {
    const query = this.submissionsRepository
      .createQueryBuilder('submission')
      .leftJoinAndSelect('submission.category', 'category')
      .leftJoinAndSelect('submission.user', 'user')
      .leftJoinAndSelect('submission.reviewer', 'reviewer')
      .leftJoinAndSelect('submission.mediaFiles', 'mediaFiles')
      .orderBy('submission.createdAt', 'DESC');

    if (filters.status) {
      query.andWhere('submission.status = :status', { status: filters.status });
    }
    if (filters.categoryId) {
      query.andWhere('submission.categoryId = :categoryId', {
        categoryId: filters.categoryId,
      });
    }
    if (filters.contentType) {
      query.andWhere('submission.contentType = :contentType', {
        contentType: filters.contentType,
      });
    }
    if (filters.city) {
      query.andWhere('submission.city LIKE :city', {
        city: `%${filters.city}%`,
      });
    }
    if (filters.province) {
      query.andWhere('submission.province LIKE :province', {
        province: `%${filters.province}%`,
      });
    }
    if (filters.narrativeDomain) {
      query.andWhere('submission.narrativeDomain = :narrativeDomain', {
        narrativeDomain: filters.narrativeDomain,
      });
    }
    if (filters.search) {
      query.andWhere(
        '(submission.title LIKE :search OR submission.summary LIKE :search OR submission.contentText LIKE :search OR submission.narratorName LIKE :search OR submission.province LIKE :search OR submission.city LIKE :search OR user.displayName LIKE :search)',
        { search: `%${filters.search}%` },
      );
    }
    if (filters.dateFrom) {
      query.andWhere('submission.createdAt >= :dateFrom', {
        dateFrom: filters.dateFrom,
      });
    }
    if (filters.dateTo) {
      query.andWhere('submission.createdAt <= :dateTo', {
        dateTo: filters.dateTo,
      });
    }
    if (filters.eventDateFrom) {
      query.andWhere('submission.eventDateGregorian >= :eventDateFrom', {
        eventDateFrom: filters.eventDateFrom,
      });
    }
    if (filters.eventDateTo) {
      query.andWhere('submission.eventDateGregorian <= :eventDateTo', {
        eventDateTo: filters.eventDateTo,
      });
    }

    const page = filters.page ?? 1;
    const limit = filters.limit ?? 12;
    query.skip((page - 1) * limit).take(limit);

    const [items, total] = await query.getManyAndCount();
    return {
      items,
      total,
      page,
      limit,
    };
  }

  async listMine(userId: string) {
    return this.submissionsRepository.find({
      where: {
        userId,
        status: Not(SubmissionStatus.DRAFT),
      },
      relations: {
        category: true,
        mediaFiles: true,
      },
      order: { createdAt: 'DESC' },
      take: 20,
    });
  }

  async getMineById(userId: string, id: string) {
    const submission = await this.submissionsRepository.findOne({
      where: {
        id,
        userId,
        status: Not(SubmissionStatus.DRAFT),
      },
      relations: {
        category: true,
        mediaFiles: true,
        user: true,
        reviewer: true,
      },
    });

    if (!submission) {
      throw new NotFoundException('روایت موردنظر در آرشیو شما پیدا نشد.');
    }

    return submission;
  }

  async readMineMediaBuffer(userId: string, submissionId: string, mediaId: string) {
    await this.getMineById(userId, submissionId);
    const mediaFile = await this.mediaFilesRepository.findOne({
      where: { id: mediaId, submissionId, userId },
    });

    if (!mediaFile) {
      throw new NotFoundException('فایل رسانه‌ای موردنظر در آرشیو شما پیدا نشد.');
    }

    const buffer = await this.storageService.readBuffer(mediaFile.storagePath);
    return {
      mediaFile,
      buffer,
    };
  }

  async getOverview() {
    const [total, approved, pending, needsInfo, rejected] = await Promise.all([
      this.submissionsRepository.count(),
      this.submissionsRepository.count({
        where: { status: SubmissionStatus.APPROVED },
      }),
      this.submissionsRepository.count({
        where: { status: SubmissionStatus.PENDING_REVIEW },
      }),
      this.submissionsRepository.count({
        where: { status: SubmissionStatus.NEEDS_INFO },
      }),
      this.submissionsRepository.count({
        where: { status: SubmissionStatus.REJECTED },
      }),
    ]);

    const latest = await this.submissionsRepository.find({
      take: 5,
      order: { createdAt: 'DESC' },
    });

    return {
      total,
      approved,
      pending,
      needsInfo,
      rejected,
      latest,
    };
  }

  async getAnalytics(filters?: Pick<FilterSubmissionsDto, 'dateFrom' | 'dateTo'>) {
    const baseSubmissionQuery = this.applyDateRange(
      this.submissionsRepository.createQueryBuilder('submission'),
      filters,
    );

    const pendingStatuses = [
      SubmissionStatus.PENDING_REVIEW,
      SubmissionStatus.IN_REVIEW,
    ];

    const [usersCount, totalSubmissions, approvedSubmissions, pendingSubmissions] =
      await Promise.all([
        this.usersRepository.count({
          where: { role: UserRole.USER },
        }),
        baseSubmissionQuery.clone().getCount(),
        baseSubmissionQuery
          .clone()
          .andWhere('submission.status = :status', {
            status: SubmissionStatus.APPROVED,
          })
          .getCount(),
        baseSubmissionQuery
          .clone()
          .andWhere('submission.status IN (:...statuses)', {
            statuses: pendingStatuses,
          })
          .getCount(),
      ]);

    const participantsRow = await this.applyDateRange(
      this.submissionsRepository.createQueryBuilder('submission'),
      filters,
    )
      .leftJoin('submission.user', 'user')
      .select('COUNT(DISTINCT submission.userId)', 'count')
      .where('user.role = :role', { role: UserRole.USER })
      .getRawOne<{ count: string }>();

    const contentTypeRows = await this.applyDateRange(
      this.submissionsRepository.createQueryBuilder('submission'),
      filters,
    )
      .select('submission.contentType', 'contentType')
      .addSelect('COUNT(*)', 'count')
      .groupBy('submission.contentType')
      .getRawMany<{ contentType: string; count: string }>();

    const dailyRows = await this.applyDateRange(
      this.submissionsRepository.createQueryBuilder('submission'),
      filters,
    )
      .select('DATE(submission.createdAt)', 'day')
      .addSelect('COUNT(*)', 'count')
      .groupBy('DATE(submission.createdAt)')
      .orderBy('DATE(submission.createdAt)', 'ASC')
      .getRawMany<{ day: string; count: string }>();

    const participationRows = await this.applyDateRange(
      this.submissionsRepository.createQueryBuilder('submission'),
      filters,
    )
      .leftJoin('submission.user', 'user')
      .select('submission.userId', 'userId')
      .addSelect('user.displayName', 'displayName')
      .addSelect('COUNT(*)', 'count')
      .where('user.role = :role', { role: UserRole.USER })
      .groupBy('submission.userId')
      .addGroupBy('user.displayName')
      .orderBy('COUNT(*)', 'DESC')
      .limit(8)
      .getRawMany<{
        userId: string;
        displayName: string | null;
        count: string;
      }>();

    return {
      usersCount,
      participantsCount: Number(participantsRow?.count ?? 0),
      totalSubmissions,
      approvedSubmissions,
      pendingSubmissions,
      dateRange: {
        from: filters?.dateFrom ?? null,
        to: filters?.dateTo ?? null,
      },
      byContentType: contentTypeRows.map((row) => ({
        contentType: row.contentType,
        count: Number(row.count),
      })),
      dailySubmissions: dailyRows.map((row) => ({
        day: row.day,
        count: Number(row.count),
      })),
      topParticipants: participationRows.map((row) => ({
        userId: row.userId,
        displayName: row.displayName ?? 'کاربر ناشناس',
        count: Number(row.count),
      })),
    };
  }

  async updateSubmission(
    actorId: string,
    id: string,
    dto: UpdateSubmissionDto,
  ) {
    const submission = await this.getById(id);
    if (dto.title !== undefined) {
      submission.title = dto.title;
    }
    if (dto.summary !== undefined) {
      submission.summary = dto.summary;
    }
    if (dto.contentText !== undefined) {
      submission.contentText = dto.contentText;
    }
    if (dto.reviewNotes !== undefined) {
      submission.reviewNotes = dto.reviewNotes;
    }
    if (dto.expertComment !== undefined) {
      submission.expertComment = dto.expertComment;
    }
    if (dto.categoryId !== undefined) {
      submission.categoryId = dto.categoryId;
    }
    if (dto.status !== undefined) {
      submission.status = dto.status as SubmissionStatus;
    }
    const updated = await this.persistSubmission(submission);
    await this.adminLogsService.logAction({
      actorId,
      action: 'submissions.update',
      entityType: 'submission',
      entityId: submission.id,
      payload: dto as unknown as Record<string, unknown>,
    });
    return updated;
  }

  async addExpertComment(actorId: string, id: string, expertComment: string) {
    const submission = await this.getById(id);
    submission.expertComment = expertComment;
    const updated = await this.persistSubmission(submission);
    await this.adminLogsService.logAction({
      actorId,
      action: 'submissions.expert_comment',
      entityType: 'submission',
      entityId: id,
      payload: { expertComment },
    });
    return updated;
  }

  async approve(actorId: string, id: string, dto: ReviewActionDto) {
    const submission = await this.getById(id);
    submission.status = SubmissionStatus.APPROVED;
    submission.reviewerId = actorId;
    submission.reviewNotes = dto.reviewNotes ?? submission.reviewNotes;
    submission.isPublished = true;
    submission.publishedAt = new Date().toISOString();
    const updated = await this.persistSubmission(submission);
    await this.adminLogsService.logAction({
      actorId,
      action: 'submissions.approve',
      entityType: 'submission',
      entityId: id,
      payload: { reviewNotes: dto.reviewNotes ?? null },
    });
    return updated;
  }

  async reject(actorId: string, id: string, dto: ReviewActionDto) {
    const submission = await this.getById(id);
    submission.status = SubmissionStatus.REJECTED;
    submission.reviewerId = actorId;
    submission.reviewNotes = dto.reviewNotes ?? submission.reviewNotes;
    const updated = await this.persistSubmission(submission);
    await this.adminLogsService.logAction({
      actorId,
      action: 'submissions.reject',
      entityType: 'submission',
      entityId: id,
      payload: { reviewNotes: dto.reviewNotes ?? null },
    });
    return updated;
  }

  async requestMoreInfo(actorId: string, id: string, dto: RequestInfoDto) {
    const submission = await this.getById(id);
    submission.status = SubmissionStatus.NEEDS_INFO;
    submission.reviewerId = actorId;
    submission.reviewNotes = dto.message;
    const updated = await this.persistSubmission(submission);
    await this.adminLogsService.logAction({
      actorId,
      action: 'submissions.request_info',
      entityType: 'submission',
      entityId: id,
      payload: { message: dto.message },
    });
    return updated;
  }

  async listPublished(filters: FilterSubmissionsDto) {
    const query = this.submissionsRepository
      .createQueryBuilder('submission')
      .leftJoinAndSelect('submission.category', 'category')
      .leftJoinAndSelect('submission.mediaFiles', 'mediaFiles')
      .where('submission.isPublished = :isPublished', { isPublished: true })
      .orderBy('submission.publishedAt', 'DESC');

    if (filters.categoryId) {
      query.andWhere('submission.categoryId = :categoryId', {
        categoryId: filters.categoryId,
      });
    }
    if (filters.city) {
      query.andWhere('submission.city LIKE :city', {
        city: `%${filters.city}%`,
      });
    }
    if (filters.province) {
      query.andWhere('submission.province LIKE :province', {
        province: `%${filters.province}%`,
      });
    }
    if (filters.narrativeDomain) {
      query.andWhere('submission.narrativeDomain = :narrativeDomain', {
        narrativeDomain: filters.narrativeDomain,
      });
    }
    if (filters.contentType) {
      query.andWhere('submission.contentType = :contentType', {
        contentType: filters.contentType,
      });
    }
    if (filters.search) {
      query.andWhere(
        '(submission.title LIKE :search OR submission.summary LIKE :search OR submission.contentText LIKE :search OR submission.narratorName LIKE :search OR submission.province LIKE :search OR submission.city LIKE :search)',
        { search: `%${filters.search}%` },
      );
    }
    if (filters.dateFrom) {
      query.andWhere('submission.publishedAt >= :dateFrom', {
        dateFrom: filters.dateFrom,
      });
    }
    if (filters.dateTo) {
      query.andWhere('submission.publishedAt <= :dateTo', {
        dateTo: filters.dateTo,
      });
    }
    if (filters.eventDateFrom) {
      query.andWhere('submission.eventDateGregorian >= :eventDateFrom', {
        eventDateFrom: filters.eventDateFrom,
      });
    }
    if (filters.eventDateTo) {
      query.andWhere('submission.eventDateGregorian <= :eventDateTo', {
        eventDateTo: filters.eventDateTo,
      });
    }

    const page = filters.page ?? 1;
    const limit = filters.limit ?? 12;
    query.skip((page - 1) * limit).take(limit);

    const [items, total] = await query.getManyAndCount();
    return { items, total, page, limit };
  }

  async getStatusMessage(submissionId: string) {
    const submission = await this.getById(submissionId);
    const user = await this.usersRepository.findOne({
      where: { id: submission.userId },
    });
    return {
      baleUserId: user?.baleUserId ?? null,
      status: submission.status,
      message:
        submission.status === SubmissionStatus.APPROVED
          ? 'روایت شما تأیید و در آرشیو پروژه ثبت شد 🇮🇷'
          : submission.status === SubmissionStatus.NEEDS_INFO
            ? `روایت شما نیاز به تکمیل دارد.\n\n${submission.reviewNotes ?? ''}`
            : submission.status === SubmissionStatus.REJECTED
              ? 'روایت شما پس از بررسی رد شد. در صورت نیاز، روایت کامل‌تر یا دقیق‌تری ارسال کنید.'
              : 'وضعیت روایت شما به‌روزرسانی شد.',
    };
  }
}
