export interface FactusConfig {
  baseUrl?: string;
  clientId?: string;
  clientSecret?: string;
  username?: string;
  password?: string;
  refreshMarginSeconds?: number;
  timeoutMs?: number;
  fetch?: typeof fetch;
}

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
export type ResponseType = 'auto' | 'json' | 'text' | 'binary';
export interface FactusRequest {
  protected?: boolean;
  method?: HttpMethod;
  query?: URLSearchParams | Record<string, string | number | boolean>;
  headers?: HeadersInit;
  json?: unknown;
  form?: URLSearchParams | Record<string, string>;
  responseType?: ResponseType;
  signal?: AbortSignal;
}
