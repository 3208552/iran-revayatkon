export const PERMISSION_KEYS = {
  SUBMISSIONS_READ: 'submissions.read',
  SUBMISSIONS_REVIEW: 'submissions.review',
  SUBMISSIONS_PUBLISH: 'submissions.publish',
  SUBMISSIONS_REQUEST_INFO: 'submissions.request_info',
  SUBMISSIONS_EXPERT_COMMENT: 'submissions.expert_comment',
  CONFIGS_READ: 'configs.read',
  CONFIGS_WRITE: 'configs.write',
  CATEGORIES_READ: 'categories.read',
  CATEGORIES_WRITE: 'categories.write',
  USERS_READ: 'users.read',
  USERS_WRITE: 'users.write',
  ANALYTICS_READ: 'analytics.read',
  BOT_MANAGE: 'bot.manage',
} as const;

export type SessionUser = {
  id: string;
  login: string;
  displayName: string;
  role: 'USER' | 'ADMIN' | 'SUPER_ADMIN';
  permissions: string[];
  isActive?: boolean;
  baleUserId?: string | null;
  username?: string | null;
  phone?: string | null;
  createdAt?: string;
  submissionsCount?: number;
};

export type Category = {
  id: string;
  title: string;
  slug: string;
  description: string | null;
  icon: string | null;
  color: string | null;
  order: number;
  isActive: boolean;
};

export type ConfigEntry = {
  id: string;
  key: string;
  group: string;
  description: string | null;
  value: unknown;
};

export type MediaFile = {
  id: string;
  kind: string;
  mimeType: string;
  originalName: string | null;
  storagePath: string;
  sizeBytes: number;
  caption?: string | null;
  durationSeconds?: number | null;
  orderIndex?: number;
  metadata?: Record<string, unknown> | null;
};

export type Submission = {
  id: string;
  contentType: string;
  status: string;
  isPublished?: boolean;
  narratorName: string | null;
  province: string | null;
  city: string | null;
  narrativeDomain: string | null;
  narrativeDomainOther: string | null;
  phoneNumber: string | null;
  subjectPerson: string | null;
  eventDateText: string | null;
  eventDateGregorian?: string | null;
  registrationDate?: string | null;
  sourcePlatform?: string | null;
  interviewTarget: string | null;
  personRole: string | null;
  eventDescription: string | null;
  contentText: string | null;
  transcriptionText: string | null;
  title: string | null;
  summary: string | null;
  keywords: string[] | null;
  reviewNotes: string | null;
  expertComment?: string | null;
  qualityScore: number | null;
  duplicateScore: number | null;
  suggestions: string | null;
  createdAt: string;
  submittedAt?: string | null;
  publishedAt?: string | null;
  user?: {
    id: string;
    displayName: string | null;
    baleUserId: string | null;
  };
  reviewer?: {
    id: string;
    displayName: string | null;
  } | null;
  category?: Category | null;
  mediaFiles?: MediaFile[];
};

export type PermissionCatalogEntry = {
  key: string;
  title: string;
  description: string;
};

export type TutorialItem = {
  key: string;
  title: string;
  description: string;
  guideText: string;
  imageUrl: string;
};

export type MiniAppGuide = {
  key: string;
  title: string;
  shortLabel: string;
  description: string;
  contentHtml: string;
};

export type MiniAppBanner = {
  imageUrl: string;
  title: string;
  subtitle: string;
  description: string;
  primaryCta: string;
};

export type BotLauncherMode = 'browser' | 'miniapp' | 'auto';

export type MiniAppFormConfig = {
  pageKicker: string;
  pageTitle: string;
  pageDescription: string;
  narratorNameLabel: string;
  narratorNamePlaceholder: string;
  eventDateLabel: string;
  provinceLabel: string;
  provincePlaceholder: string;
  provinceOtherPlaceholder: string;
  cityLabel: string;
  cityPlaceholder: string;
  cityOtherPlaceholder: string;
  narrativeDomainLabel: string;
  narrativeDomainOtherPlaceholder: string;
  contentBundleTitle: string;
  contentBundleDescription: string;
  contentBundleRuleTitle: string;
  contentBundleRuleDescription: string;
  audioTitle: string;
  audioDescription: string;
  audioRecordButton: string;
  audioStopButton: string;
  audioUploadButton: string;
  imageTitle: string;
  imageDescription: string;
  imageGalleryButton: string;
  imageCameraButton: string;
  imageCaptionPlaceholder: string;
  videoTitle: string;
  videoDescription: string;
  videoGalleryButton: string;
  videoCameraButton: string;
  textTitle: string;
  textDescription: string;
  textPlaceholder: string;
  phoneTitle: string;
  phoneDescription: string;
  phoneRequestButton: string;
  phonePlaceholder: string;
  submitButtonText: string;
};

export type PublicCategory = {
  title: string;
  slug: string;
  description: string;
};

export type PublicBranding = {
  title?: string;
  subtitle?: string;
  primaryCta?: string;
};

export type PublicBootstrapResponse = {
  tutorials: TutorialItem[];
  categories: PublicCategory[];
  aboutText: string;
  welcomeText: string;
  branding: PublicBranding;
};

export type IranLocationOption = {
  id: number;
  name: string;
  slug: string;
};

export type IranProvinceWithCities = IranLocationOption & {
  cities: IranLocationOption[];
};

export type MiniAppBootstrapResponse = {
  banner: MiniAppBanner;
  form: MiniAppFormConfig;
  guides: MiniAppGuide[];
  launcher?: {
    launchMode?: BotLauncherMode;
    imageUrl?: string;
    caption?: string;
    messageText?: string;
    buttonText?: string;
    miniAppUrl?: string;
  };
  narrativeDomains: string[];
  locations?: {
    provinces: IranProvinceWithCities[];
  };
  minEventDate: {
    jalali: string;
    gregorian: string;
  };
  maxEventDate: {
    jalali: string;
    gregorian: string;
  };
};

export type AnalyticsResponse = {
  usersCount: number;
  participantsCount: number;
  totalSubmissions: number;
  approvedSubmissions: number;
  pendingSubmissions: number;
  dateRange: {
    from: string | null;
    to: string | null;
  };
  byContentType: Array<{
    contentType: string;
    count: number;
  }>;
  dailySubmissions: Array<{
    day: string;
    count: number;
  }>;
  topParticipants: Array<{
    userId: string;
    displayName: string;
    count: number;
  }>;
};

export const STATUS_LABELS: Record<string, string> = {
  DRAFT: 'پیش‌نویس',
  PENDING_REVIEW: 'در انتظار بررسی',
  IN_REVIEW: 'در حال بررسی',
  NEEDS_INFO: 'نیاز به تکمیل',
  APPROVED: 'تأیید شده',
  REJECTED: 'رد شده',
  CANCELED: 'لغو شده',
};

export const ROLE_LABELS: Record<string, string> = {
  USER: 'کاربر',
  ADMIN: 'ادمین محتوا',
  SUPER_ADMIN: 'سوپر ادمین',
};

export const CONTENT_TYPE_LABELS: Record<string, string> = {
  TEXT: 'متن',
  VOICE: 'صوت',
  VIDEO: 'ویدیو',
  IMAGE: 'تصویر',
  MIXED: 'چندرسانه‌ای',
};
