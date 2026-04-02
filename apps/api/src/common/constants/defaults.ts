import { SubmissionContentType, UserRole } from '../enums/app.enums';
import { DEFAULT_PERMISSION_CATALOG, PERMISSIONS } from './permissions';

export const DEFAULT_NARRATIVE_DOMAINS = [
  'حضور در تجمعات میدانی',
  'کاروان ماشینی',
  'گروه‌های کنار خیابان',
  'تدارکات رزمندگان',
  'ایست‌های بازرسی',
  'تخریب خانه مسکونی',
  'آسیب به کسب و کارها و مشاغل',
  'چالش‌ در روند خدمات بشردوستانه و کمک‌های مردمی',
  'شجاعت هلال احمر، آتش‌نشانی و اورژانس',
  'تخریب زیستگاه‌های طبیعی یا زمین‌های کشاورزی',
  'خانواده شهید',
  'شهادت کودکان',
  'مجروحان',
  'بیمارستان',
  'مراقبت از مجروحان',
  'تغییر در نگرش',
  'نجات',
  'زندگی ادامه دارد',
  'شهادت',
  'زمان در میانه میدان',
  'خیانت و جنایت',
  'همبستگی',
  'سایر',
] as const;

export const DEFAULT_MINI_APP_GUIDES = [
  {
    key: 'audio',
    title: 'راهنمای ثبت صدا',
    shortLabel: 'راهنمای ثبت صدا',
    description: 'پیش از ضبط، محیط آرام و میکروفون روشن را بررسی کنید.',
    contentHtml:
      '<p>روایت صوتی را در محیطی آرام ضبط کنید. در آغاز نام یا نام مستعار، زمان و محل رخداد را بگویید و سپس روایت را پیوسته و روشن تعریف کنید.</p><ul><li>گوشی را نزدیک دهان نگه دارید.</li><li>از قطع و وصل شدن صدا جلوگیری کنید.</li><li>اگر نام افراد حساس است از نام مستعار استفاده کنید.</li></ul>',
  },
  {
    key: 'image',
    title: 'راهنمای ثبت عکس',
    shortLabel: 'راهنمای ثبت عکس',
    description: 'در صورت تمایل برای هر عکس توضیح کوتاهی بنویسید.',
    contentHtml:
      '<p>برای هر تصویر در صورت نیاز توضیح، زمان، مکان یا جزئیات مهم صحنه را بنویسید.</p><ul><li>عکس‌های واضح و بدون لرزش انتخاب کنید.</li><li>ترتیب تصاویر را بر اساس روایت حفظ کنید.</li><li>اگر جزئیاتی در عکس دیده نمی‌شود، آن را در توضیح بنویسید.</li></ul>',
  },
  {
    key: 'video',
    title: 'راهنمای ضبط ویدئو',
    shortLabel: 'راهنمای ضبط ویدئو',
    description: 'ویدئو را با تصویر پایدار ثبت کنید؛ نسخه فشرده آن روی سرور ساخته می‌شود.',
    contentHtml:
      '<p>ویدئو را افقی یا عمودی اما با تصویر پایدار ثبت کنید و پیش از شروع، موضوع روایت را مشخص کنید.</p><ul><li>ویدئو باید بیش از ۵ ثانیه باشد.</li><li>در ابتدا زمان و محل رخداد را بگویید.</li><li>از جابه‌جایی سریع دوربین خودداری کنید.</li></ul>',
  },
  {
    key: 'text',
    title: 'راهنمای نگارش روایت',
    shortLabel: 'راهنمای نگارش روایت',
    description: 'روایت مکتوب اگر نوشته شود، با حداقل ۵ کلمه قابل ثبت است.',
    contentHtml:
      '<p>روایت را با زمان، مکان و اصل ماجرا آغاز کنید و سپس رخداد، احساسات و پیامدها را بنویسید.</p><ul><li>از جمله‌های روشن و خوانا استفاده کنید.</li><li>نام‌ها، نشانی‌ها و جزئیات مهم را تا حد امکان دقیق بنویسید.</li><li>اگر بخشی را با قطعیت نمی‌دانید، آن را صریح مشخص کنید.</li></ul>',
  },
] as const;

export const DEFAULT_MINI_APP_FORM = {
  pageKicker: '',
  pageTitle: 'روایت خود را ثبت کنید',
  pageDescription: '',
  narratorNameLabel: 'نام راوی',
  narratorNamePlaceholder: 'نام خود را بنویسید',
  eventDateLabel: 'زمان وقوع حادثه یا رویداد',
  provinceLabel: 'استان محل وقوع حادثه یا رویداد',
  provincePlaceholder: 'استان را انتخاب کنید',
  provinceOtherPlaceholder: 'نام استان را بنویسید',
  cityLabel: 'شهرستان محل وقوع حادثه یا رویداد',
  cityPlaceholder: 'شهرستان را انتخاب کنید',
  cityOtherPlaceholder: 'نام شهرستان را بنویسید',
  narrativeDomainLabel: 'حوزه روایت',
  narrativeDomainOtherPlaceholder: 'حوزه را بنویسید',
  contentBundleTitle: 'نوع محتوا',
  contentBundleDescription:
    'شما برای ثبت روایت خود میتوانید فقط متن، فقط فایل صوتی، فقط تصویر، فقط ویدئو و یا هر ترکیبی از آنها را ارسال نمایید.',
  contentBundleRuleTitle: '',
  contentBundleRuleDescription: '',
  audioTitle: 'ارسال روایت صوتی',
  audioDescription: '',
  audioRecordButton: 'شروع ضبط',
  audioStopButton: 'پایان ضبط',
  audioUploadButton: 'افزودن',
  imageTitle: 'ارسال روایت تصویری',
  imageDescription: '',
  imageGalleryButton: 'انتخاب از گالری',
  imageCameraButton: 'گرفتن تصویر',
  imageCaptionPlaceholder: 'توضیح این تصویر را در صورت تمایل بنویسید.',
  videoTitle: 'ارسال روایت ویدئویی',
  videoDescription: '',
  videoGalleryButton: 'انتخاب از گالری',
  videoCameraButton: 'گرفتن ویدئو',
  textTitle: 'ارسال روایت متنی',
  textDescription: '',
  textPlaceholder: 'روایت خود را بنویسید.',
  phoneTitle: 'شماره موبایل',
  phoneDescription:
    'اگر می‌خواهید روایت با نام شما منتشر شود یا بازخوردی از کارشناسان ما بگیرید شماره تماس خود را وارد نمایید',
  phoneRequestButton: 'دریافت از بله',
  phonePlaceholder: '09xxxxxxxxx',
  submitButtonText: 'ثبت روایت',
} as const;

export const DEFAULT_CATEGORIES = [
  {
    title: 'پشتیبانی مردمی',
    slug: 'popular-support',
    description: 'نقش مردم در پشتیبانی، کمک‌رسانی و همراهی در جنگ',
    icon: 'Shield',
    color: '#345c3c',
    order: 1,
  },
  {
    title: 'جبهه‌ها',
    slug: 'frontline',
    description: 'روایت‌های مستقیم از خطوط نبرد و میدان',
    icon: 'Flag',
    color: '#7b2020',
    order: 2,
  },
  {
    title: 'شهرها',
    slug: 'cities',
    description: 'روایت زندگی، مقاومت و پشتیبانی شهری',
    icon: 'Landmark',
    color: '#92784f',
    order: 3,
  },
  {
    title: 'نقش زنان',
    slug: 'women-role',
    description: 'حضور، پشتیبانی و ایستادگی زنان',
    icon: 'Medal',
    color: '#7a4d63',
    order: 4,
  },
  {
    title: 'ایست و بازرسی',
    slug: 'checkpoints',
    description: 'روایت‌های مربوط به کنترل‌های شهری و ایستگاه‌ها',
    icon: 'Target',
    color: '#485a73',
    order: 5,
  },
  {
    title: 'خاطرات شخصی',
    slug: 'personal-memories',
    description: 'خاطرات فردی و تجربه‌های نزدیک و شخصی',
    icon: 'ScrollText',
    color: '#4f3f2c',
    order: 6,
  },
] as const;

export const DEFAULT_DYNAMIC_CONFIGS = [
  {
    key: 'story_questions',
    group: 'bot',
    description: 'پرسش‌های مرحله‌ای ثبت روایت',
    value: [
      {
        key: 'eventDateText',
        label: 'مرحله ۱: زمان وقوع رویداد را ثبت کنید.',
      },
      {
        key: 'city',
        label: 'مرحله ۲: موقعیت جغرافیایی را به‌صورت استان / شهر / منطقه یا محله بنویسید.',
      },
    ],
  },
  {
    key: 'interview_targets',
    group: 'bot',
    description: 'افراد پیشنهادی برای مصاحبه',
    value: ['رزمندگان', 'خانواده‌ها', 'پشتیبانان مردمی', 'شاهدان محلی'],
  },
  {
    key: 'allowed_file_types',
    group: 'bot',
    description: 'انواع محتوای قابل دریافت',
    value: [
      SubmissionContentType.TEXT,
      SubmissionContentType.VOICE,
      SubmissionContentType.VIDEO,
      SubmissionContentType.IMAGE,
    ],
  },
  {
    key: 'submission_cooldown_seconds',
    group: 'bot',
    description: 'حداقل فاصله زمانی بین دو ثبت جدید برای هر کاربر',
    value: 30,
  },
  {
    key: 'welcome_text',
    group: 'bot',
    description: 'متن خوش‌آمدگویی بات',
    value:
      'به سامانه مردمی روایت جنگ خوش آمدید. از منوی زیر ثبت روایت، آموزش‌ها، روایت‌های من و سایر بخش‌ها را انتخاب کنید.',
  },
  {
    key: 'thank_you_text',
    group: 'bot',
    description: 'متن تشکر پس از ثبت روایت',
    value:
      'روایت شما با موفقیت ثبت شد و برای بررسی کارشناسی در صف بررسی قرار گرفت. در صورت نیاز، کارشناسان از طریق سامانه با شما ارتباط می‌گیرند.',
  },
  {
    key: 'help_text',
    group: 'bot',
    description: 'متن آموزش ثبت روایت',
    value:
      'برای ثبت روایت، یکی از گزینه‌های منو را انتخاب کنید. در مرحله اول زمان وقوع رویداد، در مرحله دوم موقعیت جغرافیایی و در مرحله سوم متن، صوت، تصویر یا ویدیوی روایت را ارسال می‌کنید.',
  },
  {
    key: 'about_project',
    group: 'bot',
    description: 'متن درباره سامانه',
    value:
      'این سامانه برای جمع‌آوری روایت‌های مردمی از تجربه ایرانیان در جنگ طراحی شده است تا آرشیوی جست‌وجوپذیر برای پژوهشگران، مستندسازان و عموم مردم شکل بگیرد.',
  },
  {
    key: 'system_messages',
    group: 'bot',
    description: 'پیام‌های سیستمی قابل ویرایش',
    value: {
      pending_review: 'روایت شما در انتظار بررسی کارشناسی است.',
      needs_info: 'روایت شما نیاز به تکمیل دارد.',
      approved: 'روایت شما تأیید شد.',
    },
  },
  {
    key: 'tutorials',
    group: 'bot',
    description: 'چهار آموزش قابل ویرایش برای ثبت روایت',
    value: [
      {
        key: 'voice',
        title: 'آموزش ثبت روایت صوتی',
        description: 'صدا را در محیطی آرام و با وضوح مناسب ضبط کنید.',
        guideText:
          'زمان و مکان را بگویید و سپس خاطره را پیوسته و واضح تعریف کنید.',
        imageUrl: '',
      },
      {
        key: 'video',
        title: 'آموزش ثبت روایت ویدیویی',
        description: 'ویدیو را با نور کافی و تصویر ثابت ضبط کنید.',
        guideText:
          'در ابتدای ویدیو زمان و مکان را بگویید و سپس روایت را شرح دهید.',
        imageUrl: '',
      },
      {
        key: 'text',
        title: 'آموزش ثبت روایت مکتوب',
        description: 'روایت متنی را کوتاه اما دقیق و خوانا بنویسید.',
        guideText:
          'نام افراد، زمان، مکان و جزئیات مهم را در متن وارد کنید.',
        imageUrl: '',
      },
      {
        key: 'image',
        title: 'آموزش ثبت روایت تصویری',
        description: 'تصویر واضح و با کیفیت مناسب ارسال کنید.',
        guideText:
          'در توضیح تصویر، زمان، مکان و افراد یا صحنه را معرفی کنید.',
        imageUrl: '',
      },
    ],
  },
  {
    key: 'button_labels',
    group: 'bot',
    description: 'برچسب دکمه‌های اصلی بات',
    value: {
      submit: 'ثبت روایت',
      voice: 'ارسال صوت',
      video: 'ارسال ویدیو',
      text: 'ارسال متن',
      image: 'ارسال تصویر',
      mine: 'روایت‌های من',
      help: 'آموزش ثبت روایت',
      about: 'درباره ما',
    },
  },
  {
    key: 'bot_entry_mode',
    group: 'bot',
    description: 'حالت فعلی بازو؛ فقط مینی‌اپ یا جریان قدیمی',
    value: 'miniapp-only',
  },
  {
    key: 'bot_launcher',
    group: 'bot',
    description: 'تنظیمات پوستر و دکمه ورود به مینی‌اپ',
    value: {
      launchMode: 'browser',
      imageUrl: '/miniapp-banner.jpg?v=20260329-3',
      caption:
        'روایت خود را در مینی‌اپ ایران روایت کن ثبت کنید. متن، صدا، عکس و ویدئو همگی در یک فرم واحد دریافت می‌شوند.',
      messageText: 'جهت ثبت روایت کلیک کنید',
      buttonText: 'جهت ثبت روایت کلیک کنید',
      miniAppUrl: '/',
    },
  },
  {
    key: 'mini_app_guides',
    group: 'public_site',
    description: 'راهنماهای پویا برای فرم مینی‌اپ',
    value: DEFAULT_MINI_APP_GUIDES,
  },
  {
    key: 'mini_app_form',
    group: 'public_site',
    description: 'تنظیمات متنی و ساختار فرم مینی اپ',
    value: DEFAULT_MINI_APP_FORM,
  },
  {
    key: 'narrative_domains',
    group: 'public_site',
    description: 'حوزه‌های روایت قابل انتخاب در فرم مینی‌اپ',
    value: DEFAULT_NARRATIVE_DOMAINS,
  },
  {
    key: 'mini_app_banner',
    group: 'public_site',
    description: 'بنر و متن معرفی فرم مینی‌اپ',
    value: {
      imageUrl: '/miniapp-banner.jpg?v=20260329-3',
      title: 'ایران را روایت کن',
      subtitle: 'متن | صدا | عکس | ویدئو',
      description:
        'روایت‌های مردم ایران از زخم‌هایی که بر این سرزمین نشست و از دل‌هایی که کنار هم ایستاد.',
      primaryCta: 'ثبت روایت',
    },
  },
  {
    key: 'public_branding',
    group: 'public_site',
    description: 'تنظیمات برند برای سایت کاربری آینده',
    value: {
      title: 'سامانه مردمی روایت جنگ',
      subtitle: 'ثبت روایت از طریق بازو یا سایت',
      primaryCta: 'ثبت روایت',
    },
  },
  {
    key: 'public_categories',
    group: 'public_site',
    description: 'دسته‌بندی‌های قابل نمایش در سایت عمومی',
    value: DEFAULT_CATEGORIES.map((item) => ({
      title: item.title,
      slug: item.slug,
      description: item.description,
    })),
  },
  {
    key: 'permission_catalog',
    group: 'dashboard',
    description: 'فهرست سطوح دسترسی قابل تخصیص',
    value: DEFAULT_PERMISSION_CATALOG,
  },
  {
    key: 'default_admin_permissions',
    group: 'dashboard',
    description: 'دسترسی‌های پیش‌فرض ادمین محتوا',
    value: [
      PERMISSIONS.SUBMISSIONS_READ,
      PERMISSIONS.SUBMISSIONS_REVIEW,
      PERMISSIONS.SUBMISSIONS_PUBLISH,
      PERMISSIONS.SUBMISSIONS_REQUEST_INFO,
      PERMISSIONS.CATEGORIES_READ,
      PERMISSIONS.CONFIGS_WRITE,
      PERMISSIONS.CONFIGS_READ,
      PERMISSIONS.ARCHIVE_READ,
      PERMISSIONS.ANALYTICS_READ,
    ],
  },
  {
    key: 'review_expert_permissions',
    group: 'dashboard',
    description: 'دسترسی‌های پیش‌فرض کارشناس بررسی',
    value: [
      PERMISSIONS.SUBMISSIONS_READ,
      PERMISSIONS.SUBMISSIONS_EXPERT_COMMENT,
    ],
  },
  {
    key: 'default_roles',
    group: 'dashboard',
    description: 'نقش‌های پایه سامانه',
    value: [UserRole.USER, UserRole.ADMIN, UserRole.SUPER_ADMIN],
  },
];
