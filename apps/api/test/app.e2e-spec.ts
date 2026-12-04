import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { FactusClient } from '@noxusbyte/factus-sdk';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module';

describe('AppController (e2e)', () => {
  let app: INestApplication<App>;

  beforeEach(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.init();
  });

  it('/ (GET)', () => {
    return request(app.getHttpServer())
      .get('/')
      .expect(200)
      .expect('Hello World!');
  });

  it('GET /api/health informa la versión del SDK', () => {
    return request(app.getHttpServer())
      .get('/api/health')
      .expect(200)
      .expect({ status: 'ok', sdkVersion: '0.1.0' });
  });

  it('comparte la instancia del SDK', () => {
    const client = app.get(FactusClient);
    expect(client).toBeInstanceOf(FactusClient);
    expect(app.get(FactusClient)).toBe(client);
  });

  afterEach(async () => {
    await app.close();
  });
});
