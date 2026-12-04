import { FactusConfigError } from './errors.js';
import type { FactusConfig } from './types.js';

export function normalizeConfig(config: FactusConfig) {
  if (!config || typeof config !== 'object' || Array.isArray(config)) {
    throw new FactusConfigError('Configuración inválida.');
  }
  const {
    baseUrl = 'https://api-sandbox.factus.com.co',
    timeoutMs = 30000,
    fetch: transport = globalThis.fetch,
  } = config;
  if (typeof baseUrl !== 'string' || !URL.canParse(baseUrl)) {
    throw new FactusConfigError('baseUrl inválida.');
  }
  const base = new URL(baseUrl);
  if (
    base.protocol !== 'https:' ||
    base.username ||
    base.password ||
    /[?#]/.test(base.href)
  ) {
    throw new FactusConfigError(
      'baseUrl requiere HTTPS sin credenciales, consulta ni fragmento.',
    );
  }
  if (!base.pathname.endsWith('/')) base.pathname += '/';
  if (
    !Number.isSafeInteger(timeoutMs) ||
    timeoutMs < 1 ||
    timeoutMs > 2147483647
  ) {
    throw new FactusConfigError('timeoutMs fuera del intervalo admitido.');
  }
  if (typeof transport !== 'function')
    throw new FactusConfigError('fetch inválido.');
  const { clientId, clientSecret, username, password } = config;
  const credentials = [clientId, clientSecret, username, password];
  if (
    credentials.some((v) => v !== undefined) &&
    !credentials.every((v) => typeof v === 'string' && v.trim().length > 0)
  ) {
    throw new FactusConfigError(
      'Las cuatro credenciales deben proporcionarse juntas y con contenido.',
    );
  }
  const { refreshMarginSeconds = 60 } = config;
  if (!Number.isSafeInteger(refreshMarginSeconds) || refreshMarginSeconds < 0)
    throw new FactusConfigError('Margen de renovación inválido.');
  return {
    refreshMarginSeconds,
    base,
    timeoutMs,
    transport,
    clientId,
    clientSecret,
    username,
    password,
  };
}
