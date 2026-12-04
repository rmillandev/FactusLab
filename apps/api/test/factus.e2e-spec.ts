import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types';
import request from 'supertest';
import { FactusClient } from '@noxusbyte/factus-sdk';
import { AppModule } from '../src/app.module';

describe('laboratorio OAuth', () => {
  let app: INestApplication<App>;
  afterEach(async () => {
    jest.restoreAllMocks();
    await app?.close();
  });
  async function start(client: FactusClient) {
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(FactusClient)
      .useValue(client)
      .compile();
    app = module.createNestApplication();
    await app.init();
    return request(app.getHttpServer());
  }
  it('estado local, autenticación y empresa comparten la sesión sin exponer secretos', async () => {
    const marker = 'private-test-marker';
    const fetch = jest.fn((url: RequestInfo | URL) =>
      Promise.resolve(
        Response.json(
          url instanceof URL && url.pathname === '/oauth/token'
            ? {
                token_type: 'Bearer',
                expires_in: 600,
                access_token: marker,
                refresh_token: marker + '-refresh',
              }
            : { fixture: 'company' },
        ),
      ),
    );
    const http = await start(
      new FactusClient({
        clientId: 'id',
        clientSecret: marker,
        username: 'user',
        password: marker,
        fetch,
      }),
    );
    const logs = [
      jest.spyOn(console, 'log'),
      jest.spyOn(console, 'error'),
      jest.spyOn(console, 'warn'),
    ];
    const status = await http.get('/api/factus/auth/status').expect(200);
    expect(status.body).toMatchObject({ authenticated: false });
    expect(fetch).not.toHaveBeenCalled();
    const login = await http.post('/api/factus/auth/test').expect(200);
    expect(login.body).toMatchObject({ authenticated: true });
    expect(login.text).not.toContain(marker);
    await http.get('/api/factus/company').expect(200, { fixture: 'company' });
    expect(fetch).toHaveBeenCalledTimes(2);
    fetch.mockImplementationOnce(() =>
      Promise.resolve(
        Response.json({ error_description: marker }, { status: 401 }),
      ),
    );
    const failure = await http.post('/api/factus/auth/test').expect(401);
    expect(failure.text).not.toContain(marker);
    for (const log of logs)
      expect(JSON.stringify(log.mock.calls)).not.toContain(marker);
  });
  it('sin credenciales, health y status operan y los endpoints protegidos responden 503', async () => {
    const http = await start(new FactusClient());
    await http.get('/api/health').expect(200);
    await http.get('/api/factus/auth/status').expect(200);
    await http.post('/api/factus/auth/test').expect(503);
    await http.get('/api/factus/company').expect(503);
  });
});
