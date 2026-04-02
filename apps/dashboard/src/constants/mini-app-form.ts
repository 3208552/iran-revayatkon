import type { MiniAppFormConfig } from '../types';

type MiniAppFormField = {
  key: keyof MiniAppFormConfig;
  label: string;
  rows?: number;
};

type MiniAppFormFieldGroup = {
  key: string;
  title: string;
  description: string;
  fields: MiniAppFormField[];
};

export const DEFAULT_MINI_APP_FORM: MiniAppFormConfig = {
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
  audioRecordButton: 'ضبط صدا',
  audioStopButton: 'پایان ضبط',
  audioUploadButton: 'افزودن',
  imageTitle: 'ارسال روایت تصویری',
  imageDescription: '',
  imageGalleryButton: 'انتخاب از گالری',
  imageCameraButton: 'گرفتن تصویر',
  imageCaptionPlaceholder: 'توضیح این تصویر را در صورت تمایل بنویسید',
  videoTitle: 'ارسال روایت ویدئویی',
  videoDescription: '',
  videoGalleryButton: 'انتخاب از گالری',
  videoCameraButton: 'گرفتن ویدئو',
  textTitle: 'ارسال روایت متنی',
  textDescription: '',
  textPlaceholder: 'روایت خود را بنویسید',
  phoneTitle: 'شماره موبایل',
  phoneDescription:
    'اگر می‌خواهید روایت با نام شما منتشر شود یا بازخوردی از کارشناسان ما بگیرید شماره تماس خود را وارد نمایید',
  phoneRequestButton: 'دریافت از بله',
  phonePlaceholder: '09xxxxxxxxx',
  submitButtonText: 'ثبت روایت',
};

export const MINI_APP_FORM_FIELD_GROUPS: MiniAppFormFieldGroup[] = [
  {
    key: 'intro',
    title: 'معرفی و اطلاعات پایه',
    description: 'تیترها و برچسب‌های بخش بالای فرم را در این قسمت ویرایش کنید.',
    fields: [
      { key: 'pageKicker', label: 'برچسب بالای فرم' },
      { key: 'pageTitle', label: 'عنوان فرم' },
      { key: 'pageDescription', label: 'توضیح فرم', rows: 3 },
      { key: 'narratorNameLabel', label: 'عنوان نام راوی' },
      { key: 'narratorNamePlaceholder', label: 'متن راهنمای نام راوی', rows: 2 },
      { key: 'eventDateLabel', label: 'عنوان زمان رخداد', rows: 2 },
      { key: 'provinceLabel', label: 'عنوان استان', rows: 2 },
      { key: 'provincePlaceholder', label: 'متن انتخاب استان' },
      { key: 'cityLabel', label: 'عنوان شهرستان', rows: 2 },
      { key: 'cityPlaceholder', label: 'متن انتخاب شهرستان' },
      { key: 'narrativeDomainLabel', label: 'عنوان حوزه روایت' },
      {
        key: 'narrativeDomainOtherPlaceholder',
        label: 'متن حوزه سایر',
        rows: 2,
      },
    ],
  },
  {
    key: 'bundle',
    title: 'نوع محتوا',
    description: 'متن معرفی بخش محتوا و توضیح کلی ثبت روایت را اینجا مدیریت کنید.',
    fields: [
      { key: 'contentBundleTitle', label: 'عنوان بخش محتوا' },
      {
        key: 'contentBundleDescription',
        label: 'توضیح کلی ثبت محتوا',
        rows: 3,
      },
      { key: 'contentBundleRuleTitle', label: 'عنوان باکس قانون محتوا' },
      {
        key: 'contentBundleRuleDescription',
        label: 'توضیح باکس قانون محتوا',
        rows: 3,
      },
    ],
  },
  {
    key: 'media',
    title: 'رسانه‌ها',
    description: 'تیترها و متن دکمه‌های صوت، تصویر و ویدئو را تنظیم کنید.',
    fields: [
      { key: 'audioTitle', label: 'عنوان روایت صوتی' },
      { key: 'audioDescription', label: 'توضیح روایت صوتی', rows: 3 },
      { key: 'audioRecordButton', label: 'دکمه ضبط صدا' },
      { key: 'audioStopButton', label: 'دکمه پایان ضبط' },
      { key: 'audioUploadButton', label: 'دکمه افزودن فایل صوتی' },
      { key: 'imageTitle', label: 'عنوان روایت تصویری' },
      { key: 'imageDescription', label: 'توضیح روایت تصویری', rows: 3 },
      { key: 'imageGalleryButton', label: 'گزینه گالری تصویر' },
      { key: 'imageCameraButton', label: 'گزینه گرفتن تصویر' },
      {
        key: 'imageCaptionPlaceholder',
        label: 'راهنمای توضیح تصویر',
        rows: 3,
      },
      { key: 'videoTitle', label: 'عنوان روایت ویدئویی' },
      { key: 'videoDescription', label: 'توضیح روایت ویدئویی', rows: 3 },
      { key: 'videoGalleryButton', label: 'گزینه گالری ویدئو' },
      { key: 'videoCameraButton', label: 'گزینه گرفتن ویدئو' },
    ],
  },
  {
    key: 'text-phone',
    title: 'متن و اطلاعات تماس',
    description: 'تنظیمات بخش روایت متنی، شماره تماس و دکمه نهایی ثبت.',
    fields: [
      { key: 'textTitle', label: 'عنوان روایت متنی' },
      { key: 'textDescription', label: 'توضیح روایت متنی', rows: 3 },
      { key: 'textPlaceholder', label: 'متن راهنمای روایت متنی', rows: 3 },
      { key: 'phoneTitle', label: 'عنوان شماره موبایل' },
      { key: 'phoneDescription', label: 'توضیح شماره موبایل', rows: 3 },
      { key: 'phoneRequestButton', label: 'دکمه دریافت از بله' },
      { key: 'phonePlaceholder', label: 'راهنمای فیلد موبایل' },
      { key: 'submitButtonText', label: 'متن دکمه ثبت روایت' },
    ],
  },
];
