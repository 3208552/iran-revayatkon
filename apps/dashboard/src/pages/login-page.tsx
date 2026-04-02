import { useState } from 'react';
import { Flag, Medal, Shield, Swords } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { api } from '../lib/api';
import { getDefaultAdminRoute, useAuthStore } from '../store/auth';
import type { SessionUser } from '../types';

export function LoginPage() {
  const navigate = useNavigate();
  const setSession = useAuthStore((state) => state.setSession);
  const [login, setLogin] = useState('superadmin');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const response = await api.post<{ accessToken: string; user: SessionUser }>(
        '/auth/login',
        { login, password },
      );
      setSession(response.data.accessToken, response.data.user);
      navigate(getDefaultAdminRoute(response.data.user));
    } catch {
      setError('ورود انجام نشد. نام کاربری یا رمز عبور را دوباره بررسی کنید.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-page">
      <section className="login-hero">
        <div className="login-badge">
          <Shield size={18} />
          <span>سامانه روایت‌کن</span>
        </div>
        <h1>داشبورد مدیریت روایت‌های مردمی جنگ</h1>
        <p>
          جمع‌آوری روایت‌های مردمی، تبدیل صوت به متن، بررسی کارشناسی، دسته‌بندی
          و انتشار آرشیو دیجیتال در یک پنل واحد.
        </p>

        <div className="hero-cards">
          <article className="hero-card">
            <Flag size={18} />
            <strong>بات بله</strong>
            <span>ثبت روایت متنی، صوتی، تصویری و ویدیویی با منوی فارسی</span>
          </article>
          <article className="hero-card">
            <Medal size={18} />
            <strong>بررسی تخصصی</strong>
            <span>سوپرادمین و ادمین‌ها با دسترسی تفکیک‌شده محتوا را مدیریت می‌کنند</span>
          </article>
          <article className="hero-card">
            <Swords size={18} />
            <strong>پردازش هوشمند</strong>
            <span>پیاده‌سازی، خلاصه‌سازی و پیشنهاد بهبود روایت‌ها به‌صورت خودکار</span>
          </article>
        </div>
      </section>

      <form className="login-card" onSubmit={submit}>
        <div className="section-kicker">ورود مدیران</div>
        <h2>ورود به پنل مدیریت</h2>
        <label className="field">
          <span>نام کاربری</span>
          <input value={login} onChange={(event) => setLogin(event.target.value)} />
        </label>
        <label className="field">
          <span>رمز عبور</span>
          <input
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        </label>
        {error ? <div className="error-box">{error}</div> : null}
        <button className="primary-button" disabled={loading} type="submit">
          {loading ? 'در حال ورود...' : 'ورود به داشبورد'}
        </button>
      </form>
    </div>
  );
}
