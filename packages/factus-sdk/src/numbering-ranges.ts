import type { TokenManager } from './auth.js';
import { FactusConfigError, FactusResponseError } from './errors.js';
import { CatalogService } from './catalogs.js';

export interface NumberingRange {
  id: number;
  document: string;
  document_name?: string;
  prefix: string;
  resolution_number: string | null;
  from: number | null;
  to: number | null;
  current: number;
  start_date: string | null;
  end_date: string | null;
  technical_key?: string | null;
  is_expired: boolean;
  is_active: boolean;
  is_external?: boolean;
  deleted_at?: string | null;
}
export interface DianNumberingRange {
  resolution_number: string;
  prefix: string;
  from: string;
  to: string;
  start_date: string;
  end_date: string;
  technical_key?: string | null;
}
export interface NumberingRangeFilters {
  id?: number;
  document?: string;
  resolution_number?: string;
  is_active?: 0 | 1;
  trashed?: 'with' | 'only';
  page?: number;
}
export interface Pagination {
  total: number;
  per_page: number;
  current_page: number;
  last_page: number;
  from: number | null;
  to: number | null;
}
export interface NumberingRangeListResponse {
  data: NumberingRange[];
  pagination: Pagination;
}
export interface NumberingRangeDetailResponse {
  data: NumberingRange & { document_name: string };
}

function invalid(): never {
  throw new FactusResponseError('Respuesta de rangos de numeración inválida.');
}
function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    return invalid();
  return value as Record<string, unknown>;
}
function array(v: unknown): unknown[] {
  return Array.isArray(v) ? v : invalid();
}
function str(v: unknown) {
  return typeof v === 'string' ? v : invalid();
}
function integer(v: unknown) {
  return typeof v === 'number' && Number.isSafeInteger(v) && v >= 0
    ? v
    : invalid();
}
function flag(v: unknown) {
  if (v === true || v === 1) return true;
  if (v === false || v === 0) return false;
  return invalid();
}
function nullable<T>(v: unknown, parse: (v: unknown) => T): T | null {
  return v === null ? null : parse(v);
}
function validDate(v: string) {
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(v) &&
    !Number.isNaN(Date.parse(v)) &&
    new Date(v).toISOString().startsWith(v)
  );
}
function date(v: unknown) {
  return typeof v === 'string' && validDate(v) ? v : invalid();
}
function range(value: unknown): NumberingRange {
  const r = record(value);
  return {
    id: integer(r.id),
    document: str(r.document),
    prefix: str(r.prefix),
    resolution_number: nullable(r.resolution_number, str),
    from: nullable(r.from, integer),
    to: nullable(r.to, integer),
    current: integer(r.current),
    start_date: nullable(r.start_date, date),
    end_date: nullable(r.end_date, date),
    is_active: flag(r.is_active),
    is_expired: flag(r.is_expired),
    ...(r.technical_key !== undefined && {
      technical_key: nullable(r.technical_key, str),
    }),
    ...(r.deleted_at !== undefined && {
      deleted_at: nullable(r.deleted_at, str),
    }),
    ...(r.is_external !== undefined && { is_external: flag(r.is_external) }),
  };
}
function digits(v: unknown) {
  return typeof v === 'string' && /^\d+$/.test(v) ? v : invalid();
}
function dian(value: unknown): DianNumberingRange {
  const r = record(value);
  return {
    prefix: str(r.prefix),
    resolution_number: str(r.resolution_number),
    from: digits(r.from),
    to: digits(r.to),
    start_date: date(r.start_date),
    end_date: date(r.end_date),
    ...(r.technical_key !== undefined && {
      technical_key: nullable(r.technical_key, str),
    }),
  };
}
const positive = (v: unknown) =>
  typeof v === 'number' && Number.isSafeInteger(v) && v > 0;
function query(filters: NumberingRangeFilters) {
  const result = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value === undefined) continue;
    let valid = false;
    switch (key) {
      case 'page':
      case 'id':
        valid = positive(value);
        break;
      case 'document':
        valid =
          typeof value === 'string' &&
          new CatalogService().numberingDocumentTypes({ code: value })
            .length === 1;
        break;
      case 'resolution_number':
        valid = typeof value === 'string' && /^\d+$/.test(value);
        break;
      case 'is_active':
        valid = value === 0 || value === 1;
        break;
      case 'trashed':
        valid = value === 'with' || value === 'only';
        break;
    }
    if (!valid) throw new FactusConfigError('Filtro de rangos inválido.');
    result.set(key === 'page' ? key : 'filter[' + key + ']', String(value));
  }
  return result;
}

export function numberingRangeService(tokens: TokenManager) {
  const base = 'v2/numbering-ranges';
  async function get(suffix: string, params?: URLSearchParams) {
    const envelope = record(
      await tokens.protectedRequest(base + suffix, {
        responseType: 'json',
        headers: { Accept: 'application/json' },
        query: params,
      }),
    );
    return envelope.data;
  }
  return Object.freeze({
    async list(
      filters: NumberingRangeFilters = {},
    ): Promise<NumberingRangeListResponse> {
      const payload = record(await get('', query(filters)));
      const p = record(payload.pagination);
      return {
        data: array(payload.data).map(range),
        pagination: {
          total: integer(p.total),
          per_page: integer(p.per_page),
          current_page: integer(p.current_page),
          last_page: integer(p.last_page),
          from: nullable(p.from, integer),
          to: nullable(p.to, integer),
        },
      };
    },
    async findById(id: number): Promise<NumberingRangeDetailResponse> {
      if (!positive(id)) throw new FactusConfigError('ID de rango inválido.');
      const payload = record(await get('/' + id));
      const data = range(payload);
      if (data.id !== id) return invalid();
      return { data: { ...data, document_name: str(payload.document_name) } };
    },
    async listDian(): Promise<DianNumberingRange[]> {
      return array(await get('/dian')).map(dian);
    },
  });
}

export function evaluateNumberingRange(
  range: NumberingRange,
  expectedDocument?: string,
  today = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Bogota',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date()),
) {
  if (!validDate(today))
    throw new FactusConfigError('Fecha de evaluación inválida.');
  const reasons: string[] = [];
  if (!range.is_active) reasons.push('inactive');
  if (range.deleted_at != null) reasons.push('deleted');
  if (range.is_external) reasons.push('external');
  if (range.is_expired || (range.end_date && range.end_date < today))
    reasons.push('expired');
  if (range.start_date && range.start_date > today) reasons.push('not_started');
  if (range.to !== null && range.current > range.to) reasons.push('exhausted');
  if (range.from !== null && range.current < range.from)
    reasons.push('below_start');
  if (expectedDocument) {
    const [type] = new CatalogService().numberingDocumentTypes({
      code: expectedDocument,
    });
    // El ejemplo del listado y el sandbox usan dos nombres para el rango 21.
    const invoiceLabel =
      expectedDocument === '21' &&
      range.document === 'Factura electrónica de venta';
    if (
      !type ||
      (range.document !== expectedDocument &&
        range.document !== type.name &&
        !invoiceLabel)
    )
      reasons.push('document_mismatch');
  }
  return { potentiallyUsable: reasons.length === 0, reasons };
}
