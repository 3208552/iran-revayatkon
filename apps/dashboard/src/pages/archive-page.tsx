import { Search } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { JalaliDatePicker } from '../components/jalali-date-picker';
import { api, buildApiPath } from '../lib/api';
import { initializeBaleMiniApp } from '../lib/bale-miniapp';
import type {
  IranProvinceWithCities,
  MiniAppBootstrapResponse,
  PublicBootstrapResponse,
  Submission,
} from '../types';
import { STATUS_LABELS } from '../types';

type ArchiveResponse = {
  items: Submission[];
  total: number;
};

const OTHER_OPTION_VALUE = '__other__';
const MIN_EVENT_DATE_GREGORIAN = '2026-02-20';

function normalizeDisplayValue(value?: string | null) {
  return (value ?? '').trim();
}

function getSubmissionTrackingCode(submission: Submission) {
  return submission.id.slice(0, 8).toUpperCase();
}

function getSubmissionDisplayTitle(submission: Submission) {
  const title = normalizeDisplayValue(submission.title);
  if (title) {
    return title;
  }

  const narrator = normalizeDisplayValue(submission.narratorName);
  if (narrator) {
    return `روایت ${narrator}`;
  }

  const domain = normalizeDisplayValue(
    submission.narrativeDomain ?? submission.narrativeDomainOther,
  );
  if (domain) {
    return `روایت ${domain}`;
  }

  return `روایت ${getSubmissionTrackingCode(submission)}`;
}

function getSubmissionLocation(submission: Submission) {
  const parts = [
    normalizeDisplayValue(submission.province),
    normalizeDisplayValue(submission.city),
  ].filter(Boolean);

  return parts.length ? parts.join(' / ') : 'موقعیت ثبت نشده';
}

function blurField(target: HTMLSelectElement | null) {
  if (!target) {
    return;
  }

  window.setTimeout(() => {
    target.blur();
  }, 0);
}

export function ArchivePage() {
  const location = useLocation();
  const isMineView = location.pathname.startsWith('/archive');
  const [bootstrap, setBootstrap] = useState<PublicBootstrapResponse | null>(null);
  const [miniAppBootstrap, setMiniAppBootstrap] =
    useState<MiniAppBootstrapResponse | null>(null);
  const [provinces, setProvinces] = useState<IranProvinceWithCities[]>([]);
  const [items, setItems] = useState<Submission[]>([]);
  const [loading, setLoading] = useState(true);
  const [mineError, setMineError] = useState('');
  const [filters, setFilters] = useState({
    search: '',
    province: '',
    provinceOther: '',
    city: '',
    cityOther: '',
    narrativeDomain: '',
    contentType: '',
    eventDateFrom: '',
    eventDateTo: '',
  });

  const today = useMemo(() => new Date().toISOString().slice(0, 10), []);
  const provinceOptions = useMemo(
    () => [
      ...provinces,
      {
        id: -1,
        name: 'سایر',
        slug: 'other',
        cities: [],
      },
    ],
    [provinces],
  );

  const availableCities = useMemo(() => {
    const selectedProvince = provinces.find(
      (province) => province.name === filters.province,
    );

    if (!selectedProvince) {
      return [];
    }

    return [
      ...selectedProvince.cities,
      {
        id: -1,
        name: 'سایر',
        slug: 'other',
      },
    ];
  }, [filters.province, provinces]);

  const isProvinceOther = filters.province === OTHER_OPTION_VALUE;
  const isCityOther = isProvinceOther || filters.city === OTHER_OPTION_VALUE;
  const effectiveProvince = isProvinceOther
    ? filters.provinceOther.trim()
    : filters.province.trim();
  const effectiveCity = isCityOther ? filters.cityOther.trim() : filters.city.trim();

  useEffect(() => {
    if (isMineView) {
      return;
    }

    const loadBootstrap = async () => {
      const [publicResponse, miniAppResponse] = await Promise.all([
        api.get<PublicBootstrapResponse>('/public/bootstrap'),
        api.get<MiniAppBootstrapResponse>('/v1/mini-app/bootstrap'),
      ]);
      setBootstrap(publicResponse.data);
      setMiniAppBootstrap(miniAppResponse.data);
      setProvinces(miniAppResponse.data.locations?.provinces ?? []);
    };

    void loadBootstrap();
  }, [isMineView]);

  useEffect(() => {
    let cancelled = false;

    const loadMine = async () => {
      if (!isMineView) {
        return;
      }

      setLoading(true);
      setMineError('');

      const baleApp = initializeBaleMiniApp();
      const initData = baleApp?.initData?.trim();
      if (initData) {
        try {
          await api.post('/v1/mini-app/session', { baleInitData: initData });
        } catch {
          // We still try to load the user archive even if session refresh fails here.
        }
      }

      try {
        const response = await api.get<Submission[]>('/v1/my-submissions');
        if (!cancelled) {
          setItems(response.data ?? []);
        }
      } catch (error) {
        if (cancelled) {
          return;
        }

        const status =
          typeof error === 'object' &&
          error &&
          'response' in error &&
          typeof (error as { response?: { status?: number } }).response?.status === 'number'
            ? (error as { response?: { status?: number } }).response?.status
            : null;

        setItems([]);
        setMineError(
          status === 401
            ? 'برای مشاهده روایت‌های خود، این بخش را از داخل مینی‌اپ بله باز کنید تا فقط روایت‌های حساب شما نمایش داده شود.'
            : 'دریافت روایت‌های شما انجام نشد. لطفاً دوباره تلاش کنید.',
        );
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    void loadMine();

    return () => {
      cancelled = true;
    };
  }, [isMineView]);

  useEffect(() => {
    let cancelled = false;

    const loadArchive = async () => {
      if (isMineView) {
        return;
      }

      setLoading(true);
      try {
        const response = await api.get<ArchiveResponse>('/archive/submissions', {
          params: {
            limit: 12,
            search: filters.search || undefined,
            province: effectiveProvince || undefined,
            city: effectiveCity || undefined,
            narrativeDomain: filters.narrativeDomain || undefined,
            contentType: filters.contentType || undefined,
            eventDateFrom: filters.eventDateFrom || undefined,
            eventDateTo: filters.eventDateTo || undefined,
          },
        });

        if (!cancelled) {
          setItems(response.data.items ?? []);
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    void loadArchive();

    return () => {
      cancelled = true;
    };
  }, [
    effectiveCity,
    effectiveProvince,
    filters.contentType,
    filters.eventDateFrom,
    filters.eventDateTo,
    filters.narrativeDomain,
    filters.search,
    isMineView,
  ]);

  if (isMineView) {
    return (
      <div className="public-page-stack">
        <section className="page-head">
          <div>
            <div className="section-kicker">روایت‌های من</div>
            <h1>آرشیو روایت‌های شما</h1>
            <p>
              در این بخش فقط روایت‌هایی که با حساب فعلی شما ثبت شده‌اند نمایش
              داده می‌شود.
            </p>
          </div>
        </section>

        {loading ? (
          <section className="panel">
            <p>در حال بارگذاری روایت‌های شما...</p>
          </section>
        ) : null}

        {!loading && mineError ? (
          <section className="panel">
            <p>{mineError}</p>
          </section>
        ) : null}

        {!loading && !mineError && !items.length ? (
          <section className="panel">
            <p>هنوز روایتی با حساب فعلی شما ثبت نشده است.</p>
          </section>
        ) : null}

        {!loading && !mineError && items.length ? (
          <section className="page-stack">
            {items.map((item, index) => (
              <Link key={item.id} className="list-card" to={`/archive/${item.id}`}>
                <div className="list-card-top submission-card-head">
                  <div className="submission-card-title-wrap">
                    <strong>{getSubmissionDisplayTitle(item)}</strong>
                    <span className="submission-card-code">
                      کد پیگیری: {getSubmissionTrackingCode(item)}
                    </span>
                  </div>
                  <span className={`status-pill status-${item.status.toLowerCase()}`}>
                    {STATUS_LABELS[item.status] ?? item.status}
                  </span>
                </div>

                <div className="submission-card-badges">
                  <span className="pill muted">روایت شما</span>
                  {index === 0 ? <span className="pill muted">آخرین ثبت شما</span> : null}
                  {item.isPublished ? (
                    <span className="pill muted">منتشرشده</span>
                  ) : (
                    <span className="pill muted">در حال بررسی</span>
                  )}
                  {item.narrativeDomain ? (
                    <span className="pill muted">{item.narrativeDomain}</span>
                  ) : null}
                </div>

                <div className="submission-card-meta-grid">
                  <div className="submission-card-meta-item">
                    <span>زمان روایت</span>
                    <strong>{item.eventDateText ?? 'ثبت نشده'}</strong>
                  </div>
                  <div className="submission-card-meta-item">
                    <span>موقعیت</span>
                    <strong>{getSubmissionLocation(item)}</strong>
                  </div>
                  <div className="submission-card-meta-item">
                    <span>وضعیت انتشار</span>
                    <strong>{item.isPublished ? 'منتشر شده' : 'منتشر نشده'}</strong>
                  </div>
                </div>

                <p>{item.summary ?? item.eventDescription ?? 'بدون توضیح'}</p>
              </Link>
            ))}
          </section>
        ) : null}
      </div>
    );
  }

  return (
    <div className="public-page-stack">
      <section className="page-head">
        <div>
          <div className="section-kicker">آرشیو دیجیتال</div>
          <h1>جست‌وجوی روایت‌های منتشرشده</h1>
          <p>
            روایت‌ها را بر اساس متن، زمان، حوزه روایت و موقعیت جغرافیایی
            جست‌وجو کنید.
          </p>
        </div>
      </section>

      <section className="filter-bar public-filter-bar">
        <label className="field">
          <span>جست‌وجو</span>
          <div className="input-with-icon">
            <Search size={16} />
            <input
              onChange={(event) =>
                setFilters((current) => ({
                  ...current,
                  search: event.target.value,
                }))
              }
              placeholder="عنوان، خلاصه، متن، راوی یا موقعیت"
              value={filters.search}
            />
          </div>
        </label>

        <label className="field">
          <span>استان</span>
          <select
            onChange={(event) => {
              setFilters((current) => ({
                ...current,
                province: event.target.value,
                provinceOther: '',
                city: '',
                cityOther: '',
              }));
              blurField(event.currentTarget);
            }}
            value={filters.province}
          >
            <option value="">همه</option>
            {provinceOptions.map((province) => (
              <option
                key={`${province.slug}-${province.id}`}
                value={province.name === 'سایر' ? OTHER_OPTION_VALUE : province.name}
              >
                {province.name}
              </option>
            ))}
          </select>
        </label>

        {isProvinceOther ? (
          <label className="field">
            <span>استان</span>
            <input
              onChange={(event) =>
                setFilters((current) => ({
                  ...current,
                  provinceOther: event.target.value,
                }))
              }
              placeholder="نام استان را بنویسید"
              value={filters.provinceOther}
            />
          </label>
        ) : (
          <label className="field">
            <span>شهر، شهرستان یا روستا</span>
            <select
              disabled={!filters.province}
              onChange={(event) => {
                setFilters((current) => ({
                  ...current,
                  city: event.target.value,
                  cityOther: '',
                }));
                blurField(event.currentTarget);
              }}
              value={filters.city}
            >
              <option value="">همه</option>
              {availableCities.map((city) => (
                <option
                  key={`${city.slug}-${city.id}`}
                  value={city.name === 'سایر' ? OTHER_OPTION_VALUE : city.name}
                >
                  {city.name}
                </option>
              ))}
            </select>
          </label>
        )}

        {isCityOther ? (
          <label className="field">
            <span>شهر، شهرستان یا روستا</span>
            <input
              onChange={(event) =>
                setFilters((current) => ({
                  ...current,
                  cityOther: event.target.value,
                }))
              }
              placeholder="نام شهر، شهرستان یا روستا را بنویسید"
              value={filters.cityOther}
            />
          </label>
        ) : null}

        <label className="field">
          <span>حوزه روایت</span>
          <select
            onChange={(event) => {
              setFilters((current) => ({
                ...current,
                narrativeDomain: event.target.value,
              }));
              blurField(event.currentTarget);
            }}
            value={filters.narrativeDomain}
          >
            <option value="">همه</option>
            {(miniAppBootstrap?.narrativeDomains ?? []).map((domain) => (
              <option key={domain} value={domain}>
                {domain}
              </option>
            ))}
          </select>
        </label>

        <label className="field">
          <span>نوع محتوا</span>
          <select
            onChange={(event) => {
              setFilters((current) => ({
                ...current,
                contentType: event.target.value,
              }));
              blurField(event.currentTarget);
            }}
            value={filters.contentType}
          >
            <option value="">همه</option>
            <option value="TEXT">متن</option>
            <option value="VOICE">صوت</option>
            <option value="VIDEO">ویدئو</option>
            <option value="IMAGE">تصویر</option>
            <option value="MIXED">چندرسانه‌ای</option>
          </select>
        </label>

        <label className="field">
          <span>از زمان رخداد</span>
          <JalaliDatePicker
            maxDate={filters.eventDateTo || today}
            minDate={MIN_EVENT_DATE_GREGORIAN}
            onChange={({ gregorian }) =>
              setFilters((current) => ({
                ...current,
                eventDateFrom: gregorian,
                eventDateTo:
                  current.eventDateTo && current.eventDateTo < gregorian
                    ? gregorian
                    : current.eventDateTo,
              }))
            }
            value={filters.eventDateFrom}
          />
        </label>

        <label className="field">
          <span>تا زمان رخداد</span>
          <JalaliDatePicker
            maxDate={today}
            minDate={filters.eventDateFrom || MIN_EVENT_DATE_GREGORIAN}
            onChange={({ gregorian }) =>
              setFilters((current) => ({
                ...current,
                eventDateTo: gregorian,
              }))
            }
            value={filters.eventDateTo}
          />
        </label>
      </section>

      <section className="public-archive-grid">
        {loading ? (
          <article className="panel">
            <p>در حال بارگذاری آرشیو...</p>
          </article>
        ) : null}

        {!loading && !items.length ? (
          <article className="panel">
            <p>برای این فیلترها هنوز روایتی منتشر نشده است.</p>
          </article>
        ) : null}

        {items.map((item) => {
          const media = item.mediaFiles?.find(
            (mediaFile) =>
              mediaFile.kind === 'ORIGINAL' && mediaFile.mimeType.startsWith('image/'),
          );
          const categoryTitle = item.category?.title ?? 'بدون دسته';

          return (
            <Link key={item.id} className="public-story-card" to={`/stories/${item.id}`}>
              {media?.mimeType?.startsWith('image/') ? (
                <img
                  alt={item.title ?? 'روایت تصویری'}
                  className="public-card-image"
                  src={buildApiPath(`/archive/submissions/${item.id}/media/${media.id}`)}
                />
              ) : null}
              <div className="button-row wrap">
                <span className="pill muted">{categoryTitle}</span>
                <span className="pill muted">{item.province ?? 'بدون استان'}</span>
                <span className="pill muted">{item.city ?? 'بدون موقعیت'}</span>
                {item.narrativeDomain ? (
                  <span className="pill muted">{item.narrativeDomain}</span>
                ) : null}
              </div>
              <strong>{item.title ?? 'روایت بدون عنوان'}</strong>
              <p>{item.summary ?? item.eventDescription ?? 'بدون توضیح'}</p>
            </Link>
          );
        })}
      </section>

      <section className="panel">
        <div className="panel-head">
          <div>
            <div className="section-kicker">محورها</div>
            <h2>دسته‌های موضوعی عمومی</h2>
          </div>
        </div>
        <div className="public-category-list">
          {(bootstrap?.categories ?? []).map((item) => (
            <div key={item.slug} className="public-category-chip">
              <strong>{item.title}</strong>
              <span>{item.description}</span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
