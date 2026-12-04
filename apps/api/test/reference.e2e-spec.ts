import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types';
import request from 'supertest';
import { FactusClient } from '@noxusbyte/factus-sdk';
import { AppModule } from '../src/app.module';
describe('catálogos y rangos locales', () => {
  let app: INestApplication<App>;
  const secret = 'clave-fiscal-de-prueba';
  const row = {
    id: 1,
    document: '21',
    document_name: 'Factura de Venta',
    technical_key: secret,
  };
  const ranges = {
    list: jest
      .fn()
      .mockResolvedValue({ data: [row], pagination: { total: 1 } }),
    findById: jest.fn().mockResolvedValue({ data: row }),
    listDian: jest
      .fn()
      .mockResolvedValue([{ prefix: 'LAB', technical_key: secret }]),
  };
  beforeAll(async () => {
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(FactusClient)
      .useValue({ numberingRanges: ranges })
      .compile();
    app = module.createNestApplication();
    await app.init();
  });
  afterAll(async () => {
    await app.close();
  });
  it('sirve todos los catálogos e identifica Medellín sin credenciales', async () => {
    const http = request(app.getHttpServer());
    for (const slug of 'countries departments municipalities measurement-units identification-types legal-organizations tributes taxes withholding-taxes payment-forms payment-methods document-types numbering-document-types operation-types fiscal-responsibilities product-standards currencies credit-note-reasons debit-note-reasons credit-note-operation-types debit-note-operation-types'.split(
      ' ',
    ))
      await http.get('/api/factus/catalogs/' + slug).expect(200);
    const res = await http
      .get(
        '/api/factus/catalogs/municipalities?name=medellin&departmentCode=05',
      )
      .expect(200);
    expect(res.body).toMatchObject([{ code: '05001' }]);
    await http.get('/api/factus/catalogs/toString').expect(404);
    await http
      .get('/api/factus/catalogs/countries?departmentCode=05')
      .expect(400);
  });
  it('enruta DIAN separadamente y excluye claves técnicas', async () => {
    const http = request(app.getHttpServer());
    for (const path of ['?is_active=0&page=2', '/dian', '/1']) {
      const res = await http
        .get('/api/factus/numbering-ranges' + path)
        .expect(200);
      expect(res.text).not.toContain(secret);
      expect(res.text).not.toContain('technical_key');
    }
    expect(ranges.list).toHaveBeenCalledWith({ is_active: 0, page: 2 });
    expect(ranges.findById).toHaveBeenCalledWith(1);
    expect(ranges.listDian).toHaveBeenCalledTimes(1);
    for (const path of [
      '?technical_key=redacted',
      '?page=0',
      '?trashed=false',
      '/abc',
      '/dian?page=1',
    ])
      await http.get('/api/factus/numbering-ranges' + path).expect(400);
  });
});
