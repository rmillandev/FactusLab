import {
  FactusCancelledError,
  FactusConfigError,
  FactusHttpError,
  FactusResponseError,
} from './errors.js';
import type { FactusConfig, FactusRequest } from './types.js';

export interface AuthStatus {
  authenticated: boolean;
  expiresAt: string | null;
  expiresInSeconds: number;
  hasRefreshToken: boolean;
}

export interface FactusAuth {
  authenticate(options?: { force?: boolean }): Promise<AuthStatus>;
  getStatus(): AuthStatus;
  clear(): void;
}

type Send = (
  path: string,
  options: FactusRequest,
  refresh?: boolean,
) => Promise<unknown>;

interface Session {
  access: string;
  refresh: string;
  expires: number;
  renewAt: number;
  rejected: boolean;
}

export class InvalidRefreshGrant extends FactusHttpError {}

function parseSession(
  value: unknown,
  started: number,
  margin: number,
  previous?: Session,
): Session {
  const data = value as Record<string, unknown> | null;
  const ttl = data?.expires_in;
  const refresh =
    data?.refresh_token === undefined ? previous?.refresh : data.refresh_token;
  if (
    typeof ttl !== 'number' ||
    !Number.isSafeInteger(ttl) ||
    ttl <= 0 ||
    started + ttl * 1000 > 8.64e15 ||
    typeof data?.token_type !== 'string' ||
    data.token_type.toLowerCase() !== 'bearer' ||
    typeof data.access_token !== 'string' ||
    !/^[A-Za-z0-9._~+/-]+=*$/.test(data.access_token) ||
    typeof refresh !== 'string' ||
    !refresh.trim()
  ) {
    throw new FactusResponseError('Respuesta OAuth inválida.');
  }
  const expires = started + ttl * 1000;
  return {
    access: data.access_token,
    refresh,
    expires,
    renewAt: expires - Math.min(margin, ttl * 500),
    rejected: false,
  };
}

export class TokenManager {
  #session?: Session;
  #pending?: Promise<Session>;
  #generation = 0;
  readonly #config: FactusConfig;
  readonly #send: Send;
  constructor(config: FactusConfig, send: Send) {
    this.#config = config;
    this.#send = send;
  }

  clear() {
    this.#generation++;
    this.#session = undefined;
    this.#pending = undefined;
  }

  status(): AuthStatus {
    const s = this.#session;
    const seconds = s
      ? Math.max(0, Math.ceil((s.expires - Date.now()) / 1000))
      : 0;
    return {
      authenticated: !!s && !s.rejected && seconds > 0,
      expiresAt: s ? new Date(s.expires).toISOString() : null,
      expiresInSeconds: seconds,
      hasRefreshToken: !!s,
    };
  }

  async authenticate(force = false) {
    await this.#acquire(force);
    return this.status();
  }

  async protectedRequest(
    path: string,
    options: FactusRequest,
    validate?: (
      result: unknown,
      secrets: readonly (string | undefined)[],
    ) => void,
  ): Promise<unknown> {
    const generation = this.#generation;
    let headers: Headers;
    try {
      headers = new Headers(options.headers);
    } catch {
      throw new FactusConfigError('Encabezados inválidos.');
    }
    for (let attempt = 0; ; attempt++) {
      if (options.signal?.aborted)
        throw new FactusCancelledError('Solicitud cancelada.');
      const session = await this.#acquire(false);
      if (generation !== this.#generation)
        throw new FactusCancelledError('Sesión borrada.');
      headers.set('Authorization', 'Bearer ' + session.access);
      try {
        const result = await this.#send(path, { ...options, headers });
        validate?.(result, [
          session.access,
          session.refresh,
          this.#config.clientSecret,
          this.#config.password,
        ]);
        return result;
      } catch (error) {
        if (!(error instanceof FactusHttpError) || error.status !== 401)
          throw error;
        if (this.#session === session) session.rejected = true;
        if (
          attempt ||
          (options.method ?? 'GET') !== 'GET' ||
          generation !== this.#generation
        )
          throw error;
      }
    }
  }

  #acquire(force: boolean): Promise<Session> {
    if (this.#pending) return this.#pending;
    const s = this.#session;
    if (!force && s && !s.rejected && Date.now() < s.renewAt)
      return Promise.resolve(s);
    const generation = this.#generation;
    const flight = this.#exchange(s, generation)
      .then((next) => {
        if (generation !== this.#generation)
          throw new FactusCancelledError('Sesión borrada.');
        this.#session = next;
        return next;
      })
      .finally(() => {
        if (this.#pending === flight) this.#pending = undefined;
      });
    this.#pending = flight;
    return flight;
  }

  async #exchange(
    previous: Session | undefined,
    generation: number,
  ): Promise<Session> {
    const {
      clientId,
      clientSecret,
      username,
      password,
      refreshMarginSeconds = 60,
    } = this.#config;
    if (!clientId || !clientSecret || !username || !password)
      throw new FactusConfigError('Faltan credenciales de Factus.');
    const form = { client_id: clientId, client_secret: clientSecret };
    const headers = { Accept: 'application/json' };
    if (previous) {
      const started = Date.now();
      try {
        const value = await this.#send(
          'oauth/token',
          {
            method: 'POST',
            responseType: 'json',
            headers: { ...headers, Authorization: 'Bearer ' + previous.access },
            form: {
              ...form,
              grant_type: 'refresh_token',
              refresh_token: previous.refresh,
            },
          },
          true,
        );
        return parseSession(
          value,
          started,
          refreshMarginSeconds * 1000,
          previous,
        );
      } catch (error) {
        if (
          !(error instanceof InvalidRefreshGrant) ||
          generation !== this.#generation
        )
          throw error;
        this.#session = undefined;
      }
    }
    const started = Date.now();
    const value = await this.#send('oauth/token', {
      method: 'POST',
      responseType: 'json',
      headers,
      form: { ...form, grant_type: 'password', username, password },
    });
    return parseSession(value, started, refreshMarginSeconds * 1000);
  }
}
