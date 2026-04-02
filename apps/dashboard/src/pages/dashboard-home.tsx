import { useEffect, useState } from 'react';
import {
  Clock3,
  FileText,
  ShieldCheck,
  TriangleAlert,
  XCircle,
} from 'lucide-react';
import { api } from '../lib/api';
import { formatJalaliDateTime } from '../lib/persian';
import { CONTENT_TYPE_LABELS, STATUS_LABELS, type Submission } from '../types';

type OverviewResponse = {
  total: number;
  approved: number;
  pending: number;
  needsInfo: number;
  rejected: number;
  latest: Submission[];
};

const overviewCards = [
  { key: 'total', title: 'کل روایت‌ها', icon: FileText, tone: 'gold' },
  { key: 'approved', title: 'تأیید شده', icon: ShieldCheck, tone: 'green' },
  { key: 'pending', title: 'در انتظار بررسی', icon: Clock3, tone: 'blue' },
  { key: 'needsInfo', title: 'نیاز به تکمیل', icon: TriangleAlert, tone: 'orange' },
  { key: 'rejected', title: 'رد شده', icon: XCircle, tone: 'red' },
] as const;

export function DashboardHome() {
  const [overview, setOverview] = useState<OverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const loadOverview = async () => {
      try {
        const response = await api.get<OverviewResponse>('/admin/submissions/overview');
        setOverview(response.data);
      } finally {
        setLoading(false);
      }
    };

    void loadOverview();
  }, []);

  return (
    <div className="page-stack">
      <section className="battle-hero">
        <div>
          <div className="section-kicker">نمای کلی</div>
          <h1>وضعیت فعلی روایت‌های ثبت‌شده</h1>
          <p>
            از این بخش می‌توانید وضعیت بررسی روایت‌ها، روند انتشار و آخرین
            ورودی‌های سامانه را یک‌جا ببینید.
          </p>
        </div>
      </section>

      <section className="stats-grid">
        {overviewCards.map((card) => {
          const value = overview ? overview[card.key] : '...';
          return (
            <article key={card.key} className={`stat-card tone-${card.tone}`}>
              <div className="stat-icon">
                <card.icon size={20} />
              </div>
              <span>{card.title}</span>
              <strong>{loading ? '...' : value}</strong>
            </article>
          );
        })}
      </section>

      <section className="content-grid">
        <article className="panel">
          <div className="panel-head">
            <div>
              <div className="section-kicker">آخرین روایت‌ها</div>
              <h2>ورودی‌های تازه سامانه</h2>
            </div>
          </div>

          <div className="timeline-list">
            {overview?.latest?.map((item) => (
              <div key={item.id} className="timeline-item">
                <div className="timeline-dot" />
                <div>
                  <strong>{item.title ?? 'روایت بدون عنوان'}</strong>
                  <p>
                    {CONTENT_TYPE_LABELS[item.contentType]} •{' '}
                    {STATUS_LABELS[item.status] ?? item.status}
                  </p>
                  <p>{formatJalaliDateTime(item.createdAt)}</p>
                </div>
              </div>
            ))}
          </div>
        </article>

        <article className="panel">
          <div className="panel-head">
            <div>
              <div className="section-kicker">شاخص‌ها</div>
              <h2>پیشرفت بررسی و انتشار</h2>
            </div>
          </div>

          <div className="progress-stack">
            <div className="progress-row">
              <span>نرخ تأیید</span>
              <strong>
                {overview?.total ? Math.round((overview.approved / overview.total) * 100) : 0}%
              </strong>
            </div>
            <div className="progress-bar">
              <div
                style={{
                  width: `${overview?.total ? (overview.approved / overview.total) * 100 : 0}%`,
                }}
              />
            </div>

            <div className="progress-row">
              <span>نیاز به تکمیل</span>
              <strong>
                {overview?.total ? Math.round((overview.needsInfo / overview.total) * 100) : 0}%
              </strong>
            </div>
            <div className="progress-bar warning">
              <div
                style={{
                  width: `${overview?.total ? (overview.needsInfo / overview.total) * 100 : 0}%`,
                }}
              />
            </div>
          </div>
        </article>
      </section>
    </div>
  );
}
