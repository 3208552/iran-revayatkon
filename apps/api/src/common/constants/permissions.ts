export const PERMISSIONS = {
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
  ARCHIVE_READ: 'archive.read',
  ANALYTICS_READ: 'analytics.read',
  BOT_MANAGE: 'bot.manage',
} as const;

export const DEFAULT_PERMISSION_CATALOG = [
  {
    key: PERMISSIONS.SUBMISSIONS_READ,
    title: 'مشاهده روایت‌ها',
    description: 'مشاهده فهرست و جزئیات روایت‌های ثبت‌شده',
  },
  {
    key: PERMISSIONS.SUBMISSIONS_REVIEW,
    title: 'بررسی و ویرایش روایت',
    description: 'ویرایش متن، یادداشت کارشناسی و تغییر وضعیت روایت',
  },
  {
    key: PERMISSIONS.SUBMISSIONS_PUBLISH,
    title: 'تأیید و انتشار',
    description: 'انتشار روایت در آرشیو عمومی',
  },
  {
    key: PERMISSIONS.SUBMISSIONS_REQUEST_INFO,
    title: 'درخواست تکمیل',
    description: 'ارسال پیام تکمیل اطلاعات به کاربر از طریق بات',
  },
  {
    key: PERMISSIONS.SUBMISSIONS_EXPERT_COMMENT,
    title: 'ثبت نظر کارشناسی',
    description: 'مشاهده روایت و ثبت یادداشت تخصصی بدون تغییر وضعیت نهایی',
  },
  {
    key: PERMISSIONS.CONFIGS_READ,
    title: 'مشاهده تنظیمات',
    description: 'مشاهده پیکربندی پویای بات و سامانه',
  },
  {
    key: PERMISSIONS.CONFIGS_WRITE,
    title: 'ویرایش تنظیمات',
    description: 'تغییر پرسش‌ها، متن راهنما، دکمه‌ها و رفتار سامانه',
  },
  {
    key: PERMISSIONS.CATEGORIES_READ,
    title: 'مشاهده دسته‌بندی‌ها',
    description: 'دسترسی به فهرست دسته‌بندی‌ها',
  },
  {
    key: PERMISSIONS.CATEGORIES_WRITE,
    title: 'ویرایش دسته‌بندی‌ها',
    description: 'ایجاد و ویرایش دسته‌بندی‌ها',
  },
  {
    key: PERMISSIONS.USERS_READ,
    title: 'مشاهده کاربران و ادمین‌ها',
    description: 'مشاهده کاربران سامانه و ادمین‌ها',
  },
  {
    key: PERMISSIONS.USERS_WRITE,
    title: 'مدیریت دسترسی‌ها',
    description: 'ایجاد ادمین، تعیین نقش و تخصیص سطح دسترسی',
  },
  {
    key: PERMISSIONS.ARCHIVE_READ,
    title: 'دسترسی به آرشیو عمومی',
    description: 'مشاهده خروجی آرشیو و API عمومی',
  },
  {
    key: PERMISSIONS.ANALYTICS_READ,
    title: 'مشاهده تحلیل‌ها',
    description: 'دسترسی به آمار، امتیاز محتوا و نشانه‌های هوشمند',
  },
  {
    key: PERMISSIONS.BOT_MANAGE,
    title: 'مدیریت بازو',
    description: 'دسترسی به تنظیمات رفتاری و پیام‌های خودکار بات',
  },
];
