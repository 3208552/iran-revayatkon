# Iran Revayat Kon | ایران روایت‌کن

Iran Revayat Kon is a bilingual Persian-first storytelling platform for collecting, reviewing, and publishing public narratives in text, audio, image, and video formats. It includes a Bale bot launcher, a public submission experience, a moderation dashboard, and a production deployment stack for Iran-accessible hosting.

ایران روایت‌کن یک پلتفرم دوزبانه و فارسی‌محور برای ثبت، بررسی و انتشار روایت‌های مردمی در قالب متن، صدا، تصویر و ویدئو است. این پروژه شامل لانچر بازوی بله، فرم عمومی ثبت روایت، داشبورد مدیریت و زیرساخت استقرار برای میزبانی قابل‌دسترسی در ایران است.

## Features | امکانات

- Public storytelling form for text, audio, image, and video submission
- Draft-based media upload flow with progress indicators
- Audio recording, image capture, and video capture support on compatible devices
- Bale bot launcher with browser-first mode for better media permissions
- Admin dashboard for moderation, approvals, configuration, and reporting
- Persian RTL user experience with responsive dashboard and public pages
- PostgreSQL-backed API with configurable deployment and PM2/Nginx production support

- فرم عمومی ثبت روایت با متن، صدا، تصویر و ویدئو
- بارگذاری مرحله‌ای رسانه‌ها با draft session و progress bar
- پشتیبانی از ضبط صدا، گرفتن عکس و ضبط ویدئو روی دستگاه‌های سازگار
- لانچر بازوی بله با حالت browser-first برای دسترسی بهتر به مجوزهای رسانه‌ای
- داشبورد مدیریت برای بررسی، تأیید، تنظیمات و گزارش‌گیری
- رابط فارسی RTL و سازگار با موبایل و دسکتاپ
- API مبتنی بر PostgreSQL با پشتیبانی از استقرار production با PM2 و Nginx

## Tech Stack | فناوری‌ها

- Backend: NestJS, TypeORM, PostgreSQL
- Frontend: React, Vite, TypeScript
- Bot Layer: Bale Bot API
- Deployment: PM2, Nginx, PowerShell deployment helpers, Bash server setup scripts

## Project Structure | ساختار پروژه

- `apps/api`
  Backend API, bot logic, moderation endpoints, configs, authentication, media workflows

- `apps/dashboard`
  Public submission UI and admin dashboard

- `deploy`
  Production deployment scripts, server setup helpers, nginx config, route helpers

## Installer Wizard | نصب مرحله ای

For the easiest setup on Windows, use the interactive installer:

```powershell
powershell -ExecutionPolicy Bypass -File .\install.ps1
```

Or through npm:

```bash
npm run setup:wizard
```

The installer asks for:

- public site URL or domain
- Bale bot token
- admin login and password
- database password and JWT secret
- optional Linux server host, SSH username, and SSH password for deployment

It creates:

- `apps/api/.env`
- `apps/dashboard/.env`

And in deploy mode it will call `deploy/local-deploy.ps1` automatically to publish the project to your server.

براي نصب راحت تر در ويندوز از ويزارد اينستالر استفاده کنيد:

```powershell
powershell -ExecutionPolicy Bypass -File .\install.ps1
```

اين ويزارد اطلاعات زير را از کاربر مي گيرد:

- آدرس يا دامنه سايت
- توکن بازوي بله
- نام کاربري و رمز ادمين
- رمز ديتابيس و JWT
- در صورت نياز اطلاعات سرور شامل IP يا دامنه، نام کاربري SSH و رمز SSH

سپس اين فايل ها را مي سازد:

- `apps/api/.env`
- `apps/dashboard/.env`

و اگر حالت deploy انتخاب شود، استقرار سرور را هم با `deploy/local-deploy.ps1` انجام مي دهد.

## Local Development | اجرای محلی

1. Copy `apps/api/.env.example` to `apps/api/.env`
2. Set your environment values
3. Optionally set `apps/dashboard/.env.example`
4. Install and run:

```bash
npm install
npm run build
npm run dev:api
npm run dev:dashboard
```

## Production Deployment | استقرار production

Recommended flow:

```bash
npm run build
npm run release:bundle
```

Then use:

- `deploy/server-setup.sh` on Linux servers
- `deploy/local-deploy.ps1` from Windows environments

The project supports:

- PM2 process management
- Nginx reverse proxy
- HTTPS deployment
- polling or webhook bot modes

## Security Note | نکته امنیتی

This public repository does not include production passwords, server secrets, private backup folders, or internal handoff documents. Before deploying, replace all placeholder credentials with secure values in your own environment.

این مخزن عمومی شامل رمزهای production، اسرار سرور، پوشه‌های بکاپ خصوصی یا فایل‌های handoff داخلی نیست. پیش از استقرار، همه مقادیر placeholder را با تنظیمات امن خودتان جایگزین کنید.

## Recommended Environment Variables | متغیرهای مهم

- `BOT_TOKEN`
- `PUBLIC_BASE_URL`
- `DB_URL`
- `JWT_SECRET`
- `SUPER_ADMIN_LOGIN`
- `SUPER_ADMIN_PASSWORD`

See:

- `apps/api/.env.example`

## Suggested Public Positioning | توضیح مناسب برای معرفی عمومی

Iran Revayat Kon helps communities preserve first-hand public narratives through a structured Persian workflow designed for moderation, archival value, and accessible submission from web and Bale entry points.

ایران روایت‌کن به جامعه کمک می‌کند روایت‌های اول‌شخص و مردمی را با یک جریان کاری ساخت‌یافته، قابل بررسی و مناسب آرشیو ثبت و نگهداری کند؛ هم از وب و هم از ورودی بازوی بله.

## Maintainer | نگه دارنده

- Mehran Kousari
- 3208552@gmail.com

## Screenshots | تصاویر پروژه

### Public Submission Form

![Public submission form](docs/screenshots/01-public-form-mobile.png)

### Media Upload Flow

![Media upload flow](docs/screenshots/02-media-flow-mobile.png)

### Submission Success State

![Submission success](docs/screenshots/03-submit-success-mobile.png)

## License | مجوز

MIT
