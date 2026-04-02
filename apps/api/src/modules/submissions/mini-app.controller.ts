import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Req,
  Res,
  UploadedFile,
  UploadedFiles,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AnyFilesInterceptor, FileInterceptor } from '@nestjs/platform-express';
import { Request, Response } from 'express';
import {
  DEFAULT_MINI_APP_FORM,
  DEFAULT_MINI_APP_GUIDES,
  DEFAULT_NARRATIVE_DOMAINS,
} from '../../common/constants/defaults';
import { IRAN_PROVINCES } from '../../common/constants/iran-locations';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Public } from '../../common/decorators/public.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import {
  compressVideoBuffer,
  getMediaDurationSeconds,
} from '../../common/utils/media.utils';
import { verifyBaleInitData } from '../../common/utils/bale-miniapp.utils';
import { setPublicSessionCookie } from '../auth/auth-cookie';
import { AuthService } from '../auth/auth.service';
import { ConfigsService } from '../configs/configs.service';
import { UsersService } from '../users/users.service';
import { MiniAppSubmissionDto } from './dto/mini-app-submission.dto';
import { SubmissionsService } from './submissions.service';

const MIN_EVENT_DATE_JALALI = '1404/12/01';
const MIN_EVENT_DATE_GREGORIAN = '2026-02-20';
const MAX_VIDEO_UPLOAD_SIZE_BYTES = 120 * 1024 * 1024;

type UploadedMediaFile = {
  fieldname: string;
  originalname: string;
  mimetype: string;
  buffer: Buffer;
  size: number;
};

function getTodayDateOnly() {
  return new Date().toISOString().slice(0, 10);
}

function getTodayJalaliDate() {
  return new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

@Controller('v1')
export class MiniAppController {
  constructor(
    private readonly submissionsService: SubmissionsService,
    private readonly usersService: UsersService,
    private readonly configsService: ConfigsService,
    private readonly configService: ConfigService,
    private readonly authService: AuthService,
  ) {}

  private readRequiredString(value: unknown, message: string, minLength = 1) {
    if (typeof value !== 'string' || value.trim().length < minLength) {
      throw new BadRequestException(message);
    }

    return value.trim();
  }

  private readOptionalString(value: unknown) {
    if (typeof value !== 'string') {
      return null;
    }

    const trimmed = value.trim();
    return trimmed.length ? trimmed : null;
  }

  private parseStringArray(value: unknown) {
    if (value == null) {
      return undefined;
    }

    if (!Array.isArray(value)) {
      throw new BadRequestException('ساختار لیست فایل‌های انتخاب‌شده معتبر نیست.');
    }

    return value
      .filter((item): item is string => typeof item === 'string')
      .map((item) => item.trim())
      .filter(Boolean);
  }

  private parseStringRecord(value: unknown) {
    if (value == null) {
      return undefined;
    }

    if (typeof value !== 'object' || Array.isArray(value)) {
      throw new BadRequestException('ساختار توضیحات فایل‌ها معتبر نیست.');
    }

    return Object.entries(value).reduce<Record<string, string>>(
      (result, [key, currentValue]) => {
        if (typeof currentValue === 'string') {
          result[key] = currentValue;
        }
        return result;
      },
      {},
    );
  }

  @Get('guides')
  @Public()
  async guides() {
    return (
      (await this.configsService.getByKey('mini_app_guides')) ??
      DEFAULT_MINI_APP_GUIDES
    );
  }

  @Get('locations/iran')
  @Public()
  iranLocations() {
    return {
      provinces: IRAN_PROVINCES,
    };
  }

  @Get('mini-app/bootstrap')
  @Public()
  async bootstrap() {
    const [banner, form, guides, narrativeDomains, launcher] = await Promise.all([
      this.configsService.getByKey('mini_app_banner'),
      this.configsService.getByKey('mini_app_form'),
      this.guides(),
      this.configsService.getByKey('narrative_domains'),
      this.configsService.getByKey('bot_launcher'),
    ]);

    return {
      banner,
      form: form ?? DEFAULT_MINI_APP_FORM,
      guides,
      launcher,
      narrativeDomains: narrativeDomains ?? DEFAULT_NARRATIVE_DOMAINS,
      locations: this.iranLocations(),
      minEventDate: {
        jalali: MIN_EVENT_DATE_JALALI,
        gregorian: MIN_EVENT_DATE_GREGORIAN,
      },
      maxEventDate: {
        jalali: getTodayJalaliDate(),
        gregorian: getTodayDateOnly(),
      },
    };
  }

  private resolveIsSecureRequest(request: Request) {
    const forwardedProtoHeader = request.headers['x-forwarded-proto'];
    const forwardedProto = Array.isArray(forwardedProtoHeader)
      ? forwardedProtoHeader[0]
      : forwardedProtoHeader;

    return forwardedProto === 'https' || request.protocol === 'https';
  }

  private async resolveBaleUser(initData: string) {
    const botToken = this.configService.get<string>('BOT_TOKEN') ?? '';
    if (!botToken) {
      throw new BadRequestException('اعتبارسنجی کاربر مینی‌اپ انجام نشد.');
    }

    const verification = verifyBaleInitData(initData, botToken);
    if (!verification.isValid || !verification.parsed?.user) {
      throw new BadRequestException('اعتبارسنجی اطلاعات مینی‌اپ بله انجام نشد.');
    }

    const user = await this.usersService.touchFromBaleProfile({
      id: verification.parsed.user.id,
      username: verification.parsed.user.username,
      first_name: verification.parsed.user.first_name,
    });

    return {
      user,
      initDataUnsafe: verification.parsed,
    };
  }

  private async resolveDraftSessionUser(baleInitData?: string | null) {
    const initData = baleInitData?.trim();
    if (initData) {
      const baleUser = await this.resolveBaleUser(initData);
      return {
        userId: baleUser.user.id,
        sourcePlatform: 'bale-miniapp',
        initDataUnsafe: baleUser.initDataUnsafe as Record<string, unknown>,
      };
    }

    const user = await this.usersService.findOrCreatePublicContributor({
      displayName: 'کاربر مینی‌اپ',
      metadata: {
        source: 'web-miniapp-draft',
      },
    });

    return {
      userId: user.id,
      sourcePlatform: 'web-miniapp',
      initDataUnsafe: null,
    };
  }

  private async resolveUser(dto: MiniAppSubmissionDto) {
    const initData = dto.baleInitData?.trim();

    if (initData) {
      const baleUser = await this.resolveBaleUser(initData);

      if (dto.phoneNumber?.trim()) {
        await this.usersService.updatePhone(
          baleUser.user.id,
          dto.phoneNumber.trim(),
        );
      }

      return {
        userId: baleUser.user.id,
        sourcePlatform: 'bale-miniapp',
        initDataUnsafe: baleUser.initDataUnsafe,
      };
    }

    const user = await this.usersService.findOrCreatePublicContributor({
      displayName: dto.narratorName,
      phone: dto.phoneNumber ?? null,
      metadata: {
        source: 'web-miniapp',
      },
    });

    return {
      userId: user.id,
      sourcePlatform: 'web-miniapp',
      initDataUnsafe: null,
    };
  }

  private parseImageCaptions(dto: MiniAppSubmissionDto, imageCount: number) {
    if (!imageCount) {
      return [];
    }

    if (!dto.imageCaptions) {
      return Array.from({ length: imageCount }, () => '');
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(dto.imageCaptions);
    } catch {
      throw new BadRequestException('ساختار کپشن تصاویر معتبر نیست.');
    }

    if (!Array.isArray(parsed)) {
      throw new BadRequestException(
        'تعداد کپشن‌های تصاویر با تعداد فایل‌ها یکسان نیست.',
      );
    }

    return Array.from({ length: imageCount }, (_, index) =>
      String(parsed[index] ?? ''),
    );
  }

  private async normalizeVideos(videoFiles: UploadedMediaFile[]) {
    const normalized = [];

    for (const file of videoFiles) {
      let durationSeconds: number | null = null;
      try {
        durationSeconds = await getMediaDurationSeconds(
          file.originalname,
          file.buffer,
        );
      } catch {
        durationSeconds = null;
      }

      try {
        const optimized = await compressVideoBuffer({
          fileName: file.originalname,
          buffer: file.buffer,
        });

        normalized.push({
          fileName: optimized.fileName,
          mimeType: optimized.mimeType,
          buffer: optimized.buffer,
          durationSeconds,
          metadata: {
            originalName: file.originalname,
            originalMimeType: file.mimetype,
            originalSizeBytes: file.size,
            compressed: true,
          },
        });
      } catch {
        normalized.push({
          fileName: file.originalname,
          mimeType: file.mimetype,
          buffer: file.buffer,
          durationSeconds,
          metadata: {
            compressed: false,
          },
        });
      }
    }

    return normalized;
  }

  private async normalizeSingleVideo(file: UploadedMediaFile) {
    const [normalized] = await this.normalizeVideos([file]);
    return normalized;
  }

  @Post('mini-app/session')
  @Public()
  async establishMiniAppSession(
    @Body('baleInitData') baleInitData: string | undefined,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    const initData = baleInitData?.trim();
    if (!initData) {
      return { authenticated: false };
    }

    const baleUser = await this.resolveBaleUser(initData);
    const accessToken = await this.authService.issueAccessTokenForUser(
      baleUser.user.id,
    );
    setPublicSessionCookie(
      response,
      accessToken,
      this.resolveIsSecureRequest(request),
    );

    return {
      authenticated: true,
      userId: baleUser.user.id,
    };
  }

  @Post('mini-app/drafts/session')
  @Public()
  async createMiniAppDraftSession(
    @Body('baleInitData') baleInitData: string | undefined,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    const userContext = await this.resolveDraftSessionUser(baleInitData);
    const draft = await this.submissionsService.getOrCreateMiniAppDraft({
      userId: userContext.userId,
      sourcePlatform: userContext.sourcePlatform,
      initDataUnsafe: userContext.initDataUnsafe,
    });
    const accessToken = await this.authService.issueAccessTokenForUser(
      userContext.userId,
    );

    setPublicSessionCookie(
      response,
      accessToken,
      this.resolveIsSecureRequest(request),
    );

    return {
      draftId: draft.id,
      accessToken,
      mediaFiles: (draft.mediaFiles ?? [])
        .filter((mediaFile) => mediaFile.kind === 'ORIGINAL')
        .map((mediaFile) => ({
          id: mediaFile.id,
          mimeType: mediaFile.mimeType,
          originalName: mediaFile.originalName,
          sizeBytes: mediaFile.sizeBytes,
          caption: mediaFile.caption,
          durationSeconds: mediaFile.durationSeconds,
          orderIndex: mediaFile.orderIndex,
        })),
    };
  }

  @Post('mini-app/drafts/:draftId/media')
  @UseGuards(JwtAuthGuard)
  @UseInterceptors(FileInterceptor('file'))
  async uploadMiniAppDraftMedia(
    @Param('draftId') draftId: string,
    @UploadedFile() file: UploadedMediaFile | undefined,
    @Body('kind') kindRaw: string | undefined,
    @Body('source') sourceRaw: string | undefined,
    @Body('durationSeconds') durationSecondsRaw: string | undefined,
    @CurrentUser() currentUser: { id: string },
  ) {
    if (!file) {
      throw new BadRequestException('فایل انتخاب‌شده برای بارگذاری دریافت نشد.');
    }

    const kind = String(kindRaw ?? '').trim().toLowerCase();
    if (!['audio', 'image', 'video'].includes(kind)) {
      throw new BadRequestException('نوع فایل انتخاب‌شده معتبر نیست.');
    }

    const source = String(sourceRaw ?? 'uploaded').trim().toLowerCase();
    const parsedDuration =
      typeof durationSecondsRaw === 'string' && durationSecondsRaw.trim()
        ? Number(durationSecondsRaw)
        : null;
    const durationSeconds =
      parsedDuration != null && Number.isFinite(parsedDuration)
        ? parsedDuration
        : null;

    let fileName = file.originalname;
    let mimeType = file.mimetype;
    let buffer = file.buffer;
    let mediaDurationSeconds = durationSeconds;
    let metadata: Record<string, unknown> = {
      source: source === 'recorded' ? 'recorded' : 'uploaded',
      originalSizeBytes: file.size,
    };

    if (kind === 'video') {
      if (file.size > MAX_VIDEO_UPLOAD_SIZE_BYTES) {
        throw new BadRequestException('حداکثر حجم هر ویدئو 120 مگابایت است.');
      }

      const normalizedVideo = await this.normalizeSingleVideo(file);
      fileName = normalizedVideo.fileName;
      mimeType = normalizedVideo.mimeType;
      buffer = normalizedVideo.buffer;
      mediaDurationSeconds = normalizedVideo.durationSeconds ?? mediaDurationSeconds;
      metadata = {
        ...(normalizedVideo.metadata ?? {}),
        source: source === 'recorded' ? 'recorded' : 'uploaded',
      };
    }

    const mediaFile = await this.submissionsService.attachOwnedDraftMedia(
      draftId,
      currentUser.id,
      {
        fileName,
        mimeType,
        buffer,
        durationSeconds: mediaDurationSeconds,
        metadata,
      },
    );

    return {
      mediaId: mediaFile.id,
      mimeType: mediaFile.mimeType,
      originalName: mediaFile.originalName,
      sizeBytes: mediaFile.sizeBytes,
      durationSeconds: mediaFile.durationSeconds,
      orderIndex: mediaFile.orderIndex,
    };
  }

  @Delete('mini-app/drafts/:draftId/media/:mediaId')
  @UseGuards(JwtAuthGuard)
  async deleteMiniAppDraftMedia(
    @Param('draftId') draftId: string,
    @Param('mediaId') mediaId: string,
    @CurrentUser() currentUser: { id: string },
  ) {
    return this.submissionsService.removeOwnedDraftMedia(
      draftId,
      currentUser.id,
      mediaId,
    );
  }

  @Post('mini-app/drafts/:draftId/submit')
  @UseGuards(JwtAuthGuard)
  async submitMiniAppDraft(
    @Param('draftId') draftId: string,
    @Body() body: Record<string, unknown>,
    @CurrentUser() currentUser: { id: string },
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    const narratorName = this.readRequiredString(
      body.narratorName,
      'نام راوی را وارد کنید.',
      2,
    );
    const eventDateText = this.readRequiredString(
      body.eventDateText,
      'زمان وقوع حادثه یا رویداد را انتخاب کنید.',
      8,
    );
    const eventDateGregorian = this.readRequiredString(
      body.eventDateGregorian,
      'تاریخ روایت معتبر نیست.',
    );
    const province = this.readRequiredString(
      body.province,
      'استان محل وقوع حادثه یا رویداد را انتخاب کنید.',
    );
    const city = this.readRequiredString(
      body.city,
      'شهرستان محل وقوع حادثه یا رویداد را انتخاب کنید.',
    );
    const narrativeDomain = this.readRequiredString(
      body.narrativeDomain,
      'حوزه روایت را انتخاب کنید.',
    );
    const narrativeDomainOther = this.readOptionalString(
      body.narrativeDomainOther,
    );
    const textNarrative = this.readOptionalString(body.textNarrative);
    const phoneNumber = this.readOptionalString(body.phoneNumber);
    const baleInitData = this.readOptionalString(body.baleInitData);

    let sourcePlatform = 'web-miniapp';
    let initDataUnsafe: Record<string, unknown> | null = null;
    if (baleInitData) {
      const baleUser = await this.resolveBaleUser(baleInitData);
      if (baleUser.user.id !== currentUser.id) {
        throw new BadRequestException('شناسه کاربر مینی‌اپ با پیش‌نویس فعلی یکسان نیست.');
      }

      sourcePlatform = 'bale-miniapp';
      initDataUnsafe = baleUser.initDataUnsafe as Record<string, unknown>;
    }

    if (phoneNumber) {
      await this.usersService.updatePhone(currentUser.id, phoneNumber);
    }

    const submission = await this.submissionsService.finalizeMiniAppDraft({
      draftId,
      userId: currentUser.id,
      narratorName,
      province,
      city,
      narrativeDomain,
      narrativeDomainOther,
      phoneNumber,
      eventDateText,
      eventDateGregorian,
      textNarrative,
      sourcePlatform,
      initDataUnsafe,
      keepMediaIds: this.parseStringArray(body.keepMediaIds),
      imageCaptionsByMediaId: this.parseStringRecord(body.imageCaptionsByMediaId),
      mediaOrder: this.parseStringArray(body.mediaOrder),
    });

    const accessToken = await this.authService.issueAccessTokenForUser(
      currentUser.id,
    );
    setPublicSessionCookie(
      response,
      accessToken,
      this.resolveIsSecureRequest(request),
    );

    return {
      id: submission.id,
      status: submission.status,
      title: submission.title,
      trackingCode: submission.id.slice(0, 8).toUpperCase(),
    };
  }

  @Post('narratives/mini-app')
  @Public()
  @UseInterceptors(AnyFilesInterceptor())
  async createMiniAppNarrative(
    @Body() dto: MiniAppSubmissionDto,
    @UploadedFiles() files: UploadedMediaFile[] = [],
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    const recordedAudioFiles = files.filter(
      (file) => file.fieldname === 'recordedAudio',
    );
    const uploadedAudioFiles = files.filter(
      (file) => file.fieldname === 'audioFiles',
    );
    const imageFiles = files.filter((file) => file.fieldname === 'images');
    const videoFiles = files.filter((file) => file.fieldname === 'videos');

    if (videoFiles.some((file) => file.size > MAX_VIDEO_UPLOAD_SIZE_BYTES)) {
      throw new BadRequestException('حداکثر حجم هر ویدئو ۱۲۰ مگابایت است.');
    }

    const imageCaptions = this.parseImageCaptions(dto, imageFiles.length);
    const userContext = await this.resolveUser(dto);
    const normalizedVideos = await this.normalizeVideos(videoFiles);

    const submission = await this.submissionsService.createMiniAppNarrative({
      userId: userContext.userId,
      narratorName: dto.narratorName.trim(),
      province: dto.province.trim(),
      city: dto.city.trim(),
      narrativeDomain: dto.narrativeDomain.trim(),
      narrativeDomainOther: dto.narrativeDomainOther?.trim() || null,
      phoneNumber: dto.phoneNumber?.trim() || null,
      eventDateText: dto.eventDateText.trim(),
      eventDateGregorian: dto.eventDateGregorian.trim(),
      textNarrative: dto.textNarrative?.trim() || null,
      sourcePlatform: userContext.sourcePlatform,
      initDataUnsafe:
        userContext.initDataUnsafe as Record<string, unknown> | null,
      audioFiles: [
        ...recordedAudioFiles.map((file) => ({
          fileName: file.originalname,
          mimeType: file.mimetype,
          buffer: file.buffer,
          metadata: {
            source: 'recorded',
            originalSizeBytes: file.size,
          },
        })),
        ...uploadedAudioFiles.map((file) => ({
          fileName: file.originalname,
          mimeType: file.mimetype,
          buffer: file.buffer,
          metadata: {
            source: 'uploaded',
            originalSizeBytes: file.size,
          },
        })),
      ],
      imageFiles: imageFiles.map((file, index) => ({
        fileName: file.originalname,
        mimeType: file.mimetype,
        buffer: file.buffer,
        caption: imageCaptions[index],
        metadata: {
          originalSizeBytes: file.size,
        },
      })),
      videoFiles: normalizedVideos,
    });

    const accessToken = await this.authService.issueAccessTokenForUser(
      userContext.userId,
    );
    setPublicSessionCookie(
      response,
      accessToken,
      this.resolveIsSecureRequest(request),
    );

    return {
      id: submission.id,
      status: submission.status,
      title: submission.title,
      trackingCode: submission.id.slice(0, 8).toUpperCase(),
    };
  }
}
