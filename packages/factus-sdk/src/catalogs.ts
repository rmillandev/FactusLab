import { records } from './catalog-data.js';

export interface CatalogRecord {
  readonly code: string;
  readonly name: string;
}
export interface Municipality extends CatalogRecord {
  readonly department: CatalogRecord;
}
export interface MeasurementUnit extends CatalogRecord {
  readonly aliases: readonly string[];
}
export interface CatalogFilters {
  code?: string;
  name?: string;
}
export interface MunicipalityFilters extends CatalogFilters {
  departmentCode?: string;
}

function normalize(s: string) {
  return s.trim().normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}
function lookup<T extends CatalogRecord>(
  rows: readonly T[],
  filters: CatalogFilters,
  names: (r: T) => readonly string[] = (r) => [r.name],
): readonly T[] {
  const { code, name } = filters;
  if (code === undefined && name === undefined) return rows;
  return Object.freeze(
    rows.filter(
      (r) =>
        (code === undefined || normalize(r.code) === normalize(code)) &&
        (!name || names(r).some((n) => normalize(n).includes(normalize(name)))),
    ),
  );
}
for (const unit of records.measurementUnits) Object.freeze(unit.aliases);
for (const municipality of records.municipalities)
  Object.freeze(municipality.department);
for (const rows of Object.values(records)) {
  for (const row of rows) Object.freeze(row);
  Object.freeze(rows);
}
Object.freeze(records);

export class CatalogService {
  countries(filters: CatalogFilters = {}): readonly CatalogRecord[] {
    return lookup(records.countries, filters);
  }
  departments(filters: CatalogFilters = {}): readonly CatalogRecord[] {
    return lookup(records.departments, filters);
  }
  municipalities(filters: MunicipalityFilters = {}): readonly Municipality[] {
    const rows = lookup(records.municipalities, filters);
    return filters.departmentCode === undefined
      ? rows
      : Object.freeze(
          rows.filter((r) => r.department.code === filters.departmentCode),
        );
  }
  measurementUnits(filters: CatalogFilters = {}): readonly MeasurementUnit[] {
    return lookup(records.measurementUnits, filters, (r) => [
      r.name,
      ...r.aliases,
    ]);
  }
  identificationTypes(filters: CatalogFilters = {}): readonly CatalogRecord[] {
    return lookup(records.identificationTypes, filters);
  }
  legalOrganizations(filters: CatalogFilters = {}): readonly CatalogRecord[] {
    return lookup(records.legalOrganizations, filters);
  }
  tributes(filters: CatalogFilters = {}): readonly CatalogRecord[] {
    return lookup(records.tributes, filters);
  }
  taxes(filters: CatalogFilters = {}): readonly CatalogRecord[] {
    return lookup(records.taxes, filters);
  }
  withholdingTaxes(filters: CatalogFilters = {}): readonly CatalogRecord[] {
    return lookup(records.withholdingTaxes, filters);
  }
  paymentForms(filters: CatalogFilters = {}): readonly CatalogRecord[] {
    return lookup(records.paymentForms, filters);
  }
  paymentMethods(filters: CatalogFilters = {}): readonly CatalogRecord[] {
    return lookup(records.paymentMethods, filters);
  }
  documentTypes(filters: CatalogFilters = {}): readonly CatalogRecord[] {
    return lookup(records.documentTypes, filters);
  }
  numberingDocumentTypes(
    filters: CatalogFilters = {},
  ): readonly CatalogRecord[] {
    return lookup(records.numberingDocumentTypes, filters);
  }
  operationTypes(filters: CatalogFilters = {}): readonly CatalogRecord[] {
    return lookup(records.operationTypes, filters);
  }
  fiscalResponsibilities(
    filters: CatalogFilters = {},
  ): readonly CatalogRecord[] {
    return lookup(records.fiscalResponsibilities, filters);
  }
  productStandards(filters: CatalogFilters = {}): readonly CatalogRecord[] {
    return lookup(records.productStandards, filters);
  }
  currencies(filters: CatalogFilters = {}): readonly CatalogRecord[] {
    return lookup(records.currencies, filters);
  }
  creditNoteReasons(filters: CatalogFilters = {}): readonly CatalogRecord[] {
    return lookup(records.creditNoteReasons, filters);
  }
  debitNoteReasons(filters: CatalogFilters = {}): readonly CatalogRecord[] {
    return lookup(records.debitNoteReasons, filters);
  }
  creditNoteOperationTypes(
    filters: CatalogFilters = {},
  ): readonly CatalogRecord[] {
    return lookup(records.creditNoteOperationTypes, filters);
  }
  debitNoteOperationTypes(
    filters: CatalogFilters = {},
  ): readonly CatalogRecord[] {
    return lookup(records.debitNoteOperationTypes, filters);
  }
}
