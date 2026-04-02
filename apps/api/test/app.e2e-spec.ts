import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module';

type HealthResponse = {
  ok: boolean;
  service: string;
};

type PublicBootstrapResponse = {
  tutorials: unknown[];
  categories: unknown[];
};

type PublicSubmissionResponse = {
  id: string;
  status: string;
};

describe('AppController (e2e)', () => {
  let app: INestApplication<App>;

  beforeEach(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api');
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  it('/api/health (GET)', () => {
    return request(app.getHttpServer())
      .get('/api/health')
      .expect(200)
      .expect(({ body }) => {
        const response = body as HealthResponse;
        expect(response.ok).toBe(true);
        expect(response.service).toBe('revayatbot-api');
      });
  });

  it('/api/public/bootstrap (GET)', () => {
    return request(app.getHttpServer())
      .get('/api/public/bootstrap')
      .expect(200)
      .expect(({ body }) => {
        const response = body as PublicBootstrapResponse;
        expect(Array.isArray(response.tutorials)).toBe(true);
        expect(Array.isArray(response.categories)).toBe(true);
      });
  });

  it('/api/public/submissions (POST)', () => {
    return request(app.getHttpServer())
      .post('/api/public/submissions')
      .field('fullName', 'کاربر تست وب')
      .field('phone', '09120000000')
      .field('contentType', 'TEXT')
      .field('eventDateText', 'تابستان ۱۳۶۱')
      .field('city', 'خرمشهر')
      .field('eventDescription', 'روایت کوتاه برای تست عمومی')
      .field('contentText', 'این یک روایت متنی تستی برای فرم عمومی وب است.')
      .expect(201)
      .expect(({ body }) => {
        const response = body as PublicSubmissionResponse;
        expect(response.id).toBeDefined();
        expect(response.status).toBeDefined();
      });
  });
});
