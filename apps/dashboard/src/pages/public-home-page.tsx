import { FileAudio, FileText, Image, Video } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, buildApiPath, resolveAssetUrl } from '../lib/api';
import type { PublicBootstrapResponse, Submission } from '../types';

type ArchiveResponse = {
  items: Submission[];
  total: number;
};

const contentTypeIcons = {
  TEXT: FileText,
  VOICE: FileAudio,
  VIDEO: Video,
  IMAGE: Image,
} as const;

export function PublicHomePage() {
  const [bootstrap, setBootstrap] = useState<PublicBootstrapResponse | null>(null);
  const [latestItems, setLatestItems] = useState<Submission[]>([]);

  useEffect(() => {
    const load = async () => {
      const [bootstrapResponse, archiveResponse] = await Promise.all([
        api.get<PublicBootstrapResponse>('/public/bootstrap'),
        api.get<ArchiveResponse>('/archive/submissions', {
          params: { limit: 3 },
        }),
      ]);

      setBootstrap(bootstrapResponse.data);
      setLatestItems(archiveResponse.data.items ?? []);
    };

    void load();
  }, []);

  const branding = bootstrap?.branding ?? {};

  return (
    <div className="public-page-stack">
      <section className="public-hero">
        <div className="section-kicker">آرشیو مردمی</div>
        <h1>{branding.title ?? 'سامانه مردمی روایت جنگ'}</h1>
        <p>
          {branding.subtitle ??
            'ثبت روایت از طریق بازوی بله یا فرم وب، بررسی تخصصی، پردازش هوشمند و انتشار در آرشیو قابل جست‌وجو.'}
        </p>

        <div className="public-hero-actions">
          <Link className="primary-button" to="/submit">
            {branding.primaryCta ?? 'ثبت روایت'}
          </Link>
          <Link className="ghost-button" to="/stories">
            مشاهده آرشیو
          </Link>
        </div>

        <div className="public-stat-grid">
          <article className="public-stat-card">
            <strong>{bootstrap?.categories?.length ?? 0}</strong>
            <span>دسته موضوعی</span>
          </article>
          <article className="public-stat-card">
            <strong>{bootstrap?.tutorials?.length ?? 0}</strong>
            <span>راهنمای ثبت</span>
          </article>
          <article className="public-stat-card">
            <strong>{latestItems.length}</strong>
            <span>روایت تازه در ویترین</span>
          </article>
        </div>
      </section>

      <section className="public-grid-two">
        <article className="panel">
          <div className="panel-head">
            <div>
              <div className="section-kicker">درباره سامانه</div>
              <h2>چرا این آرشیو مهم است؟</h2>
            </div>
          </div>
          <p>{bootstrap?.aboutText ?? bootstrap?.welcomeText ?? 'در حال بارگذاری...'}</p>
          <div className="public-category-list">
            {(bootstrap?.categories ?? []).map((item) => (
              <div key={item.slug} className="public-category-chip">
                <strong>{item.title}</strong>
                <span>{item.description}</span>
              </div>
            ))}
          </div>
        </article>

        <article className="panel">
          <div className="panel-head">
            <div>
              <div className="section-kicker">آموزش‌ها</div>
              <h2>ثبت روایت ساختارمند</h2>
            </div>
          </div>
          <div className="public-card-stack">
            {(bootstrap?.tutorials ?? []).map((item) => (
              <div key={item.key} className="public-story-card">
                {item.imageUrl ? (
                  <img
                    alt={item.title}
                    className="public-card-image"
                    src={resolveAssetUrl(item.imageUrl)}
                  />
                ) : null}
                <div>
                  <strong>{item.title}</strong>
                  <p>{item.description}</p>
                </div>
                <span>{item.guideText}</span>
              </div>
            ))}
          </div>
        </article>
      </section>

      <section className="panel">
        <div className="panel-head">
          <div>
            <div className="section-kicker">روایت‌های منتشرشده</div>
            <h2>آخرین روایت‌های تأییدشده</h2>
          </div>
          <Link className="ghost-button" to="/stories">
            مشاهده همه
          </Link>
        </div>

        <div className="public-archive-grid">
          {latestItems.map((item) => {
            const Icon =
              contentTypeIcons[item.contentType as keyof typeof contentTypeIcons] ?? FileText;
            const media = item.mediaFiles?.find(
              (mediaFile) =>
                mediaFile.kind === 'ORIGINAL' && mediaFile.mimeType.startsWith('image/'),
            );

            return (
              <Link key={item.id} className="public-story-card" to={`/stories/${item.id}`}>
                {media?.mimeType?.startsWith('image/') ? (
                  <img
                    alt={item.title ?? 'روایت تصویری'}
                    className="public-card-image"
                    src={buildApiPath(`/archive/submissions/${item.id}/media/${media.id}`)}
                  />
                ) : null}
                <div className="metric-label">
                  <Icon size={18} />
                  <strong>{item.title ?? 'روایت بدون عنوان'}</strong>
                </div>
                <p>{item.summary ?? item.eventDescription ?? 'بدون خلاصه'}</p>
                <span className="pill muted">{item.city ?? 'مکان نامشخص'}</span>
              </Link>
            );
          })}
        </div>
      </section>
    </div>
  );
}
