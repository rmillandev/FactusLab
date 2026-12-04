import {
  BadRequestException,
  Controller,
  Get,
  NotFoundException,
  Param,
  PipeTransform,
  Query,
  UseFilters,
} from '@nestjs/common';
import { CatalogService, FactusClient } from '@noxusbyte/factus-sdk';
import type {
  NumberingRangeFilters,
  MunicipalityFilters,
  NumberingRange,
  DianNumberingRange,
} from '@noxusbyte/factus-sdk';
import { FactusLabFilter } from './factus.controller';

const catalogs = new CatalogService();
const methods = {
  countries: 'countries',
  departments: 'departments',
  municipalities: 'municipalities',
  'measurement-units': 'measurementUnits',
  'identification-types': 'identificationTypes',
  'legal-organizations': 'legalOrganizations',
  tributes: 'tributes',
  taxes: 'taxes',
  'withholding-taxes': 'withholdingTaxes',
  'payment-forms': 'paymentForms',
  'payment-methods': 'paymentMethods',
  'document-types': 'documentTypes',
  'numbering-document-types': 'numberingDocumentTypes',
  'operation-types': 'operationTypes',
  'fiscal-responsibilities': 'fiscalResponsibilities',
  'product-standards': 'productStandards',
  currencies: 'currencies',
  'credit-note-reasons': 'creditNoteReasons',
  'debit-note-reasons': 'debitNoteReasons',
  'credit-note-operation-types': 'creditNoteOperationTypes',
  'debit-note-operation-types': 'debitNoteOperationTypes',
} as const;
function bad(): never {
  throw new BadRequestException('Parámetros de consulta inválidos.');
}
function positive(value: unknown) {
  if (
    typeof value !== 'string' ||
    !/^\d+$/.test(value) ||
    !Number.isSafeInteger(Number(value)) ||
    Number(value) < 1
  )
    return bad();
  return Number(value);
}
class RangeQueryPipe implements PipeTransform {
  transform(query: Record<string, unknown>): NumberingRangeFilters {
    const filters: NumberingRangeFilters = {};
    for (const [key, value] of Object.entries(query)) {
      switch (key) {
        case 'id':
        case 'page':
          filters[key] = positive(value);
          break;
        case 'document':
          if (
            typeof value !== 'string' ||
            !catalogs.numberingDocumentTypes({ code: value }).length
          )
            return bad();
          filters.document = value;
          break;
        case 'resolution_number':
          if (typeof value !== 'string' || !/^\d+$/.test(value)) return bad();
          filters.resolution_number = value;
          break;
        case 'is_active':
          if (value !== '0' && value !== '1') return bad();
          filters.is_active = value === '0' ? 0 : 1;
          break;
        case 'trashed':
          if (value !== 'only' && value !== 'with') return bad();
          filters.trashed = value;
          break;
        default:
          return bad();
      }
    }
    return filters;
  }
}
class CatalogQueryPipe implements PipeTransform {
  transform(query: Record<string, unknown>): MunicipalityFilters {
    for (const [key, value] of Object.entries(query))
      if (
        !['code', 'name', 'departmentCode'].includes(key) ||
        typeof value !== 'string' ||
        !value.trim()
      )
        return bad();
    return query;
  }
}
@Controller('api/factus/catalogs')
export class CatalogController {
  @Get(':catalog')
  list(
    @Param('catalog') catalog: string,
    @Query(new CatalogQueryPipe()) filters: MunicipalityFilters,
  ) {
    if (!Object.hasOwn(methods, catalog))
      throw new NotFoundException('Catálogo desconocido.');
    if (filters.departmentCode !== undefined && catalog !== 'municipalities')
      return bad();
    return catalogs[methods[catalog as keyof typeof methods]](filters);
  }
}
function redact<T extends NumberingRange | DianNumberingRange>(row: T) {
  const result = { ...row };
  delete result.technical_key;
  return result;
}
function requireEmpty(query: Record<string, unknown>) {
  if (Object.keys(query).length) bad();
}
@Controller('api/factus/numbering-ranges')
@UseFilters(FactusLabFilter)
export class NumberingRangesController {
  constructor(private readonly client: FactusClient) {}
  @Get()
  async list(@Query(new RangeQueryPipe()) filters: NumberingRangeFilters) {
    const result = await this.client.numberingRanges.list(filters);
    return { ...result, data: result.data.map(redact) };
  }
  @Get('dian')
  async dian(@Query() query: Record<string, unknown>) {
    requireEmpty(query);
    return (await this.client.numberingRanges.listDian()).map(redact);
  }
  @Get(':id')
  async detail(
    @Param('id') id: string,
    @Query() query: Record<string, unknown>,
  ) {
    requireEmpty(query);
    const { data } = await this.client.numberingRanges.findById(positive(id));
    return { data: redact(data) };
  }
}
