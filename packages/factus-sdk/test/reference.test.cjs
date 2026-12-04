'use strict';
const {
  FactusClient,
  CatalogService,
  evaluateNumberingRange,
  FactusResponseError,
  FactusHttpError,
} = require('../dist/cjs');
const catalogs = new CatalogService();
const sizes = {
  countries: 249,
  departments: 33,
  municipalities: 1122,
  measurementUnits: 1089,
  currencies: 178,
  identificationTypes: 12,
  legalOrganizations: 2,
  tributes: 2,
  taxes: 3,
  withholdingTaxes: 2,
  paymentForms: 2,
  paymentMethods: 10,
  documentTypes: 3,
  numberingDocumentTypes: 6,
  operationTypes: 7,
  fiscalResponsibilities: 5,
  productStandards: 4,
  creditNoteReasons: 6,
  debitNoteReasons: 4,
  creditNoteOperationTypes: 2,
  debitNoteOperationTypes: 2,
};
test.each(Object.entries(sizes))(
  '%s conserva los registros oficiales y códigos únicos',
  (name, count) => {
    const rows = catalogs[name]();
    expect(rows).toHaveLength(count);
    expect(new Set(rows.map((r) => r.code)).size).toBe(count);
    expect(
      rows.every(
        (r) => typeof r.code === 'string' && r.name && Object.isFrozen(r),
      ),
    ).toBe(true);
    expect(Object.isFrozen(rows)).toBe(true);
  },
);
test('los filtros conservan ceros, departamentos, tildes y alias sin autenticación', () => {
  const fetch = jest.fn();
  const c = new FactusClient({ fetch }).catalogs;
  expect(c.productStandards({ code: '001' })[0].name).toBe('UNSPSC');
  const [med] = c.municipalities({ name: 'MEDELLIN', departmentCode: '05' });
  expect(med.code).toBe('05001');
  expect(Object.isFrozen(med.department)).toBe(true);
  expect(
    c.municipalities({ name: 'Medellín', departmentCode: '91' }),
  ).toHaveLength(0);
  const [unit] = c
    .measurementUnits({ name: 'megahercio' })
    .filter((r) => r.code === 'MGM');
  expect(Object.isFrozen(unit.aliases)).toBe(true);
  expect(() => {
    med.name = 'otro';
  }).toThrow();
  expect(fetch).not.toHaveBeenCalled();
});
const row = {
  id: 1,
  document: 'Factura de Venta',
  prefix: 'LAB',
  from: 1,
  to: 5,
  current: 4,
  start_date: '2026-01-01',
  end_date: '2026-12-31',
  resolution_number: '001',
  is_active: true,
  is_expired: false,
  technical_key: 'private-fixture',
  deleted_at: null,
};
const pagination = {
  total: 1,
  per_page: 10,
  current_page: 1,
  last_page: 1,
  from: 1,
  to: 1,
};
const credentials = {
  clientId: 'id',
  clientSecret: 'test-secret',
  username: 'user',
  password: 'test-password',
};
function fixture(company, respond) {
  const fetch = jest.fn(async (url, options) => {
    if (url.pathname === '/oauth/token')
      return Response.json({
        access_token: company,
        refresh_token: 'refresh-' + company,
        expires_in: 600,
        token_type: 'Bearer',
      });
    expect(options.headers.get('Authorization')).toBe('Bearer ' + company);
    return respond(url);
  });
  return {
    client: new FactusClient({ ...credentials, username: company, fetch }),
    fetch,
  };
}
test('cada empresa mantiene su sesión, sus filtros y sus rangos', async () => {
  const instances = ['one', 'two'].map((company) =>
    fixture(company, (url) => {
      expect(url.pathname).toBe('/v2/numbering-ranges');
      expect(Object.fromEntries(url.searchParams)).toEqual({
        page: '2',
        'filter[id]': '1',
        'filter[document]': '21',
        'filter[resolution_number]': '001',
        'filter[is_active]': '0',
        'filter[trashed]': 'with',
      });
      return Response.json({
        data: { data: [{ ...row, prefix: company }], pagination },
      });
    }),
  );
  const pages = await Promise.all(
    instances.map(({ client }) =>
      client.numberingRanges.list({
        page: 2,
        id: 1,
        document: '21',
        resolution_number: '001',
        is_active: 0,
        trashed: 'with',
      }),
    ),
  );
  expect(pages.map((p) => p.data[0].prefix)).toEqual(['one', 'two']);
  expect(pages[0].pagination).toEqual(pagination);
});
test('detalle y DIAN emplean contratos distintos', async () => {
  const detail = { ...row, document: '21', document_name: row.document };
  const dian = {
    prefix: 'LAB',
    from: '1',
    to: '5',
    resolution_number: '001',
    start_date: row.start_date,
    end_date: row.end_date,
    technical_key: row.technical_key,
  };
  const { client } = fixture('one', (url) =>
    Response.json({ data: url.pathname.endsWith('/dian') ? [dian] : detail }),
  );
  expect((await client.numberingRanges.findById(1)).data).toEqual(detail);
  expect(await client.numberingRanges.listDian()).toEqual([dian]);
});
test.each(['list', 'findById', 'listDian'])(
  '%s rechaza datos malformados y conserva errores HTTP',
  async (method) => {
    const { client } = fixture('one', () => Response.json({ data: {} }));
    const args = method === 'findById' ? [1] : [];
    await expect(
      client.numberingRanges[method](...args),
    ).rejects.toBeInstanceOf(FactusResponseError);
    const failed = fixture('two', () => new Response(null, { status: 403 }));
    await expect(
      failed.client.numberingRanges[method](...args),
    ).rejects.toBeInstanceOf(FactusHttpError);
  },
);
test.each([
  [{}, true],
  [{ current: 5 }, true],
  [{ current: 6 }, false],
  [{ current: 0 }, false],
  [{ deleted_at: '2026-01-01' }, false],
  [{ is_active: false }, false],
  [{ is_expired: true }, false],
  [{ end_date: '2026-11-01' }, false],
  [{ start_date: '2027-01-01' }, false],
  [{ document: '22' }, false],
  [{ is_external: true }, false],
])('evaluación orientativa %j', (changes, ok) => {
  expect(
    evaluateNumberingRange({ ...row, ...changes }, '21', '2026-12-04')
      .potentiallyUsable,
  ).toBe(ok);
});

test.each(['module', 'commonjs'])(
  'importación pública del catálogo en %s',
  (format) => {
    const { execFileSync } = require('node:child_process');
    const load =
      format === 'module'
        ? "import {CatalogService} from '@noxusbyte/factus-sdk';"
        : "const {CatalogService}=require('@noxusbyte/factus-sdk');";
    execFileSync(
      process.execPath,
      [
        '--input-type=' + format,
        '-e',
        load +
          'if(new CatalogService().municipalities().length!==1122)process.exit(1)',
      ],
      { cwd: require('node:path').join(__dirname, '..') },
    );
  },
);
