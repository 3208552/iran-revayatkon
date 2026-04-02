import { FileAudio, FileText, Image, Video } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { api, buildApiPath } from '../lib/api';
import { initializeBaleMiniApp } from '../lib/bale-miniapp';
import { isAudioMimeType, isImageMimeType, isVideoMimeType } from '../lib/media';
import type { MediaFile, Submission } from '../types';
import { STATUS_LABELS } from '../types';

const contentTypeLabels: Record<string, string> = {
  TEXT: 'متن',
  VOICE: 'صوت',
  VIDEO: 'ویدئو',
  IMAGE: 'تصویر',
  MIXED: 'ترکیبی',
};

function getSubmissionTrackingCode(submission: Submission) {
  return submission.id.slice(0, 8).toUpperCase();
}

function MediaPreview({
  submissionId,
  media,
  mediaBasePath,
}: {
  submissionId: string;
  media: MediaFile;
  mediaBasePath: string;
}) {
  const source = buildApiPath(`${mediaBasePath}/${submissionId}/media/${media.id}`);

  if (isImageMimeType(media.mimeType)) {
    return <img alt={media.originalName ?? 'media'} className="media-image" src={source} />;
  }

  if (isAudioMimeType(media.mimeType)) {
    return (
      <audio className="media-player" controls preload="metadata" src={source} />
    );
  }

  if (isVideoMimeType(media.mimeType)) {
    return (
      <video
        className="media-player"
        controls
        playsInline
        preload="metadata"
        src={source}
      />
    );
  }

  return (
    <a className="ghost-button media-link" href={source} rel="noreferrer" target="_blank">
      دانلود فایل
    </a>
  );
}

export function ArchiveDetailPage() {
  const { id } = useParams<{ id: string }>();
  const location = useLocation();
  const isMineView = location.pathname.startsWith('/archive/');
  const [submission, setSubmission] = useState<Submission | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      if (!id) {
        return;
      }

      setLoading(true);
      setLoadError('');

      try {
        if (isMineView) {
          const baleApp = initializeBaleMiniApp();
          const initData = baleApp?.initData?.trim();
          if (initData) {
            try {
              await api.post('/v1/mini-app/session', { baleInitData: initData });
            } catch {
              // If refreshing the session fails, the protected detail request below
              // still decides whether the user can access the record.
            }
          }
        }

        const response = await api.get<Submission>(
          isMineView ? `/v1/my-submissions/${id}` : `/archive/submissions/${id}`,
        );

        if (!cancelled) {
          setSubmission(response.data);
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

        setSubmission(null);
        setLoadError(
          isMineView
            ? status === 401
              ? 'برای دیدن این روایت باید از داخل مینی‌اپ بله وارد آرشیو روایت‌های خود شوید.'
              : 'روایت موردنظر در آرشیو شما پیدا نشد.'
            : 'روایت موردنظر پیدا نشد.',
        );
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    void load();

    return () => {
      cancelled = true;
    };
  }, [id, isMineView]);

  const originalMedia = submission?.mediaFiles?.filter((item) => item.kind === 'ORIGINAL') ?? [];
  const mediaBasePath = isMineView ? '/v1/my-submissions' : '/archive/submissions';
  const backLink = isMineView ? '/archive' : '/stories';
  const contentIcon =
    submission?.contentType === 'VOICE'
      ? FileAudio
      : submission?.contentType === 'VIDEO'
        ? Video
        : submission?.contentType === 'IMAGE'
          ? Image
          : FileText;
  const ContentIcon = contentIcon;
  const detailTitle = useMemo(() => {
    if (!submission) {
      return '';
    }

    return submission.title?.trim() || `روایت ${getSubmissionTrackingCode(submission)}`;
  }, [submission]);

  return (
    <div className="public-page-stack">
      <Link className="ghost-button public-back-link" to={backLink}>
        بازگشت
      </Link>

      {loading ? (
        <section className="panel">
          <p>در حال بارگذاری روایت...</p>
        </section>
      ) : null}

      {!loading && loadError ? (
        <section className="panel">
          <p>{loadError}</p>
        </section>
      ) : null}

      {submission ? (
        <>
          <section className="page-head split">
            <div>
              <div className="section-kicker">
                {isMineView ? 'روایت شما' : 'روایت منتشرشده'}
              </div>
              <h1>{detailTitle}</h1>
              <p>{submission.summary ?? submission.eventDescription ?? 'بدون توضیح'}</p>
            </div>
            <div className="public-detail-badges">
              <span className="pill muted">
                <ContentIcon size={14} />
                {contentTypeLabels[submission.contentType] ?? submission.contentType}
              </span>
              {isMineView ? (
                <span className={`status-pill status-${submission.status.toLowerCase()}`}>
                  {STATUS_LABELS[submission.status] ?? submission.status}
                </span>
              ) : null}
              {isMineView ? (
                <span className="pill muted">
                  کد پیگیری: {getSubmissionTrackingCode(submission)}
                </span>
              ) : null}
              <span className="pill muted">{submission.city ?? 'مکان نامشخص'}</span>
              <span className="pill muted">
                {submission.category?.title ?? 'بدون دسته'}
              </span>
            </div>
          </section>

          <section className="review-grid">
            <article className="panel">
              <div className="panel-head">
                <div>
                  <div className="section-kicker">جزئیات روایت</div>
                  <h2>متن و اطلاعات محتوایی</h2>
                </div>
              </div>

              <div className="public-detail-stack">
                <div className="request-box">
                  <strong>زمان رویداد</strong>
                  <p>{submission.eventDateText ?? 'ثبت نشده'}</p>
                </div>
                <div className="request-box">
                  <strong>موقعیت جغرافیایی</strong>
                  <p>{submission.city ?? 'ثبت نشده'}</p>
                </div>
                {isMineView ? (
                  <div className="request-box">
                    <strong>وضعیت بررسی</strong>
                    <p>{STATUS_LABELS[submission.status] ?? submission.status}</p>
                  </div>
                ) : null}
                {submission.reviewNotes ? (
                  <div className="request-box">
                    <strong>یادداشت کارشناسان</strong>
                    <p>{submission.reviewNotes}</p>
                  </div>
                ) : null}
                {submission.expertComment ? (
                  <div className="request-box">
                    <strong>نظر تخصصی</strong>
                    <p>{submission.expertComment}</p>
                  </div>
                ) : null}
                {submission.contentText ? (
                  <div className="request-box">
                    <strong>متن روایت</strong>
                    <p>{submission.contentText}</p>
                  </div>
                ) : null}
                {submission.transcriptionText ? (
                  <div className="request-box">
                    <strong>رونویسی رسانه</strong>
                    <p>{submission.transcriptionText}</p>
                  </div>
                ) : null}
              </div>
            </article>

            <article className="panel">
              <div className="panel-head">
                <div>
                  <div className="section-kicker">رسانه‌ها</div>
                  <h2>فایل‌های مرتبط با روایت</h2>
                </div>
              </div>

              <div className="media-gallery">
                {originalMedia.length ? (
                  originalMedia.map((media) => (
                    <div className="media-card" key={media.id}>
                      <MediaPreview
                        media={media}
                        mediaBasePath={mediaBasePath}
                        submissionId={submission.id}
                      />
                    </div>
                  ))
                ) : (
                  <div className="empty-panel">
                    <p>برای این روایت رسانه‌ای ثبت نشده است.</p>
                  </div>
                )}
              </div>
            </article>
          </section>
        </>
      ) : null}
    </div>
  );
}
