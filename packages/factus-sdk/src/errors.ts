import type { HttpMethod } from './types.js';

interface Context {
  method?: HttpMethod;
  path?: string;
  status?: number;
}

export class FactusError extends Error {
  readonly code: string = 'FACTUS_ERROR';
  readonly method?: HttpMethod;
  readonly path?: string;
  readonly status?: number;

  constructor(message: string, context: Context = {}) {
    super(message);
    this.name = new.target.name;
    this.method = context.method;
    this.path = context.path;
    this.status = context.status;
  }
}

export class FactusConfigError extends FactusError {
  override readonly code = 'FACTUS_CONFIG';
}

export class FactusHttpError extends FactusError {
  override readonly code = 'FACTUS_HTTP';
}

export class FactusTimeoutError extends FactusError {
  override readonly code = 'FACTUS_TIMEOUT';
}

export class FactusNetworkError extends FactusError {
  override readonly code = 'FACTUS_NETWORK';
}

export class FactusResponseError extends FactusError {
  override readonly code = 'FACTUS_RESPONSE';
}

export class FactusCancelledError extends FactusError {
  override readonly code = 'FACTUS_CANCELLED';
}
