import { normalizeConfig } from './config.js';
import {
  FactusCancelledError,
  FactusConfigError,
  FactusHttpError,
  FactusNetworkError,
  FactusResponseError,
  FactusTimeoutError,
} from './errors.js';
import type {
  FactusConfig,
  FactusRequest,
  HttpMethod,
  ResponseType,
} from './types.js';

const methods = new Set<HttpMethod>(['GET', 'POST', 'PUT', 'PATCH', 'DELETE']);
const formats = new Set<ResponseType>(['auto', 'json', 'text', 'binary']);

function requestUrl(base: URL, path: string, query: FactusRequest['query']) {
  if (
    typeof path !== 'string' ||
    !path ||
    path.trim() !== path ||
    /[\\?#\s]/.test(path) ||
    path.startsWith('//') ||
    /^[a-z][a-z\d+.-]*:/i.test(path)
  ) {
    throw new FactusConfigError(
      'Se requiere una ruta relativa sin consulta ni fragmento.',
    );
  }
  const url = new URL('./' + path.replace(/^\//, ''), base);
  if (url.origin !== base.origin || !url.pathname.startsWith(base.pathname)) {
    throw new FactusConfigError('La ruta excede la base configurada.');
  }
  if (query instanceof URLSearchParams) url.search = query.toString();
  else
    for (const [key, value] of Object.entries(query ?? {}))
      url.searchParams.append(key, String(value));
  return url;
}

function payload(options: FactusRequest, headers: Headers, method: HttpMethod) {
  if (options.json === undefined && options.form === undefined) return;
  if (
    method === 'GET' ||
    (options.json !== undefined && options.form !== undefined)
  ) {
    throw new FactusConfigError('Cuerpo incompatible con la solicitud.');
  }
  if (options.form !== undefined) {
    headers.set(
      'Content-Type',
      'application/x-www-form-urlencoded;charset=UTF-8',
    );
    return new URLSearchParams(options.form);
  }
  headers.set('Content-Type', 'application/json');
  const json = JSON.stringify(options.json);
  if (json === undefined) throw new FactusConfigError('JSON inválido.');
  return json;
}

function prepare(
  base: URL,
  path: string,
  options: FactusRequest,
  method: HttpMethod,
) {
  try {
    const url = requestUrl(base, path, options.query);
    const headers = new Headers(options.headers);
    if (headers.has('host')) throw new FactusConfigError('Host reservado.');
    return { url, headers, body: payload(options, headers, method) };
  } catch {
    throw new FactusConfigError('Ruta, encabezados o cuerpo inválidos.');
  }
}

export class FactusClient {
  readonly #config: ReturnType<typeof normalizeConfig>;
  constructor(config: FactusConfig = {}) {
    this.#config = normalizeConfig(config);
  }

  request(
    path: string,
    options: FactusRequest & { responseType: 'binary' },
  ): Promise<ArrayBuffer | undefined>;
  request(
    path: string,
    options: FactusRequest & { responseType: 'text' },
  ): Promise<string | undefined>;
  request<T = unknown>(
    path: string,
    options: FactusRequest & { responseType: 'json' },
  ): Promise<T | undefined>;
  request(path: string, options?: FactusRequest): Promise<unknown>;
  async request(path: string, options: FactusRequest = {}): Promise<unknown> {
    const { method = 'GET', responseType = 'auto', signal } = options;
    if (
      !methods.has(method) ||
      !formats.has(responseType) ||
      (signal !== undefined && !(signal instanceof AbortSignal))
    ) {
      throw new FactusConfigError('Método, formato o señal inválidos.');
    }
    const { base, transport, timeoutMs } = this.#config;
    const { url, headers, body } = prepare(base, path, options, method);
    // Los segmentos libres pueden contener identificadores o secretos.
    const context = {
      method,
      path: url.pathname.replace(/[^/]+/g, ':segment'),
      status: undefined as number | undefined,
    };
    const timer = new AbortController();
    const deadline = setTimeout(() => timer.abort(), timeoutMs);
    const combined = signal
      ? AbortSignal.any([signal, timer.signal])
      : timer.signal;
    let response: Response;
    let jsonText: string | undefined;
    try {
      combined.throwIfAborted();
      response = await transport(url, {
        method,
        headers,
        body,
        signal: combined,
        redirect: 'manual',
        credentials: 'omit',
      });
      context.status = response.status;
      if (!response.ok) {
        void response.body?.cancel().catch(() => undefined);
      } else if (
        response.status === 204 ||
        response.status === 205 ||
        !response.body
      ) {
        return undefined;
      } else {
        const mime =
          response.headers
            .get('content-type')
            ?.split(';')[0]
            .trim()
            .toLowerCase() ?? '';
        const json =
          responseType === 'json' ||
          (responseType === 'auto' &&
            (mime === 'application/json' || mime.endsWith('+json')));
        const binary =
          responseType === 'binary' ||
          (responseType === 'auto' &&
            !!mime &&
            !json &&
            !mime.startsWith('text/'));
        const data = binary
          ? await response.arrayBuffer()
          : await response.text();
        if (!json || typeof data !== 'string') return data;
        jsonText = data;
      }
    } catch {
      if (combined.aborted) {
        if (signal?.aborted && combined.reason === signal.reason)
          throw new FactusCancelledError('Solicitud cancelada.', context);
        throw new FactusTimeoutError(
          'Se agotó el tiempo de la solicitud.',
          context,
        );
      }

      throw new FactusNetworkError(
        'Falló el transporte de la solicitud.',
        context,
      );
    } finally {
      clearTimeout(deadline);
    }
    if (jsonText !== undefined) {
      try {
        return JSON.parse(jsonText) as unknown;
      } catch {
        throw new FactusResponseError('Respuesta JSON inválida.', context);
      }
    }
    throw new FactusHttpError(
      'El servidor respondió con HTTP ' + response.status + '.',
      context,
    );
  }
}
