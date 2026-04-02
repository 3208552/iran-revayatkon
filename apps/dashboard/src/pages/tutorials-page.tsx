import { useEffect, useMemo, useState } from 'react';
import { ImagePlus, LoaderCircle, Save, Upload } from 'lucide-react';
import {
  DEFAULT_MINI_APP_FORM,
  MINI_APP_FORM_FIELD_GROUPS,
} from '../constants/mini-app-form';
import { RichTextEditor } from '../components/rich-text-editor';
import { api } from '../lib/api';
import { hasPermission, useAuthStore } from '../store/auth';
import {
  PERMISSION_KEYS,
  type BotLauncherMode,
  type ConfigEntry,
  type MiniAppBanner,
  type MiniAppFormConfig,
  type MiniAppGuide,
} from '../types';

type GroupedConfigsResponse = Record<string, ConfigEntry[]>;

type LauncherConfig = {
  launchMode: BotLauncherMode;
  imageUrl: string;
  caption: string;
  messageText: string;
  buttonText: string;
  miniAppUrl: string;
};

const DEFAULT_BANNER: MiniAppBanner = {
  imageUrl: '',
  title: '',
  subtitle: '',
  description: '',
  primaryCta: '',
};

const DEFAULT_LAUNCHER: LauncherConfig = {
  launchMode: 'browser',
  imageUrl: '',
  caption: '',
  messageText: '',
  buttonText: '',
  miniAppUrl: '/',
};

const DEFAULT_NARRATIVE_DOMAINS = [
  'روایت حضور در تجمعات میدانی',
  'روایت کاروان ماشینی',
  'روایت گروه‌های کنار خیابان',
  'روایت تدارکات رزمندگان',
  'روایت ایست‌های بازرسی',
  'روایت تخریب خانه مسکونی',
  'روایت آسیب به کسب و کارها و مشاغل',
  'روایت چالش‌ در روند خدمات بشردوستانه و کمک‌های مردمی',
  'روایت شجاعت هلال احمر، آتش‌نشانی و اورژانس',
  'روایت تخریب زیستگاه‌های طبیعی یا زمین‌های کشاورزی',
  'روایت خانواده شهید',
  'روایت شهادت کودکان',
  'روایت مجروحان',
  'روایت بیمارستان',
  'روایت مراقبت از مجروحان',
  'روایت تغییر در نگرش',
  'روایت نجات',
  'روایت زندگی ادامه دارد',
  'روایت شهادت',
  'روایت زمان در میانه میدان',
  'روایت خیانت و جنایت',
  'روایت همبستگی',
  'سایر',
] as const;

function findConfig<T>(groups: GroupedConfigsResponse, key: string, fallback: T) {
  const config = Object.values(groups)
    .flat()
    .find((item) => item.key === key);

  return (config?.value as T | undefined) ?? fallback;
}

function resolvePreviewUrl(path?: string) {
  if (!path) {
    return '';
  }

  if (/^(https?:|data:|blob:|\/)/.test(path)) {
    return path;
  }

  return `/${path.replace(/^\/+/, '')}`;
}

function normalizeNarrativeDomains(value: string) {
  const domains = value
    .split(/\r?\n/)
    .map((item) => item.trim())
    .filter(Boolean);

  const uniqueDomains = Array.from(new Set(domains));
  if (!uniqueDomains.includes('سایر')) {
    uniqueDomains.push('سایر');
  }

  return uniqueDomains;
}

export function TutorialsPage() {
  const user = useAuthStore((state) => state.user);
  const canWrite = user ? hasPermission(user, PERMISSION_KEYS.CONFIGS_WRITE) : false;
  const [guides, setGuides] = useState<MiniAppGuide[]>([]);
  const [banner, setBanner] = useState<MiniAppBanner>(DEFAULT_BANNER);
  const [launcher, setLauncher] = useState<LauncherConfig>(DEFAULT_LAUNCHER);
  const [formConfig, setFormConfig] =
    useState<MiniAppFormConfig>(DEFAULT_MINI_APP_FORM);
  const [narrativeDomainsText, setNarrativeDomainsText] = useState(
    DEFAULT_NARRATIVE_DOMAINS.join('\n'),
  );
  const [saving, setSaving] = useState(false);
  const [uploadingKey, setUploadingKey] = useState<string | null>(null);

  const hasData = useMemo(
    () => guides.length > 0 && narrativeDomainsText.trim().length > 0,
    [guides.length, narrativeDomainsText],
  );

  useEffect(() => {
    const load = async () => {
      const response = await api.get<GroupedConfigsResponse>('/admin/configs');
      setGuides(findConfig<MiniAppGuide[]>(response.data, 'mini_app_guides', []));
      setBanner(findConfig<MiniAppBanner>(response.data, 'mini_app_banner', DEFAULT_BANNER));
      setLauncher(findConfig<LauncherConfig>(response.data, 'bot_launcher', DEFAULT_LAUNCHER));
      setFormConfig(
        findConfig<MiniAppFormConfig>(
          response.data,
          'mini_app_form',
          DEFAULT_MINI_APP_FORM,
        ),
      );
      setNarrativeDomainsText(
        findConfig<string[]>(
          response.data,
          'narrative_domains',
          [...DEFAULT_NARRATIVE_DOMAINS],
        ).join('\n'),
      );
    };

    void load();
  }, []);

  const save = async () => {
    setSaving(true);
    try {
      await api.put('/admin/configs', [
        {
          key: 'mini_app_guides',
          group: 'public_site',
          description: 'راهنماهای پویا برای فرم مینی اپ',
          value: guides,
        },
        {
          key: 'mini_app_banner',
          group: 'public_site',
          description: 'بنر بالای فرم مینی اپ',
          value: banner,
        },
        {
          key: 'mini_app_form',
          group: 'public_site',
          description: 'متن ها و ساختار فرم مینی اپ',
          value: formConfig,
        },
        {
          key: 'narrative_domains',
          group: 'public_site',
          description: 'حوزه های روایت قابل انتخاب در فرم مینی اپ',
          value: normalizeNarrativeDomains(narrativeDomainsText),
        },
        {
          key: 'bot_launcher',
          group: 'bot',
          description: 'پوستر و دکمه ورود به مینی اپ در بات',
          value: launcher,
        },
      ]);
    } finally {
      setSaving(false);
    }
  };

  const uploadImage = async (key: string, file?: File | null) => {
    if (!file || !canWrite) {
      return '';
    }

    setUploadingKey(key);
    try {
      const payload = new FormData();
      payload.append('file', file);
      payload.append('assetKey', key);

      const response = await api.post<{
        assetUrl: string;
      }>('/admin/configs/assets', payload);

      return response.data.assetUrl;
    } finally {
      setUploadingKey(null);
    }
  };

  return (
    <div className="page-stack">
      <section className="page-head split">
        <div>
          <div className="section-kicker">مینی اپ و لانچر بات</div>
          <h1>مدیریت کامل فرم، پوستر و دکمه ورود</h1>
          <p>
            از این صفحه می توانید پوستر مینی اپ، متن همه بخش های فرم، حوزه های
            روایت، راهنماها و لانچر تک دکمه ای بات را بدون تغییر کد ویرایش کنید.
          </p>
        </div>
        <button
          className="primary-button"
          disabled={saving || !hasData || !canWrite}
          onClick={() => void save()}
          type="button"
        >
          <Save size={16} />
          {saving ? 'در حال ذخیره...' : 'ذخیره تغییرات'}
        </button>
      </section>

      <section className="panel">
        <div className="panel-head">
          <div>
            <div className="section-kicker">بنر مینی اپ</div>
            <h2>بالای فرم عمومی</h2>
          </div>
        </div>

        <div className="two-column-form">
          <label className="field">
            <span>عنوان</span>
            <input
              disabled={!canWrite}
              value={banner.title}
              onChange={(event) =>
                setBanner((current) => ({ ...current, title: event.target.value }))
              }
            />
          </label>
          <label className="field">
            <span>زیرعنوان</span>
            <input
              disabled={!canWrite}
              value={banner.subtitle}
              onChange={(event) =>
                setBanner((current) => ({ ...current, subtitle: event.target.value }))
              }
            />
          </label>
        </div>

        <label className="field">
          <span>توضیح</span>
          <textarea
            disabled={!canWrite}
            rows={3}
            value={banner.description}
            onChange={(event) =>
              setBanner((current) => ({ ...current, description: event.target.value }))
            }
          />
        </label>

        <div className="two-column-form">
          <label className="field">
            <span>متن دکمه اصلی</span>
            <input
              disabled={!canWrite}
              value={banner.primaryCta}
              onChange={(event) =>
                setBanner((current) => ({
                  ...current,
                  primaryCta: event.target.value,
                }))
              }
            />
          </label>
          <label className="field">
            <span>آدرس تصویر</span>
            <input
              disabled={!canWrite}
              value={banner.imageUrl}
              onChange={(event) =>
                setBanner((current) => ({ ...current, imageUrl: event.target.value }))
              }
            />
          </label>
        </div>

        <label className="ghost-button upload-button">
          {uploadingKey === 'mini_app_banner' ? (
            <LoaderCircle className="spin" size={16} />
          ) : (
            <Upload size={16} />
          )}
          بارگذاری تصویر بنر
          <input
            accept="image/*"
            className="sr-only-input"
            disabled={!canWrite || uploadingKey === 'mini_app_banner'}
            onChange={async (event) => {
              const file = event.target.files?.[0] ?? null;
              const assetUrl = await uploadImage('mini_app_banner', file);
              if (assetUrl) {
                setBanner((current) => ({ ...current, imageUrl: assetUrl }));
              }
              event.target.value = '';
            }}
            type="file"
          />
        </label>

        {banner.imageUrl ? (
          <div className="image-preview-box">
            <ImagePlus size={16} />
            <img
              src={resolvePreviewUrl(banner.imageUrl)}
              alt={banner.title || 'بنر مینی اپ'}
            />
          </div>
        ) : null}
      </section>

      <section className="panel">
        <div className="panel-head">
          <div>
            <div className="section-kicker">لانچر بات</div>
            <h2>پوستر و تک دکمه ورود به مینی اپ</h2>
          </div>
        </div>

        <div className="two-column-form">
          <label className="field">
            <span>نحوه باز شدن لینک</span>
            <select
              disabled={!canWrite}
              value={launcher.launchMode}
              onChange={(event) =>
                setLauncher((current) => ({
                  ...current,
                  launchMode: event.target.value as BotLauncherMode,
                }))
              }
            >
              <option value="browser">مرورگر</option>
              <option value="miniapp">مینی‌اپ بله</option>
              <option value="auto">خودکار</option>
            </select>
          </label>
          <label className="field">
            <span>متن دکمه</span>
            <input
              disabled={!canWrite}
              value={launcher.buttonText}
              onChange={(event) =>
                setLauncher((current) => ({
                  ...current,
                  buttonText: event.target.value,
                }))
              }
            />
          </label>
          <label className="field">
            <span>آدرس مینی اپ</span>
            <input
              disabled={!canWrite}
              value={launcher.miniAppUrl}
              onChange={(event) =>
                setLauncher((current) => ({
                  ...current,
                  miniAppUrl: event.target.value,
                }))
              }
            />
          </label>
        </div>

        <label className="field">
          <span>متن پیام بات</span>
          <textarea
            disabled={!canWrite}
            rows={6}
            value={launcher.messageText}
            onChange={(event) =>
              setLauncher((current) => ({ ...current, messageText: event.target.value }))
            }
          />
        </label>

        <label className="field">
          <span>کپشن پوستر</span>
          <textarea
            disabled={!canWrite}
            rows={4}
            value={launcher.caption}
            onChange={(event) =>
              setLauncher((current) => ({ ...current, caption: event.target.value }))
            }
          />
        </label>

        <label className="field">
          <span>آدرس تصویر پوستر</span>
          <input
            disabled={!canWrite}
            value={launcher.imageUrl}
            onChange={(event) =>
              setLauncher((current) => ({ ...current, imageUrl: event.target.value }))
            }
          />
        </label>

        <div className="request-box">
          <strong>انتخاب حالت لانچر</strong>
          <p>
            اگر حالت روی مرورگر باشد، بات همیشه لینک عادی می‌فرستد و صفحه در
            مرورگر باز می‌شود. اگر حالت روی مینی‌اپ یا خودکار باشد، برای دکمه
            سبز بله آدرس نهایی باید روی HTTPS باشد؛ در غیر این صورت بات به لینک
            عادی برمی‌گردد.
          </p>
        </div>

        <label className="ghost-button upload-button">
          {uploadingKey === 'bot_launcher' ? (
            <LoaderCircle className="spin" size={16} />
          ) : (
            <Upload size={16} />
          )}
          بارگذاری پوستر بات
          <input
            accept="image/*"
            className="sr-only-input"
            disabled={!canWrite || uploadingKey === 'bot_launcher'}
            onChange={async (event) => {
              const file = event.target.files?.[0] ?? null;
              const assetUrl = await uploadImage('bot_launcher', file);
              if (assetUrl) {
                setLauncher((current) => ({ ...current, imageUrl: assetUrl }));
              }
              event.target.value = '';
            }}
            type="file"
          />
        </label>

        {launcher.imageUrl ? (
          <div className="image-preview-box">
            <ImagePlus size={16} />
            <img
              src={resolvePreviewUrl(launcher.imageUrl)}
              alt={launcher.buttonText || 'پوستر بات'}
            />
          </div>
        ) : null}
      </section>

      <section className="panel">
        <div className="panel-head">
          <div>
            <div className="section-kicker">فرم مینی اپ</div>
            <h2>متن ها و راهنماهای همه بخش های فرم</h2>
          </div>
        </div>

        <div className="config-groups">
          {MINI_APP_FORM_FIELD_GROUPS.map((group) => (
            <section className="panel" key={group.key}>
              <div className="panel-head">
                <div>
                  <div className="section-kicker">{group.title}</div>
                  <h2>{group.title}</h2>
                  <p>{group.description}</p>
                </div>
              </div>

              <div className="stack-form">
                {group.fields.map((field) => (
                  <label className="field" key={field.key}>
                    <span>{field.label}</span>
                    {field.rows && field.rows > 1 ? (
                      <textarea
                        disabled={!canWrite}
                        rows={field.rows}
                        value={formConfig[field.key]}
                        onChange={(event) =>
                          setFormConfig((current) => ({
                            ...current,
                            [field.key]: event.target.value,
                          }))
                        }
                      />
                    ) : (
                      <input
                        disabled={!canWrite}
                        value={formConfig[field.key]}
                        onChange={(event) =>
                          setFormConfig((current) => ({
                            ...current,
                            [field.key]: event.target.value,
                          }))
                        }
                      />
                    )}
                  </label>
                ))}
              </div>
            </section>
          ))}
        </div>
      </section>

      <section className="panel">
        <div className="panel-head">
          <div>
            <div className="section-kicker">حوزه های روایت</div>
            <h2>لیست گزینه های قابل انتخاب</h2>
            <p>
              هر حوزه را در یک خط بنویسید. گزینه «سایر» به صورت خودکار نگه داشته
              می شود.
            </p>
          </div>
        </div>

        <label className="field">
          <span>فهرست حوزه ها</span>
          <textarea
            disabled={!canWrite}
            rows={10}
            value={narrativeDomainsText}
            onChange={(event) => setNarrativeDomainsText(event.target.value)}
          />
        </label>
      </section>

      <div className="config-groups">
        {guides.map((guide, index) => (
          <section className="panel" key={guide.key}>
            <div className="panel-head">
              <div>
                <div className="section-kicker">{guide.key}</div>
                <h2>{guide.title}</h2>
              </div>
            </div>

            <div className="stack-form">
              <div className="two-column-form">
                <label className="field">
                  <span>عنوان</span>
                  <input
                    disabled={!canWrite}
                    value={guide.title}
                    onChange={(event) =>
                      setGuides((current) =>
                        current.map((item, itemIndex) =>
                          itemIndex === index
                            ? { ...item, title: event.target.value }
                            : item,
                        ),
                      )
                    }
                  />
                </label>
                <label className="field">
                  <span>برچسب لینک</span>
                  <input
                    disabled={!canWrite}
                    value={guide.shortLabel}
                    onChange={(event) =>
                      setGuides((current) =>
                        current.map((item, itemIndex) =>
                          itemIndex === index
                            ? { ...item, shortLabel: event.target.value }
                            : item,
                        ),
                      )
                    }
                  />
                </label>
              </div>

              <label className="field">
                <span>توضیح کوتاه</span>
                <textarea
                  disabled={!canWrite}
                  rows={3}
                  value={guide.description}
                  onChange={(event) =>
                    setGuides((current) =>
                      current.map((item, itemIndex) =>
                        itemIndex === index
                          ? { ...item, description: event.target.value }
                          : item,
                      ),
                    )
                  }
                />
              </label>

              <label className="field">
                <span>متن کامل راهنما</span>
                <RichTextEditor
                  disabled={!canWrite}
                  value={guide.contentHtml}
                  onChange={(nextValue) =>
                    setGuides((current) =>
                      current.map((item, itemIndex) =>
                        itemIndex === index
                          ? { ...item, contentHtml: nextValue }
                          : item,
                      ),
                    )
                  }
                />
              </label>
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
