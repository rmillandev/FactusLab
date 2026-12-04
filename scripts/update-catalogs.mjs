import { writeFile } from 'node:fs/promises';

const base = 'https://developers.factus.com.co/tablas-de-referencia/';
const tables = {
  identificationTypes: 'códigos-de-tipos-de-documentos-de-identidad',
  legalOrganizations: 'código-de-tipos-de-organizaciones',
  tributes: 'códigos-de-tributos-clientes',
  taxes: 'códigos-de-impuestos',
  withholdingTaxes: 'códigos-de-retenciones',
  paymentForms: 'códigos-de-formas-de-pago',
  paymentMethods: 'códigos-de-métodos-de-pago',
  documentTypes: 'códigos-de-tipos-de-documentos-para-la-factura',
  numberingDocumentTypes:
    'códigos-de-tipos-de-documento-para-los-rangos-de-numeración',
  operationTypes: 'códigos-de-tipos-de-operación',
  fiscalResponsibilities: 'responsabilidades-fiscales',
  productStandards: 'códigos-de-estándar-de-identificación-del-producto',
  creditNoteReasons: 'códigos-de-corrección-notas-crédito',
  debitNoteReasons: 'códigos-de-corrección-notas-débito',
  creditNoteOperationTypes: 'códigos-de-tipos-de-operación-notas-crédito',
  debitNoteOperationTypes: 'códigos-de-tipos-de-operación-notas-débito',
};

async function page(slug) {
  const response = await fetch(base + slug + '/', { redirect: 'error' });
  if (!response.ok) throw Error(slug + ': ' + response.status);
  return response.text();
}

function plain(html) {
  return html
    .replace(/<[^>]+>/g, '')
    .replace(
      /&(amp|lt|gt|quot|apos|#39|#x27|nbsp);/g,
      (_, entity) =>
        ({
          amp: '&',
          lt: '<',
          gt: '>',
          quot: '"',
          apos: "'",
          '#39': "'",
          '#x27': "'",
          nbsp: ' ',
        })[entity],
    )
    .trim();
}

const data = {};
const html = await page('tablas');
for (const [key, anchor] of Object.entries(tables)) {
  const section = html.split('id="' + anchor + '"')[1]?.split(/<h[2-6]\b/)[0];
  const table = section?.match(/<table\b[^>]*>(.*?)<\/table>/s)?.[1];
  if (!table) throw Error(anchor);
  data[key] = [...table.matchAll(/<tr\b[^>]*>(.*?)<\/tr>/gs)].flatMap(
    ([, row]) => {
      const cells = [...row.matchAll(/<td\b[^>]*>(.*?)<\/td>/gs)].map((m) =>
        plain(m[1]),
      );
      if (!cells.length) return [];
      if (cells.length !== 2) throw Error(anchor);
      return [{ code: cells[0], name: cells[1] }];
    },
  );
}

for (const [key, slug, property] of [
  ['countries', 'countries', 'countries'],
  ['municipalities', 'municipios', 'municipalities'],
  ['measurementUnits', 'unit-measures', 'unitMeasures'],
  ['currencies', 'currency', null],
]) {
  const block = (await page(slug)).match(/<pre\b[^>]*>(.*?)<\/pre>/s);
  if (!block) throw Error(slug);
  const json = JSON.parse(plain(block[1]));
  data[key] = property ? json[property] : json;
}
const departments = new Map();
for (const { department } of data.municipalities) {
  const prev = departments.get(department.code);
  if (prev && prev.name !== department.name)
    throw Error('Departamento inconsistente');
  departments.set(department.code, department);
}
data.departments = [...departments.values()];
// La tabla oficial puede asignar varios nombres al mismo código.
const units = new Map();
for (const { code, name } of data.measurementUnits) {
  const unit = units.get(code);
  if (!unit) units.set(code, { code, name, aliases: [] });
  else if (unit.name !== name && !unit.aliases.includes(name))
    unit.aliases.push(name);
}
data.measurementUnits = [...units.values()];
for (const [key, rows] of Object.entries(data)) {
  if (
    !rows.length ||
    rows.some(
      (r) =>
        typeof r.code !== 'string' ||
        !r.code ||
        typeof r.name !== 'string' ||
        !r.name,
    ) ||
    new Set(rows.map((r) => r.code)).size !== rows.length
  )
    throw Error('Revisar catálogo: ' + key);
  console.log(key, rows.length);
}
// TypeScript empaqueta los mismos datos en ambas entradas sin cargar archivos externos.
const lines = Object.entries(data).map(
  ([key, rows]) =>
    '  ' +
    key +
    ': [\n' +
    rows.map((r) => '    ' + JSON.stringify(r) + ',').join('\n') +
    '\n  ],',
);
const date = new Date().toISOString().slice(0, 10);
await writeFile(
  new URL('../packages/factus-sdk/src/catalog-data.ts', import.meta.url),
  '// Generado por scripts/update-catalogs.mjs desde ' +
    base +
    ' el ' +
    date +
    '\n// prettier-ignore\nexport const records = {\n' +
    lines.join('\n') +
    '\n};\n',
);
