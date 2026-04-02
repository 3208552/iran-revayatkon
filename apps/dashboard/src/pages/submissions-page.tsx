import { useDeferredValue, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  FileWarning,
  MessageSquareQuote,
  Save,
  ShieldAlert,
  XCircle,
} from 'lucide-react';
import { JalaliDatePicker } from '../components/jalali-date-picker';
import { api } from '../lib/api';
import { useAuthenticatedMediaBlob } from '../lib/authenticated-media';
import { isAudioMimeType, isImageMimeType, isVideoMimeType } from '../lib/media';
import { formatJalaliDateTime } from '../lib/persian';
import { hasPermission, useAuthStore } from '../store/auth';
import {
  CONTENT_TYPE_LABELS,
  PERMISSION_KEYS,
  STATUS_LABELS,
  type Category,
  type IranProvinceWithCities,
  type MiniAppBootstrapResponse,
  type MediaFile,
  type Submission,
} from '../types';

const MIN_EVENT_DATE_GREGORIAN = '2026-02-20';

type SubmissionListResponse = {
  items: Submission[];
  total: number;
  page: number;
  limit: number;
};

type SubmissionEditState = {
  title: string;
  summary: string;
  contentText: string;
  reviewNotes: string;
  expertComment: string;
  categoryId: string;
  status: string;
  requestInfoMessage: string;
};

const initialEditState: SubmissionEditState = {
  title: '',
  summary: '',
  contentText: '',
  reviewNotes: '',
  expertComment: '',
  categoryId: '',
  status: '',
  requestInfoMessage: '',
};

function buildMediaUrl(submissionId: string, mediaId: string) {
  return `/admin/submissions/${submissionId}/media/${mediaId}`;
}

function MediaPreview({
  submission,
  mediaFile,
}: {
  submission: Submission;
  mediaFile: MediaFile;
}) {
  const mediaPath = buildMediaUrl(submission.id, mediaFile.id);
  const { blobUrl, isLoading, hasError } = useAuthenticatedMediaBlob(mediaPath);

  if (isLoading) {
    return <p>در حال بارگذاری فایل...</p>;
  }

  if (hasError || !blobUrl) {
    return <div className="error-box">بارگذاری فایل انجام نشد.</div>;
  }

  const downloadLink = (
    <a
      href={blobUrl}
      download={mediaFile.originalName ?? 'media.bin'}
      className="ghost-button media-link"
    >
      دانلود فایل
    </a>
  );

  if (isAudioMimeType(mediaFile.mimeType)) {
    return (
      <>
        <audio controls preload="metadata" src={blobUrl} className="media-player" />
        {downloadLink}
      </>
    );
  }

  if (isVideoMimeType(mediaFile.mimeType)) {
    return (
      <>
        <video
          className="media-player"
          controls
          playsInline
          preload="metadata"
          src={blobUrl}
        />
        {downloadLink}
      </>
    );
  }

  if (isImageMimeType(mediaFile.mimeType)) {
    return (
      <>
        <img
          src={blobUrl}
          alt={mediaFile.originalName ?? 'submission'}
          className="media-image"
        />
        {downloadLink}
      </>
    );
  }

  return downloadLink;
}

const DISPLAY_VALUE_MAP: Record<string, string> = {
  Tehran: 'تهران',
  'qa-domain': 'حوزه آزمایشی',
  'Live Test Domain': 'حوزه آزمایشی',
};

function normalizeDisplayValue(value?: string | null) {
  const trimmed = value?.trim();
  if (!trimmed) {
    return '';
  }

  const mapped = DISPLAY_VALUE_MAP[trimmed];
  if (mapped) {
    return mapped;
  }

  if (/^[?\s]+$/.test(trimmed) || /�/.test(trimmed)) {
    return '';
  }

  if ((trimmed.match(/\?/g) ?? []).length >= 3) {
    return '';
  }

  return trimmed;
}

function getSubmissionNarrator(submission: Submission) {
  const narrator = normalizeDisplayValue(
    submission.narratorName ?? submission.user?.displayName ?? '',
  );

  if (!narrator) {
    return 'راوی ثبت نشده';
  }

  if (/^(qa_|live-|test[-_]|live-browser-check)/i.test(narrator)) {
    return 'راوی آزمایشی';
  }

  return narrator;
}

function getSubmissionDomain(submission: Submission) {
  const domain = normalizeDisplayValue(
    submission.narrativeDomain ?? submission.narrativeDomainOther ?? '',
  );
  return domain || 'حوزه روایت ثبت نشده';
}

function getSubmissionLocation(submission: Submission) {
  const parts = [
    normalizeDisplayValue(submission.province),
    normalizeDisplayValue(submission.city),
  ].filter(Boolean);

  return parts.length ? parts.join(' / ') : 'موقعیت ثبت نشده';
}

function getSubmissionEventDate(submission: Submission) {
  return submission.eventDateText || formatJalaliDateTime(submission.createdAt);
}

function getSubmissionTrackingCode(submission: Submission) {
  return submission.id.slice(0, 8).toUpperCase();
}

function getSubmissionDisplayTitle(submission: Submission) {
  const rawTitle = normalizeDisplayValue(submission.title);
  const narrator = getSubmissionNarrator(submission);
  const domain = getSubmissionDomain(submission);
  const isAsciiTitle = rawTitle ? /^[\x20-\x7E]+$/.test(rawTitle) : false;

  if (
    rawTitle &&
    !/^narrator:/i.test(rawTitle) &&
    !(isAsciiTitle && narrator === 'راوی آزمایشی') &&
    !/^(qa_|live-|test[-_]|live-browser-check)/i.test(rawTitle)
  ) {
    return rawTitle;
  }

  if (narrator !== 'راوی آزمایشی' && narrator !== 'راوی ثبت نشده') {
    return `روایت ${narrator}`;
  }

  if (domain !== 'حوزه روایت ثبت نشده' && domain !== 'حوزه آزمایشی') {
    return domain;
  }

  return `روایت ${getSubmissionTrackingCode(submission)}`;
}

export function SubmissionsPage() {
  const user = useAuthStore((state) => state.user);
  const canReview = useMemo(
    () => (user ? hasPermission(user, PERMISSION_KEYS.SUBMISSIONS_REVIEW) : false),
    [user],
  );
  const canPublish = useMemo(
    () => (user ? hasPermission(user, PERMISSION_KEYS.SUBMISSIONS_PUBLISH) : false),
    [user],
  );
  const canRequestInfo = useMemo(
    () => (user ? hasPermission(user, PERMISSION_KEYS.SUBMISSIONS_REQUEST_INFO) : false),
    [user],
  );
  const canExpertComment = useMemo(
    () =>
      (user ? hasPermission(user, PERMISSION_KEYS.SUBMISSIONS_EXPERT_COMMENT) : false),
    [user],
  );

  const [categories, setCategories] = useState<Category[]>([]);
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [selectedSubmission, setSelectedSubmission] = useState<Submission | null>(null);
  const [editState, setEditState] = useState<SubmissionEditState>(initialEditState);
  const [provinces, setProvinces] = useState<IranProvinceWithCities[]>([]);
  const [narrativeDomains, setNarrativeDomains] = useState<string[]>([]);
  const [filters, setFilters] = useState({
    search: '',
    status: '',
    contentType: '',
    categoryId: '',
    province: '',
    city: '',
    narrativeDomain: '',
    eventDateFrom: '',
    eventDateTo: '',
  });
  const deferredSearch = useDeferredValue(filters.search);
  const [loading, setLoading] = useState(true);
  const today = useMemo(() => new Date().toISOString().slice(0, 10), []);
  const availableCities = useMemo(() => {
    const selectedProvince = provinces.find((province) => province.name === filters.province);
    return selectedProvince?.cities ?? [];
  }, [filters.province, provinces]);

  const hydrateEditState = (submission: Submission) => {
    setEditState({
      title: submission.title ?? '',
      summary: submission.summary ?? '',
      contentText: submission.contentText ?? submission.transcriptionText ?? '',
      reviewNotes: submission.reviewNotes ?? '',
      expertComment: submission.expertComment ?? '',
      categoryId: submission.category?.id ?? '',
      status: submission.status,
      requestInfoMessage: submission.reviewNotes ?? '',
    });
  };

  const loadSubmissionDetail = async (submissionId: string) => {
    const response = await api.get<Submission>(`/admin/submissions/${submissionId}`);
    setSelectedSubmission(response.data);
    hydrateEditState(response.data);
  };

  const resetFilters = () => {
    setFilters({
      search: '',
      status: '',
      contentType: '',
      categoryId: '',
      province: '',
      city: '',
      narrativeDomain: '',
      eventDateFrom: '',
      eventDateTo: '',
    });
  };

  const loadData = async () => {
    setLoading(true);
    try {
      const [categoriesResult, submissionsResult] = await Promise.allSettled([
        api.get<Category[]>('/admin/categories'),
        api.get<SubmissionListResponse>('/admin/submissions', {
          params: {
            ...filters,
            search: deferredSearch,
          },
        }),
      ]);

      if (categoriesResult.status === 'fulfilled') {
        setCategories(categoriesResult.value.data);
      } else {
        setCategories([]);
      }

      if (submissionsResult.status !== 'fulfilled') {
        throw submissionsResult.reason;
      }

      setSubmissions(submissionsResult.value.data.items);

      if (selectedSubmission) {
        const refreshed = submissionsResult.value.data.items.find(
          (item) => item.id === selectedSubmission.id,
        );
        if (refreshed) {
          await loadSubmissionDetail(refreshed.id);
        } else {
          setSelectedSubmission(null);
          setEditState(initialEditState);
        }
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void Promise.all([
      api.get<{ provinces: IranProvinceWithCities[] }>('/v1/locations/iran'),
      api.get<MiniAppBootstrapResponse>('/v1/mini-app/bootstrap'),
    ]).then(([locationsResponse, bootstrapResponse]) => {
      setProvinces(locationsResponse.data.provinces);
      setNarrativeDomains(bootstrapResponse.data.narrativeDomains ?? []);
    }).catch(() => {
      setProvinces([]);
      setNarrativeDomains([]);
    });
  }, []);

  useEffect(() => {
    void loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    deferredSearch,
    filters.status,
    filters.contentType,
    filters.categoryId,
    filters.province,
    filters.city,
    filters.narrativeDomain,
    filters.eventDateFrom,
    filters.eventDateTo,
  ]);

  const saveSubmission = async () => {
    if (!selectedSubmission) {
      return;
    }

    await api.patch(`/admin/submissions/${selectedSubmission.id}`, {
      title: editState.title,
      summary: editState.summary,
      contentText: editState.contentText,
      reviewNotes: editState.reviewNotes,
      expertComment: editState.expertComment,
      categoryId: editState.categoryId || null,
      status: editState.status,
    });
    await loadData();
  };

  const saveExpertComment = async () => {
    if (!selectedSubmission || !editState.expertComment.trim()) {
      return;
    }

    await api.post(`/admin/submissions/${selectedSubmission.id}/expert-comment`, {
      expertComment: editState.expertComment,
    });
    await loadData();
  };

  const approveSubmission = async () => {
    if (!selectedSubmission) {
      return;
    }
    await api.post(`/admin/submissions/${selectedSubmission.id}/approve`, {
      reviewNotes: editState.reviewNotes,
    });
    await loadData();
  };

  const rejectSubmission = async () => {
    if (!selectedSubmission) {
      return;
    }
    await api.post(`/admin/submissions/${selectedSubmission.id}/reject`, {
      reviewNotes: editState.reviewNotes,
    });
    await loadData();
  };

  const requestInfo = async () => {
    if (!selectedSubmission || !editState.requestInfoMessage.trim()) {
      return;
    }
    await api.post(`/admin/submissions/${selectedSubmission.id}/request-info`, {
      message: editState.requestInfoMessage,
    });
    await loadData();
  };

  return (
    <div className="page-stack">
      <section className="page-head">
        <div>
          <div className="section-kicker">روایت‌ها</div>
          <h1>مدیریت روایت‌های مینی‌اپ</h1>
          <p>
            در این بخش فیلدهای جدید راوی، استان، شهر، حوزه روایت، رسانه‌ها و
            یادداشت‌های تخصصی را می‌بینید و بر اساس نقش خود روایت‌ها را بررسی
            می‌کنید.
          </p>
        </div>
      </section>

      <section className="filter-bar submissions-filter-bar">
        <label className="field compact">
          <span>جست‌وجو</span>
          <input
            value={filters.search}
            onChange={(event) =>
              setFilters((current) => ({ ...current, search: event.target.value }))
            }
            placeholder="عنوان، متن، راوی یا موقعیت"
          />
        </label>

        <label className="field compact">
          <span>استان</span>
          <select
            value={filters.province}
            onChange={(event) =>
              setFilters((current) => ({
                ...current,
                province: event.target.value,
                city: '',
              }))
            }
          >
            <option value="">همه</option>
            {provinces.map((province) => (
              <option key={`${province.slug}-${province.id}`} value={province.name}>
                {province.name}
              </option>
            ))}
          </select>
        </label>

        <label className="field compact">
          <span>شهر یا روستا</span>
          <select
            disabled={!filters.province}
            value={filters.city}
            onChange={(event) =>
              setFilters((current) => ({ ...current, city: event.target.value }))
            }
          >
            <option value="">همه</option>
            {availableCities.map((city) => (
              <option key={`${city.slug}-${city.id}`} value={city.name}>
                {city.name}
              </option>
            ))}
          </select>
        </label>

        <label className="field compact">
          <span>حوزه روایت</span>
          <select
            value={filters.narrativeDomain}
            onChange={(event) =>
              setFilters((current) => ({
                ...current,
                narrativeDomain: event.target.value,
              }))
            }
          >
            <option value="">همه</option>
            {narrativeDomains.map((domain) => (
              <option key={domain} value={domain}>
                {domain}
              </option>
            ))}
          </select>
        </label>

        <label className="field compact">
          <span>وضعیت</span>
          <select
            value={filters.status}
            onChange={(event) =>
              setFilters((current) => ({ ...current, status: event.target.value }))
            }
          >
            <option value="">همه</option>
            {Object.entries(STATUS_LABELS).map(([key, value]) => (
              <option key={key} value={key}>
                {value}
              </option>
            ))}
          </select>
        </label>

        <label className="field compact">
          <span>نوع محتوا</span>
          <select
            value={filters.contentType}
            onChange={(event) =>
              setFilters((current) => ({ ...current, contentType: event.target.value }))
            }
          >
            <option value="">همه</option>
            {Object.entries(CONTENT_TYPE_LABELS).map(([key, value]) => (
              <option key={key} value={key}>
                {value}
              </option>
            ))}
          </select>
        </label>

        <label className="field compact">
          <span>دسته‌بندی</span>
          <select
            value={filters.categoryId}
            onChange={(event) =>
              setFilters((current) => ({ ...current, categoryId: event.target.value }))
            }
          >
            <option value="">همه</option>
            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.title}
              </option>
            ))}
          </select>
        </label>

        <label className="field compact">
          <span>از تاریخ رخداد</span>
          <JalaliDatePicker
            maxDate={filters.eventDateTo || today}
            minDate={MIN_EVENT_DATE_GREGORIAN}
            onChange={({ gregorian }) =>
              setFilters((current) => ({
                ...current,
                eventDateFrom: gregorian,
              }))
            }
            value={filters.eventDateFrom}
          />
        </label>

        <label className="field compact">
          <span>تا تاریخ رخداد</span>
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

        <div className="field compact filter-reset-box">
          <span>بازنشانی</span>
          <button className="ghost-button" onClick={resetFilters} type="button">
            پاک کردن همه فیلترها
          </button>
        </div>
      </section>

      <section className="review-grid">
        <article className="panel submission-list">
          <div className="panel-head">
            <div>
              <div className="section-kicker">فهرست روایت‌ها</div>
              <h2>
                {loading
                  ? 'در حال بارگذاری...'
                  : `${submissions.length.toLocaleString('fa-IR')} روایت`}
              </h2>
            </div>
          </div>

          <div className="list-stack">
            {submissions.map((submission) => (
              <button
                key={submission.id}
                className={`list-card${selectedSubmission?.id === submission.id ? ' active' : ''}`}
                onClick={() => {
                  void loadSubmissionDetail(submission.id);
                }}
                type="button"
              >
                <div className="list-card-top submission-card-head">
                  <div className="submission-card-title-wrap">
                    <strong>{getSubmissionDisplayTitle(submission)}</strong>
                    <span className="submission-card-code">
                      کد پیگیری: {getSubmissionTrackingCode(submission)}
                    </span>
                  </div>
                  <span className={`status-pill status-${submission.status.toLowerCase()}`}>
                    {STATUS_LABELS[submission.status] ?? submission.status}
                  </span>
                </div>

                <div className="submission-card-badges">
                  <span className="pill muted">
                    {CONTENT_TYPE_LABELS[submission.contentType] ?? submission.contentType}
                  </span>
                  <span className="pill muted">{getSubmissionDomain(submission)}</span>
                </div>

                <div className="submission-card-meta-grid">
                  <div className="submission-card-meta-item">
                    <span>راوی</span>
                    <strong>{getSubmissionNarrator(submission)}</strong>
                  </div>
                  <div className="submission-card-meta-item">
                    <span>موقعیت</span>
                    <strong>{getSubmissionLocation(submission)}</strong>
                  </div>
                  <div className="submission-card-meta-item">
                    <span>تاریخ رخداد</span>
                    <strong>{getSubmissionEventDate(submission)}</strong>
                  </div>
                </div>
              </button>
            ))}
          </div>
        </article>

        <article className="panel detail-panel">
          {selectedSubmission ? (
            <>
              <div className="panel-head">
                <div>
                  <div className="section-kicker">جزئیات روایت</div>
                  <h2>{getSubmissionDisplayTitle(selectedSubmission)}</h2>
                </div>
              </div>

              <div className="detail-meta wrap-row">
                <div className="pill muted">
                  {CONTENT_TYPE_LABELS[selectedSubmission.contentType] ??
                    selectedSubmission.contentType}
                </div>
                <div className="pill muted">
                  {STATUS_LABELS[selectedSubmission.status] ?? selectedSubmission.status}
                </div>
                {selectedSubmission.narrativeDomain ? (
                  <div className="pill muted">{selectedSubmission.narrativeDomain}</div>
                ) : null}
                {selectedSubmission.category?.title ? (
                  <div className="pill muted">{selectedSubmission.category.title}</div>
                ) : null}
              </div>

              <div className="two-column-form">
                <label className="field">
                  <span>راوی</span>
                  <input
                    value={
                      selectedSubmission.narratorName ??
                      selectedSubmission.user?.displayName ??
                      ''
                    }
                    readOnly
                  />
                </label>
                <label className="field">
                  <span>شماره تماس</span>
                  <input value={selectedSubmission.phoneNumber ?? ''} readOnly />
                </label>
                <label className="field">
                  <span>استان</span>
                  <input value={selectedSubmission.province ?? ''} readOnly />
                </label>
                <label className="field">
                  <span>شهر / روستا</span>
                  <input value={selectedSubmission.city ?? ''} readOnly />
                </label>
                <label className="field">
                  <span>تاریخ رخداد</span>
                  <input value={selectedSubmission.eventDateText ?? ''} readOnly />
                </label>
                <label className="field">
                  <span>وضعیت</span>
                  <select
                    disabled={!canReview}
                    value={editState.status}
                    onChange={(event) =>
                      setEditState((current) => ({
                        ...current,
                        status: event.target.value,
                      }))
                    }
                  >
                    {Object.entries(STATUS_LABELS).map(([key, value]) => (
                      <option key={key} value={key}>
                        {value}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="two-column-form">
                <label className="field">
                  <span>عنوان</span>
                  <input
                    disabled={!canReview}
                    value={editState.title}
                    onChange={(event) =>
                      setEditState((current) => ({
                        ...current,
                        title: event.target.value,
                      }))
                    }
                  />
                </label>
                <label className="field">
                  <span>دسته‌بندی</span>
                  <select
                    disabled={!canReview}
                    value={editState.categoryId}
                    onChange={(event) =>
                      setEditState((current) => ({
                        ...current,
                        categoryId: event.target.value,
                      }))
                    }
                  >
                    <option value="">بدون دسته‌بندی</option>
                    {categories.map((category) => (
                      <option key={category.id} value={category.id}>
                        {category.title}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <label className="field">
                <span>خلاصه</span>
                <textarea
                  disabled={!canReview}
                  rows={4}
                  value={editState.summary}
                  onChange={(event) =>
                    setEditState((current) => ({
                      ...current,
                      summary: event.target.value,
                    }))
                  }
                />
              </label>

              <label className="field">
                <span>متن روایت</span>
                <textarea
                  disabled={!canReview}
                  rows={8}
                  value={editState.contentText}
                  onChange={(event) =>
                    setEditState((current) => ({
                      ...current,
                      contentText: event.target.value,
                    }))
                  }
                />
              </label>

              {selectedSubmission.mediaFiles?.length ? (
                <div className="media-gallery">
                  {[...(selectedSubmission.mediaFiles ?? [])]
                    .sort((left, right) => (left.orderIndex ?? 0) - (right.orderIndex ?? 0))
                    .map((mediaFile) => (
                      <div className="media-card" key={mediaFile.id}>
                        <strong>{mediaFile.originalName ?? 'رسانه'}</strong>
                        <MediaPreview submission={selectedSubmission} mediaFile={mediaFile} />
                        {mediaFile.caption ? (
                          <p className="media-caption">{mediaFile.caption}</p>
                        ) : null}
                        {mediaFile.durationSeconds ? (
                          <small>
                            مدت: {mediaFile.durationSeconds.toLocaleString('fa-IR', {
                              maximumFractionDigits: 0,
                            })}{' '}
                            ثانیه
                          </small>
                        ) : null}
                      </div>
                    ))}
                </div>
              ) : (
                <div className="empty-panel">
                  <p>برای این روایت هنوز فایل رسانه‌ای ثبت نشده است.</p>
                </div>
              )}

              {selectedSubmission.suggestions ? (
                <div className="insight-box">
                  <ShieldAlert size={18} />
                  <div>
                    <strong>پیشنهاد هوشمند برای بهبود روایت</strong>
                    <p>{selectedSubmission.suggestions}</p>
                  </div>
                </div>
              ) : null}

              <label className="field">
                <span>یادداشت مدیر محتوا</span>
                <textarea
                  disabled={!canReview}
                  rows={4}
                  value={editState.reviewNotes}
                  onChange={(event) =>
                    setEditState((current) => ({
                      ...current,
                      reviewNotes: event.target.value,
                    }))
                  }
                />
              </label>

              <label className="field">
                <span>نظر کارشناسی</span>
                <textarea
                  disabled={!canExpertComment && !canReview}
                  rows={4}
                  value={editState.expertComment}
                  onChange={(event) =>
                    setEditState((current) => ({
                      ...current,
                      expertComment: event.target.value,
                    }))
                  }
                />
              </label>

              <div className="button-row wrap">
                {canReview ? (
                  <button className="primary-button" onClick={saveSubmission} type="button">
                    <Save size={16} />
                    ذخیره تغییرات
                  </button>
                ) : null}
                {!canReview && canExpertComment ? (
                  <button className="ghost-button" onClick={saveExpertComment} type="button">
                    <MessageSquareQuote size={16} />
                    ثبت نظر کارشناسی
                  </button>
                ) : null}
                {canPublish ? (
                  <button className="success-button" onClick={approveSubmission} type="button">
                    <CheckCircle2 size={16} />
                    تایید و انتشار
                  </button>
                ) : null}
                {canReview ? (
                  <button className="danger-button" onClick={rejectSubmission} type="button">
                    <XCircle size={16} />
                    رد روایت
                  </button>
                ) : null}
              </div>

              {canRequestInfo ? (
                <div className="request-box">
                  <label className="field">
                    <span>پیام درخواست تکمیل اطلاعات</span>
                    <textarea
                      rows={3}
                      value={editState.requestInfoMessage}
                      onChange={(event) =>
                        setEditState((current) => ({
                          ...current,
                          requestInfoMessage: event.target.value,
                        }))
                      }
                    />
                  </label>
                  <button className="warning-button" onClick={requestInfo} type="button">
                    <FileWarning size={16} />
                    درخواست تکمیل
                  </button>
                </div>
              ) : null}
            </>
          ) : (
            <div className="empty-panel">
              <strong>روایتی انتخاب نشده است</strong>
              <p>از ستون فهرست، یک مورد را برای مشاهده و بررسی انتخاب کنید.</p>
            </div>
          )}
        </article>
      </section>
    </div>
  );
}
