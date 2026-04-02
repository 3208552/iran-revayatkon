const assert = require('node:assert/strict');
const { mkdirSync, rmSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');
const request = require('supertest');
const { NestFactory } = require('@nestjs/core');
const { AppModule } = require('../dist/app.module');
const { BotService } = require('../dist/modules/bot/bot.service');
const { BaleApiService } = require('../dist/modules/bot/bale-api.service');
const { ConfigsService } = require('../dist/modules/configs/configs.service');

function repeatWords(word, count) {
  return Array.from({ length: count }, (_, index) => `${word}${index + 1}`).join(' ');
}

async function login(server, login, password) {
  const response = await request(server)
    .post('/api/auth/login')
    .send({ login, password })
    .expect(201);

  return response.body.accessToken;
}

async function main() {
  console.log('[smoke] boot');
  const reportDir = join(process.cwd(), 'test-results');
  const fixturesDir = join(reportDir, 'fixtures');
  const uploadsDir = join(reportDir, 'uploads');
  mkdirSync(reportDir, { recursive: true });
  mkdirSync(fixturesDir, { recursive: true });
  mkdirSync(uploadsDir, { recursive: true });

  process.env.BOT_TOKEN = process.env.BOT_TOKEN || 'smoke-bot-token';
  process.env.BOT_POLLING_ENABLED = 'false';
  process.env.JWT_SECRET = process.env.JWT_SECRET || 'smoke-secret';
  process.env.STORAGE_PATH = uploadsDir;
  process.env.SQLJS_LOCATION = join(reportDir, 'smoke.sqlite');
  process.env.SUPER_ADMIN_LOGIN = process.env.SUPER_ADMIN_LOGIN || 'superadmin';
  process.env.SUPER_ADMIN_PASSWORD =
    process.env.SUPER_ADMIN_PASSWORD || 'SmokeAdmin123!';
  rmSync(process.env.SQLJS_LOCATION, { force: true });

  const imagePath = join(fixturesDir, 'miniapp-image.png');
  writeFileSync(
    imagePath,
    Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9sP4d9EAAAAASUVORK5CYII=',
      'base64',
    ),
  );

  const app = await NestFactory.create(AppModule, { logger: false });
  app.setGlobalPrefix('api');
  await app.init();
  console.log('[smoke] app ready');

  const httpServer = app.getHttpServer();
  const botService = app.get(BotService);
  const baleApiService = app.get(BaleApiService);
  const configsService = app.get(ConfigsService);

  const outbound = [];

  baleApiService.sendMessage = async (chatId, text, replyMarkup) => {
    outbound.push({ method: 'sendMessage', chatId, text, replyMarkup });
    return { ok: true, result: { message_id: outbound.length } };
  };
  baleApiService.sendPhoto = async (chatId, input) => {
    outbound.push({ method: 'sendPhoto', chatId, input });
    return { ok: true, result: { message_id: outbound.length } };
  };
  baleApiService.deleteMessage = async (chatId, messageId) => {
    outbound.push({ method: 'deleteMessage', chatId, messageId });
    return { ok: true };
  };
  baleApiService.getUpdates = async () => [];

  await configsService.setSystemValue('submission_cooldown_seconds', 0, 'bot');
  await configsService.setSystemValue(
    'bot_launcher',
    {
      launchMode: 'miniapp',
      imageUrl: '/miniapp-banner.jpg',
      caption: 'برای روایت در مینی اپ روی دکمه سبز بزنید.',
      buttonText: 'روایت کن',
      miniAppUrl: 'https://miniapp.revayat.local/',
    },
    'bot',
  );

  await botService.handleUpdate({
    update_id: 1,
    message: {
      message_id: 1,
      chat: { id: 70001 },
      from: { id: 70001, username: 'smoke_launcher' },
      text: '/start',
    },
  });

  assert.equal(outbound.length, 4, 'Bot should clear old keyboards, send the poster, and send the launcher button.');
  console.log('[smoke] launcher ok');
  assert.equal(outbound[0].method, 'sendMessage', 'Launcher should clear the legacy reply keyboard first.');
  assert.equal(
    outbound[1].method,
    'deleteMessage',
    'Launcher cleanup message should be deleted right away.',
  );
  assert.equal(
    outbound[2].method,
    'sendPhoto',
    'Launcher should send the poster after keyboard cleanup.',
  );
  assert.equal(
    outbound[3].method,
    'sendMessage',
    'Launcher should send the button in a follow-up message.',
  );
  assert.equal(
    outbound[3].replyMarkup.inline_keyboard[0][0].text,
    'روایت کن',
    'Launcher button text should be the configured single button.',
  );
  assert.equal(
    outbound[3].replyMarkup.inline_keyboard[0][0].web_app.url,
    'https://miniapp.revayat.local/',
    'Launcher should expose the Bale web_app URL when HTTPS is available.',
  );

  const bootstrapResponse = await request(httpServer)
    .get('/api/v1/mini-app/bootstrap')
    .expect(200);
  console.log('[smoke] bootstrap ok');

  assert.ok(
    Array.isArray(bootstrapResponse.body.locations?.provinces),
    'Mini-app bootstrap should include provinces.',
  );
  assert.ok(
    bootstrapResponse.body.locations.provinces.length >= 31,
    'Mini-app bootstrap should expose the full Iran province list.',
  );

  const narrativeText = repeatWords('روایت', 170);
  const imageCaption = repeatWords('تصویر', 35);

  const submissionResponse = await request(httpServer)
    .post('/api/v1/narratives/mini-app')
    .field('narratorName', 'راوی تست')
    .field('eventDateText', '۱۴۰۴/۱۲/۱۵')
    .field('eventDateGregorian', '2026-03-05')
    .field('province', 'خوزستان')
    .field('city', 'اهواز')
    .field('narrativeDomain', 'روایت همبستگی اجتماعی')
    .field('narrativeDomainOther', '')
    .field('phoneNumber', '09120000000')
    .field('textNarrative', narrativeText)
    .field('imageCaptions', JSON.stringify([imageCaption]))
    .attach('images', imagePath)
    .expect(201);
  console.log('[smoke] submission ok');

  assert.ok(submissionResponse.body.id, 'Mini-app submission should return an id.');
  assert.ok(
    submissionResponse.body.trackingCode,
    'Mini-app submission should return a tracking code.',
  );

  const superToken = await login(
    httpServer,
    process.env.SUPER_ADMIN_LOGIN,
    process.env.SUPER_ADMIN_PASSWORD,
  );

  const configsResponse = await request(httpServer)
    .get('/api/admin/configs')
    .set('Authorization', `Bearer ${superToken}`)
    .expect(200);
  console.log('[smoke] superadmin ok');

  assert.ok(configsResponse.body.bot, 'Admin configs should include the bot group.');
  assert.ok(
    configsResponse.body.public_site,
    'Admin configs should include public-site settings for the mini-app form.',
  );

  const contentManagerPermissions = [
    'submissions.read',
    'submissions.review',
    'submissions.publish',
    'submissions.request_info',
    'categories.read',
    'configs.read',
    'configs.write',
  ];
  const reviewExpertPermissions = [
    'submissions.read',
    'submissions.expert_comment',
  ];

  await request(httpServer)
    .post('/api/admin/users')
    .set('Authorization', `Bearer ${superToken}`)
    .send({
      login: 'content_admin_smoke',
      password: 'SmokeContent123!',
      displayName: 'Content Smoke',
      role: 'ADMIN',
      permissions: contentManagerPermissions,
    })
    .expect(201);

  await request(httpServer)
    .post('/api/admin/users')
    .set('Authorization', `Bearer ${superToken}`)
    .send({
      login: 'review_expert_smoke',
      password: 'SmokeExpert123!',
      displayName: 'Review Smoke',
      role: 'ADMIN',
      permissions: reviewExpertPermissions,
    })
    .expect(201);

  const contentAdminToken = await login(
    httpServer,
    'content_admin_smoke',
    'SmokeContent123!',
  );
  const reviewExpertToken = await login(
    httpServer,
    'review_expert_smoke',
    'SmokeExpert123!',
  );
  console.log('[smoke] admin users ok');

  const launcherUpdate = {
    launchMode: 'miniapp',
    imageUrl: '/miniapp-banner.jpg',
    caption: 'فرم ثبت روایت از همین دکمه باز می‌شود.',
    buttonText: 'ثبت روایت',
    miniAppUrl: 'https://miniapp.revayat.local/',
  };
  const formUpdate = {
    ...bootstrapResponse.body.form,
    pageTitle: 'فرم نهایی روایت مردم ایران',
    submitButtonText: 'ارسال نهایی روایت',
  };

  await request(httpServer)
    .put('/api/admin/configs')
    .set('Authorization', `Bearer ${contentAdminToken}`)
    .send([
      {
        key: 'bot_launcher',
        group: 'bot',
        description: 'پوستر و دکمه ورود به مینی اپ در بات',
        value: launcherUpdate,
      },
      {
        key: 'mini_app_form',
        group: 'public_site',
        description: 'متن ها و ساختار فرم مینی اپ',
        value: formUpdate,
      },
    ])
    .expect(200);
  console.log('[smoke] config update ok');

  const refreshedBootstrap = await request(httpServer)
    .get('/api/v1/mini-app/bootstrap')
    .expect(200);

  assert.equal(
    refreshedBootstrap.body.launcher.buttonText,
    'ثبت روایت',
    'Updated launcher button text should be reflected in bootstrap data.',
  );
  assert.equal(
    refreshedBootstrap.body.form.pageTitle,
    'فرم نهایی روایت مردم ایران',
    'Updated mini-app form content should be reflected in bootstrap data.',
  );

  const submissionsList = await request(httpServer)
    .get('/api/admin/submissions')
    .set('Authorization', `Bearer ${contentAdminToken}`)
    .expect(200);
  console.log('[smoke] submissions list ok');

  const createdSubmission = submissionsList.body.items.find(
    (item) => item.id === submissionResponse.body.id,
  );

  assert.ok(createdSubmission, 'Content manager should see the submitted narrative.');
  assert.equal(createdSubmission.narratorName, 'راوی تست');
  assert.equal(createdSubmission.province, 'خوزستان');
  assert.equal(createdSubmission.city, 'اهواز');

  await request(httpServer)
    .post(`/api/admin/submissions/${submissionResponse.body.id}/expert-comment`)
    .set('Authorization', `Bearer ${reviewExpertToken}`)
    .send({ expertComment: 'روایت از نظر کارشناس نیازمند بررسی نهایی است.' })
    .expect(201);
  console.log('[smoke] expert comment ok');

  await request(httpServer)
    .post(`/api/admin/submissions/${submissionResponse.body.id}/approve`)
    .set('Authorization', `Bearer ${reviewExpertToken}`)
    .send({ reviewNotes: 'نباید مجاز باشد.' })
    .expect(403);

  await request(httpServer)
    .post(`/api/admin/submissions/${submissionResponse.body.id}/approve`)
    .set('Authorization', `Bearer ${contentAdminToken}`)
    .send({ reviewNotes: 'روایت کامل و آماده انتشار است.' })
    .expect(201);
  console.log('[smoke] approve ok');

  const submissionDetail = await request(httpServer)
    .get(`/api/admin/submissions/${submissionResponse.body.id}`)
    .set('Authorization', `Bearer ${contentAdminToken}`)
    .expect(200);
  console.log('[smoke] detail ok');

  assert.equal(
    submissionDetail.body.status,
    'APPROVED',
    'Content manager approval should update the narrative status.',
  );
  assert.ok(
    Array.isArray(submissionDetail.body.mediaFiles) &&
      submissionDetail.body.mediaFiles.length >= 1,
    'Submitted media should be visible in the admin detail view.',
  );

  const report = {
    generatedAt: new Date().toISOString(),
    bot: {
      totalOutboundMessages: outbound.length,
      launcherMethod: outbound[3].method,
      launcherButtonText: outbound[3].replyMarkup.inline_keyboard[0][0].text,
      launcherUrl: outbound[3].replyMarkup.inline_keyboard[0][0].web_app.url,
    },
    miniApp: {
      submissionId: submissionResponse.body.id,
      trackingCode: submissionResponse.body.trackingCode,
      provincesCount: bootstrapResponse.body.locations.provinces.length,
      updatedPageTitle: refreshedBootstrap.body.form.pageTitle,
    },
    admin: {
      contentManagerCanSeeConfigs: Boolean(configsResponse.body.public_site),
      contentManagerApprovedSubmission: submissionDetail.body.status,
      mediaFilesCount: submissionDetail.body.mediaFiles.length,
    },
  };

  const reportPath = join(reportDir, 'bot-smoke-report.json');
  writeFileSync(reportPath, JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));

  await app.close();
  console.log('[smoke] done');
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
