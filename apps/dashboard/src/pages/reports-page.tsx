import { useEffect, useMemo, useState } from 'react';
import { BarChart3, CalendarDays, Mic, PenSquare, Users, Video } from 'lucide-react';
import { api } from '../lib/api';
import {
  formatDateRangeLabel,
  formatJalaliCompact,
  jalaliInputToIso,
  toPersianNumber,
} from '../lib/persian';
import { CONTENT_TYPE_LABELS, type AnalyticsResponse } from '../types';

const typeIcons: Record<string, typeof Mic> = {
  VOICE: Mic,
  VIDEO: Video,
  TEXT: PenSquare,
  IMAGE: BarChart3,
};

export function ReportsPage() {
  const [analytics, setAnalytics] = useState<AnalyticsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [dateFromJalali, setDateFromJalali] = useState('');
  const [dateToJalali, setDateToJalali] = useState('');

  const loadAnalytics = async () => {
    const dateFrom = dateFromJalali ? jalaliInputToIso(dateFromJalali, 'start') : null;
    const dateTo = dateToJalali ? jalaliInputToIso(dateToJalali, 'end') : null;

    if ((dateFromJalali && !dateFrom) || (dateToJalali && !dateTo)) {
      setError('تاریخ شمسی نامعتبر است. نمونه درست: ۱۴۰۴/۱۲/۲۲');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const response = await api.get<AnalyticsResponse>('/admin/submissions/analytics', {
        params: {
          dateFrom: dateFrom ?? undefined,
          dateTo: dateTo ?? undefined,
        },
      });
      setAnalytics(response.data);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAnalytics();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const maxParticipantCount = useMemo(
    () => Math.max(...(analytics?.topParticipants.map((item) => item.count) ?? [1])),
    [analytics],
  );

  const maxDailyCount = useMemo(
    () => Math.max(...(analytics?.dailySubmissions.map((item) => item.count) ?? [1])),
    [analytics],
  );

  return (
    <div className="page-stack">
      <section className="page-head">
        <div>
          <div className="section-kicker">گزارش‌ها</div>
          <h1>گزارش مشارکت و تولید روایت با تاریخ شمسی</h1>
          <p>
            بازه زمانی را با تاریخ شمسی وارد کنید تا آمار مشارکت، نوع محتوا و روند
            روزانه همان بازه را ببینید.
          </p>
        </div>
      </section>

      <section className="filter-bar report-filter-bar">
        <label className="field compact">
          <span>از تاریخ شمسی</span>
          <input
            value={dateFromJalali}
            onChange={(event) => setDateFromJalali(event.target.value)}
            placeholder="۱۴۰۴/۱۲/۲۲"
          />
        </label>

        <label className="field compact">
          <span>تا تاریخ شمسی</span>
          <input
            value={dateToJalali}
            onChange={(event) => setDateToJalali(event.target.value)}
            placeholder="۱۴۰۵/۰۱/۱۵"
          />
        </label>

        <div className="filter-actions">
          <button className="primary-button" onClick={() => void loadAnalytics()} type="button">
            <CalendarDays size={16} />
            اعمال فیلتر
          </button>
        </div>
      </section>

      {error ? <div className="error-box">{error}</div> : null}

      <section className="stats-grid stats-grid-four">
        <article className="stat-card tone-gold">
          <div className="stat-icon">
            <Users size={20} />
          </div>
          <span>کل کاربران سامانه</span>
          <strong>{loading ? '...' : toPersianNumber(analytics?.usersCount ?? 0)}</strong>
        </article>
        <article className="stat-card tone-green">
          <div className="stat-icon">
            <Users size={20} />
          </div>
          <span>مشارکت‌کنندگان این بازه</span>
          <strong>{loading ? '...' : toPersianNumber(analytics?.participantsCount ?? 0)}</strong>
        </article>
        <article className="stat-card tone-blue">
          <div className="stat-icon">
            <BarChart3 size={20} />
          </div>
          <span>کل روایت‌های بازه</span>
          <strong>{loading ? '...' : toPersianNumber(analytics?.totalSubmissions ?? 0)}</strong>
        </article>
        <article className="stat-card tone-orange">
          <div className="stat-icon">
            <BarChart3 size={20} />
          </div>
          <span>در انتظار بررسی</span>
          <strong>{loading ? '...' : toPersianNumber(analytics?.pendingSubmissions ?? 0)}</strong>
        </article>
      </section>

      <section className="content-grid">
        <article className="panel">
          <div className="panel-head">
            <div>
              <div className="section-kicker">بازه گزارش</div>
              <h2>{formatDateRangeLabel(analytics?.dateRange.from, analytics?.dateRange.to)}</h2>
            </div>
          </div>

          <div className="list-stack">
            <div className="metric-row">
              <span>روایت‌های تأییدشده</span>
              <strong>{toPersianNumber(analytics?.approvedSubmissions ?? 0)}</strong>
            </div>
            <div className="metric-row">
              <span>در انتظار بررسی</span>
              <strong>{toPersianNumber(analytics?.pendingSubmissions ?? 0)}</strong>
            </div>
          </div>
        </article>

        <article className="panel">
          <div className="panel-head">
            <div>
              <div className="section-kicker">تفکیک نوع روایت</div>
              <h2>آمار بر اساس نوع محتوا</h2>
            </div>
          </div>

          <div className="list-stack">
            {(analytics?.byContentType ?? []).map((item) => {
              const Icon = typeIcons[item.contentType] ?? BarChart3;
              return (
                <div key={item.contentType} className="metric-row">
                  <div className="metric-label">
                    <Icon size={16} />
                    <span>{CONTENT_TYPE_LABELS[item.contentType] ?? item.contentType}</span>
                  </div>
                  <strong>{toPersianNumber(item.count)}</strong>
                </div>
              );
            })}
          </div>
        </article>
      </section>

      <section className="content-grid">
        <article className="panel">
          <div className="panel-head">
            <div>
              <div className="section-kicker">روند روزانه</div>
              <h2>ثبت روایت به تفکیک روز</h2>
            </div>
          </div>

          <div className="chart-stack">
            {(analytics?.dailySubmissions ?? []).map((item) => (
              <div key={item.day} className="chart-row">
                <div className="chart-row-head">
                  <span>{formatJalaliCompact(item.day)}</span>
                  <strong>{toPersianNumber(item.count)}</strong>
                </div>
                <div className="progress-bar">
                  <div style={{ width: `${(item.count / maxDailyCount) * 100}%` }} />
                </div>
              </div>
            ))}
          </div>
        </article>

        <article className="panel">
          <div className="panel-head">
            <div>
              <div className="section-kicker">مشارکت کاربران</div>
              <h2>بیشترین مشارکت‌کنندگان</h2>
            </div>
          </div>

          <div className="chart-stack">
            {(analytics?.topParticipants ?? []).map((item) => (
              <div key={item.userId} className="chart-row">
                <div className="chart-row-head">
                  <span>{item.displayName}</span>
                  <strong>{toPersianNumber(item.count)}</strong>
                </div>
                <div className="progress-bar">
                  <div style={{ width: `${(item.count / maxParticipantCount) * 100}%` }} />
                </div>
              </div>
            ))}
          </div>
        </article>
      </section>
    </div>
  );
}
