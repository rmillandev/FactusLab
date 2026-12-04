const {
  FactusClient,
  FactusConfigError,
  FactusHttpError,
  FactusResponseError,
  FactusNetworkError,
  FactusCancelledError,
  FactusTimeoutError,
} = require('@noxusbyte/factus-sdk');

const fixture = 'fixture-private-value';
const credentials = Object.fromEntries(
  ['clientId', 'clientSecret', 'username', 'password'].map((k) => [k, fixture]),
);
function setup(
  response = () => new Response(null, { status: 204 }),
  config = {},
) {
  const fetch = jest.fn(response);
  return { fetch, client: new FactusClient({ ...config, fetch }) };
}

test.each([
  null,
  [],
  { baseUrl: 'invalid' },
  { baseUrl: 'http://example.test' },
  { baseUrl: 'https://test.invalid/?key=value' },
  { baseUrl: 'https://u:p@test.invalid' },
  { timeoutMs: 0 },
  { timeoutMs: Infinity },
  { timeoutMs: 2147483648 },
  { fetch: 1 },
  { password: fixture },
  { ...credentials, username: ' ' },
])('rechaza configuración inválida %#', (config) => {
  expect(() => new FactusClient(config)).toThrow(FactusConfigError);
});

test('sandbox por defecto, GET, parámetros repetidos y encabezados', async () => {
  const { client, fetch } = setup(undefined, credentials);
  await client.request('/v2/example', {
    headers: { 'X-Test': 'hola' },
    query: new URLSearchParams([
      ['a', 'a b'],
      ['a', '+'],
    ]),
  });
  const [[url, init]] = fetch.mock.calls;
  expect(url.href).toBe(
    'https://api-sandbox.factus.com.co/v2/example?a=a+b&a=%2B',
  );
  expect(init.method).toBe('GET');
  expect(init.headers.get('x-test')).toBe('hola');
  expect(init.headers.has('authorization')).toBe(false);
  expect(JSON.stringify(client)).toBe('{}');
});

test.each(['POST', 'PUT', 'PATCH', 'DELETE'])(
  '%s serializa JSON',
  async (method) => {
    const { client, fetch } = setup(undefined, {
      baseUrl: 'https://example.test/prefix',
    });
    await client.request('/x', {
      method,
      json: { quantity: 3 },
      query: { page: 1, enabled: false },
    });
    const [[url, init]] = fetch.mock.calls;
    expect(url.href).toBe('https://example.test/prefix/x?page=1&enabled=false');
    expect(init.method).toBe(method);
    expect(init.headers.get('content-type')).toBe('application/json');
    expect(init.body).toBe('{"quantity":3}');
  },
);
test('formulario URL encoded', async () => {
  const { client, fetch } = setup();
  await client.request('form', { method: 'POST', form: { q: 'a + b' } });
  const init = fetch.mock.calls[0][1];
  expect(init.headers.get('content-type')).toMatch(
    /^application\/x-www-form-urlencoded/,
  );
  expect(init.body.toString()).toBe('q=a+%2B+b');
});
test.each([
  'https://external.invalid',
  '//external.invalid',
  '\\external.invalid',
  '../outside',
  '%2e%2e/outside',
])('bloquea destino %#', async (path) => {
  const { client, fetch } = setup(undefined, {
    baseUrl: 'https://example.test/base/',
  });
  await expect(client.request(path)).rejects.toBeInstanceOf(FactusConfigError);
  expect(fetch).not.toHaveBeenCalled();
});
test.each([
  { method: 'HEAD' },
  { json: 1 },
  { method: 'POST', json: 1, form: {} },
  { headers: { Host: 'external.invalid' } },
  { responseType: 'xml' },
])('rechaza opciones inválidas %#', async (options) => {
  const { client, fetch } = setup();
  await expect(client.request('test', options)).rejects.toBeInstanceOf(
    FactusConfigError,
  );
  expect(fetch).not.toHaveBeenCalled();
});
test('redirección manual con Authorization', async () => {
  const { client, fetch } = setup(() =>
    Response.redirect('https://example.test', 307),
  );
  await expect(
    client.request('a', { headers: { Authorization: fixture } }),
  ).rejects.toMatchObject({ status: 307 });
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(fetch.mock.calls[0][1].redirect).toBe('manual');
});
test.each([
  [Response.json([1]), {}, [1]],
  [new Response('hola'), {}, 'hola'],
  [new Response('42'), { responseType: 'json' }, 42],
  [Response.json(42), { responseType: 'text' }, '42'],
  [new Response(null, { status: 204 }), {}, undefined],
])('decodifica respuesta %#', async (response, options, expected) => {
  await expect(
    setup(() => response).client.request('x', options),
  ).resolves.toEqual(expected);
});
test('binario exacto', async () => {
  const { client } = setup(
    () =>
      new Response(Uint8Array.of(0, 255), {
        headers: { 'content-type': 'application/pdf' },
      }),
  );
  expect(new Uint8Array(await client.request('x'))).toEqual(
    Uint8Array.of(0, 255),
  );
});
test.each([400, 401, 422, 429, 500])(
  'HTTP %i conserva contexto seguro',
  async (status) => {
    const { client } = setup(
      () => new Response(fixture, { status, headers: { 'x-secret': fixture } }),
      credentials,
    );
    const error = await client
      .request('/v2/' + fixture, {
        method: 'POST',
        query: { token: fixture },
        headers: { Authorization: fixture },
        json: { password: fixture },
      })
      .catch((e) => e);
    expect(error).toBeInstanceOf(FactusHttpError);
    expect(error).toMatchObject({
      code: 'FACTUS_HTTP',
      status,
      method: 'POST',
      path: '/:segment/:segment',
    });
    expect(JSON.stringify(error) + error.stack).not.toContain(fixture);
  },
);
test('fallo de conexión conserva diagnóstico seguro', async () => {
  const { client } = setup(() => Promise.reject(new Error(fixture)));
  const error = await client.request('test').catch((e) => e);
  expect(error).toBeInstanceOf(FactusNetworkError);
  expect(error.cause).toBeUndefined();
  expect(error.stack).not.toContain(fixture);
});
test('JSON inválido', async () => {
  const { client } = setup(
    () =>
      new Response(fixture, {
        headers: { 'content-type': 'application/problem+json' },
      }),
  );
  await expect(client.request('test')).rejects.toBeInstanceOf(
    FactusResponseError,
  );
});
function pendingFetch(_url, { signal }) {
  return new Promise((_, reject) =>
    signal.addEventListener('abort', () => reject(signal.reason), {
      once: true,
    }),
  );
}
test('timeout', async () => {
  await expect(
    setup(pendingFetch, { timeoutMs: 10 }).client.request('test'),
  ).rejects.toBeInstanceOf(FactusTimeoutError);
});
test.each([true, false])(
  'cancelación anticipada y en vuelo %#',
  async (early) => {
    const controller = new AbortController();
    const { client, fetch } = setup(pendingFetch);
    if (early) controller.abort(fixture);
    const pending = client.request('test', { signal: controller.signal });
    if (!early) controller.abort(fixture);
    await expect(pending).rejects.toBeInstanceOf(FactusCancelledError);
    expect(fetch).toHaveBeenCalledTimes(early ? 0 : 1);
  },
);
