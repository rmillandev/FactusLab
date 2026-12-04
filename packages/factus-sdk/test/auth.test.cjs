const {
  FactusClient,
  FactusConfigError,
  FactusResponseError,
  FactusNetworkError,
  FactusCancelledError,
} = require('@noxusbyte/factus-sdk');

function settings(id = 'alpha') {
  return {
    clientId: id,
    clientSecret: 'secret-' + id,
    username: 'user-' + id,
    password: 'password-' + id,
  };
}
function token(id = 'alpha', n = 1, ttl = 600) {
  return {
    token_type: 'Bearer',
    access_token: id + '-access-' + n,
    refresh_token: id + '-refresh-' + n,
    expires_in: ttl,
  };
}
function fixture(handler, config = settings()) {
  const calls = [];
  const fetch = jest.fn(async (url, init) => {
    const call = {
      path: url.pathname,
      method: init.method,
      headers: init.headers,
      form: Object.fromEntries(init.body ?? []),
    };
    calls.push(call);
    return handler(call, calls.length);
  });
  return { client: new FactusClient({ ...config, fetch }), calls };
}
function fail(status, error = 'invalid_client') {
  return Response.json({ error }, { status });
}
function gate() {
  let resolve;
  const promise = new Promise((r) => {
    resolve = r;
  });
  return { promise, resolve };
}
afterEach(() => jest.restoreAllMocks());

test('contrato password, caché y estado sin datos de autenticación', async () => {
  const { client, calls } = fixture(() => Response.json(token()));
  expect(client.auth.getStatus().authenticated).toBe(false);
  expect(calls).toHaveLength(0);
  const status = await client.auth.authenticate();
  expect(Object.keys(status).sort()).toEqual([
    'authenticated',
    'expiresAt',
    'expiresInSeconds',
    'hasRefreshToken',
  ]);
  expect(status.authenticated).toBe(true);
  await client.auth.authenticate();
  expect(calls).toHaveLength(1);
  expect(calls[0]).toMatchObject({
    path: '/oauth/token',
    method: 'POST',
    form: {
      client_id: 'alpha',
      client_secret: 'secret-alpha',
      username: 'user-alpha',
      password: 'password-alpha',
      grant_type: 'password',
    },
  });
  expect(calls[0].headers.get('authorization')).toBeNull();
  expect(calls[0].headers.get('accept')).toBe('application/json');
  expect(calls[0].headers.get('content-type')).toMatch(
    /^application\/x-www-form-urlencoded/,
  );
});
test.each([
  { token_type: 'Basic' },
  { access_token: null },
  { refresh_token: '' },
  { expires_in: 0 },
  { expires_in: '600' },
])('respuesta inválida %#', async (field) => {
  const { client } = fixture(() => Response.json({ ...token(), ...field }));
  await expect(client.auth.authenticate()).rejects.toBeInstanceOf(
    FactusResponseError,
  );
  expect(client.auth.getStatus().hasRefreshToken).toBe(false);
});
test.each([401, 429, 503, 'network'])(
  'fallo inicial compartido y recuperación %#',
  async (code) => {
    const { client, calls } = fixture((_, n) => {
      if (n > 1) return Response.json(token());
      if (code === 'network') throw Error('secret-alpha');
      return fail(code);
    });
    const results = await Promise.allSettled(
      Array.from({ length: 20 }, () => client.auth.authenticate()),
    );
    expect(calls).toHaveLength(1);
    expect(
      results.every(
        (r) =>
          r.status === 'rejected' &&
          (code === 'network'
            ? r.reason instanceof FactusNetworkError
            : r.reason.status === code),
      ),
    ).toBe(true);
    expect(results[0].reason.stack).not.toContain('secret-alpha');
    await expect(client.auth.authenticate()).resolves.toMatchObject({
      authenticated: true,
    });
  },
);
test('20 consultas concurrentes por empresa, rotación y configuración inmutable', async () => {
  let now = 100000;
  jest.spyOn(Date, 'now').mockImplementation(() => now);
  function tenant(id) {
    let n = 0;
    const config = settings(id);
    const fetch = jest.fn(async (url, init) => {
      if (url.pathname === '/v2/companies') {
        expect(init.headers.get('authorization')).toBe(
          'Bearer ' + id + '-access-' + n,
        );
        return Response.json({ fixture: id });
      }
      expect(init.body.get('client_id')).toBe(id);
      if (n) {
        expect(init.headers.get('authorization')).toBe(
          'Bearer ' + id + '-access-' + n,
        );
        expect(Object.fromEntries(init.body)).toEqual({
          grant_type: 'refresh_token',
          client_id: id,
          client_secret: 'secret-' + id,
          refresh_token: id + '-refresh-' + n,
        });
      }
      return Response.json(token(id, ++n, 4));
    });
    const client = new FactusClient({ ...config, fetch });
    return { client, count: () => n };
  }
  const a = tenant('alpha'),
    b = tenant('beta');
  for (let cycle = 1; cycle <= 3; cycle++) {
    const list = await Promise.all(
      Array.from({ length: 20 }, () =>
        Promise.all([a.client.companies.get(), b.client.companies.get()]),
      ),
    );
    expect(
      list.every(
        ([left, right]) => left.fixture === 'alpha' && right.fixture === 'beta',
      ),
    ).toBe(true);
    expect(a.count()).toBe(cycle);
    expect(b.count()).toBe(cycle);
    now += 1000;
    await a.client.auth.authenticate();
    expect(a.count()).toBe(cycle);
    now += 1000;
  }
  now += 10000;
  expect(a.client.auth.getStatus().authenticated).toBe(false);
  a.client.auth.clear();
  expect(b.client.auth.getStatus().hasRefreshToken).toBe(true);
});
test('copia identidad y opciones al construir', async () => {
  const input = {
    ...settings(),
    fetch: jest.fn(async () => Response.json(token())),
  };
  const client = new FactusClient(input);
  const original = input.fetch;
  input.fetch = () => {
    throw Error();
  };
  input.clientId = 'beta';
  await client.auth.authenticate();
  expect(original.mock.calls[0][1].body.get('client_id')).toBe('alpha');
});
test.each([400, 401])(
  'invalid_grant permite un único password posterior (%i)',
  async (status) => {
    const { client, calls } = fixture((_, n) =>
      n === 1
        ? Response.json(token())
        : fail(n === 2 ? status : 401, 'invalid_grant'),
    );
    await client.auth.authenticate();
    await expect(
      client.auth.authenticate({ force: true }),
    ).rejects.toMatchObject({ status: 401 });
    expect(calls.map((c) => c.form.grant_type)).toEqual([
      'password',
      'refresh_token',
      'password',
    ]);
    expect(client.auth.getStatus().hasRefreshToken).toBe(false);
  },
);
test.each([400, 401, 429, 503, 'network'])(
  'fallo de refresh ambiguo o transitorio sin fallback %#',
  async (code) => {
    const { client, calls } = fixture((_, n) => {
      if (n === 1) return Response.json(token());
      if (code === 'network') throw Error();
      return fail(code);
    });
    await client.auth.authenticate();
    await expect(client.auth.authenticate({ force: true })).rejects.toThrow();
    expect(calls).toHaveLength(2);
  },
);
test('401 tardío reutiliza la sesión nueva', async () => {
  const started = gate(),
    late = gate();
  let grants = 0,
    reads = 0;
  const { client } = fixture((call) => {
    if (call.form.grant_type) return Response.json(token('alpha', ++grants));
    if (++reads === 1) {
      started.resolve();
      return late.promise;
    }
    if (reads === 2) return fail(401);
    return Response.json({ ok: true });
  });
  const first = client.companies.get();
  await started.promise;
  await client.companies.get();
  late.resolve(fail(401));
  await first;
  expect(grants).toBe(2);
  expect(reads).toBe(4);
  expect(client.auth.getStatus().authenticated).toBe(true);
});
test.each(['GET', 'POST', 'PUT', 'PATCH', 'DELETE'])(
  'límite de repetición para %s',
  async (method) => {
    const { client, calls } = fixture((call, n) =>
      call.form.grant_type ? Response.json(token('alpha', n)) : fail(401),
    );
    await expect(
      client.request('resource', { method, protected: true }),
    ).rejects.toMatchObject({ status: 401 });
    expect(calls.filter((c) => c.path === '/resource')).toHaveLength(
      method === 'GET' ? 2 : 1,
    );
    expect(client.auth.getStatus().authenticated).toBe(false);
  },
);
test('clear durante intercambio descarta respuesta tardía', async () => {
  const waiting = gate();
  const { client } = fixture((_, n) =>
    n === 1 ? waiting.promise : Response.json(token('alpha', 2)),
  );
  const first = client.auth.authenticate();
  client.auth.clear();
  await client.auth.authenticate();
  waiting.resolve(Response.json(token()));
  await expect(first).rejects.toBeInstanceOf(FactusCancelledError);
  expect(client.auth.getStatus().authenticated).toBe(true);
});
test('empresa rechaza contenido sensible anidado', async () => {
  const { client } = fixture((call) =>
    Response.json(
      call.form.grant_type
        ? token()
        : { nested: { value: 'Bearer alpha-access-1' } },
    ),
  );
  await expect(client.companies.get()).rejects.toBeInstanceOf(
    FactusResponseError,
  );
});
test('destino externo bloqueado antes de entregar credenciales', async () => {
  const { client, calls } = fixture(() => Response.json(token()), {
    ...settings(),
    baseUrl: 'https://example.test',
  });
  await expect(client.auth.authenticate()).rejects.toBeInstanceOf(
    FactusConfigError,
  );
  expect(calls).toHaveLength(0);
});
test('refresh expirado permite recuperar por password y continuar con el token nuevo', async () => {
  const { client, calls } = fixture((call, n) => {
    if (n === 2) return fail(400, 'invalid_grant');
    if (call.path === '/v2/companies') {
      expect(call.headers.get('authorization')).toBe('Bearer alpha-access-3');
      return Response.json({ fixture: 'ok' });
    }
    return Response.json(token('alpha', n));
  });
  await client.auth.authenticate();
  await client.auth.authenticate({ force: true });
  await client.companies.get();
  expect(calls.slice(0, 3).map((c) => c.form.grant_type)).toEqual([
    'password',
    'refresh_token',
    'password',
  ]);
});
test('conserva refresh previo cuando la renovación omite el campo', async () => {
  const { client, calls } = fixture((_, n) => {
    const data = token('alpha', n);
    if (n > 1) delete data.refresh_token;
    return Response.json(data);
  });
  await client.auth.authenticate();
  await client.auth.authenticate({ force: true });
  await client.auth.authenticate({ force: true });
  expect(calls[2].form.refresh_token).toBe('alpha-refresh-1');
});
