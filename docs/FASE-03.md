# Fase 03 · Catálogos y rangos de numeración

## Catálogos del SDK y del laboratorio

Instantánea del 4 de diciembre de 2026. Los datos son públicos y se distribuyen dentro de las dos entradas del SDK. Las páginas de países, municipios, unidades y monedas publican un bloque JSON completo. El actualizador extrae esos bloques y las tablas HTML por identificador de sección. Los departamentos se obtienen del departamento anidado en cada municipio. [Tablas](https://developers.factus.com.co/tablas-de-referencia/tablas/) · [Países](https://developers.factus.com.co/tablas-de-referencia/countries/) · [Municipios](https://developers.factus.com.co/tablas-de-referencia/municipios/) · [Unidades](https://developers.factus.com.co/tablas-de-referencia/unit-measures/) · [Monedas](https://developers.factus.com.co/tablas-de-referencia/currency/)

Cada fila de la tabla corresponde a un método de `new CatalogService()` o `factus.catalogs` y a una ruta GET bajo `/api/factus/catalogs/`.

| Método | Ruta | Códigos | Origen |
|---|---|---:|---|
| `countries()` | `countries` | 249 | JSON |
| `departments()` | `departments` | 33 | Municipios, derivado |
| `municipalities()` | `municipalities` | 1122 | JSON |
| `measurementUnits()` | `measurement-units` | 1089 | JSON |
| `identificationTypes()` | `identification-types` | 12 | Tabla HTML |
| `legalOrganizations()` | `legal-organizations` | 2 | Tabla HTML |
| `tributes()` | `tributes` | 2 | Tabla HTML |
| `taxes()` | `taxes` | 3 | Tabla HTML |
| `withholdingTaxes()` | `withholding-taxes` | 2 | Tabla HTML |
| `paymentForms()` | `payment-forms` | 2 | Tabla HTML |
| `paymentMethods()` | `payment-methods` | 10 | Tabla HTML |
| `documentTypes()` | `document-types` | 3 | Tabla HTML |
| `numberingDocumentTypes()` | `numbering-document-types` | 6 | Tabla HTML |
| `operationTypes()` | `operation-types` | 7 | Tabla HTML |
| `fiscalResponsibilities()` | `fiscal-responsibilities` | 5 | Tabla HTML |
| `productStandards()` | `product-standards` | 4 | Tabla HTML |
| `currencies()` | `currencies` | 178 | JSON |
| `creditNoteReasons()` | `credit-note-reasons` | 6 | Tabla HTML |
| `debitNoteReasons()` | `debit-note-reasons` | 4 | Tabla HTML |
| `creditNoteOperationTypes()` | `credit-note-operation-types` | 2 | Tabla HTML |
| `debitNoteOperationTypes()` | `debit-note-operation-types` | 2 | Tabla HTML |

Todas las consultas admiten `code` exacto y `name` parcial. La comparación ignora tildes y mayúsculas. Municipios admite además `departmentCode` exacto, por ejemplo `05`. Los resultados y sus datos anidados son de solo lectura. La fuente de unidades repite los códigos MGM, ONZ, PD y SO. Por código se conserva el primer nombre en `name` y los demás nombres oficiales distintos en `aliases`, también buscables. Las 1.093 filas de origen producen 1.089 códigos.

## Actualizar los datos

Desde la raíz, ejecutar `node scripts/update-catalogs.mjs` con acceso a la documentación pública. Revisar el diff de `packages/factus-sdk/src/catalog-data.ts`, la fecha, los códigos añadidos o retirados, los alias y los conteos por catálogo. Si la fuente cambió, actualizar los conteos esperados en `reference.test.cjs` y esta tabla después de comprobar el cambio en Factus. Ejecutar `pnpm test`, `pnpm build` y `pnpm --filter @noxusbyte/factus-sdk pack`. La actualización es una operación de mantenimiento explícita.

## Rangos del facturador

| SDK | GET local bajo /api/factus | Resultado |
|---|---|---|
| `numberingRanges.list(filters?)` | `/numbering-ranges` | `{data: NumberingRange[], pagination}` |
| `numberingRanges.findById(id)` | `/numbering-ranges/:id` | `{data: NumberingRange & {document_name: string}}` |
| `numberingRanges.listDian()` | `/numbering-ranges/dian` | `DianNumberingRange[]` |

Los nombres de los filtros locales coinciden con las propiedades del SDK. `id` y `page` son enteros positivos, `document` es el código de tipo de rango, `resolution_number` conserva sus dígitos, `is_active` acepta 0 o 1 y `trashed` acepta `with` u `only`. El SDK envía los cinco filtros con la sintaxis `filter[...]` y envía `page` en el nivel superior. Se comprobó `page=2` en el sandbox. El tamaño de página lo establece Factus. La API local responde 400 a filtros desconocidos. La paginación conserva total, tamaño, página actual, última página y límites. La API local excluye las claves técnicas y los enlaces de paginación del proveedor.

El listado real contiene `data.data` y `data.pagination` dentro del sobre de Factus. Su campo `document` contiene un nombre. El detalle identifica el tipo mediante un código textual y además devuelve `document_name`. En rangos de notas se observaron límites, fechas y resolución nulos. Los indicadores de estado llegaron como booleanos. DIAN devolvió un arreglo con los límites en cadenas y sin ID local ni consecutivo actual. Las claves técnicas pueden estar presentes en el resultado privado del SDK. [Listado](https://developers.factus.com.co/rangos-de-numeracion/facturación/obtener-rangos/) · [Detalle](https://developers.factus.com.co/rangos-de-numeracion/facturación/ver-rango/) · [DIAN](https://developers.factus.com.co/rangos-de-numeracion/facturación/rangos-asociados-al-software/)

## Selección por empresa y establecimiento

Usa una instancia de FactusClient por empresa y credenciales. Cada lectura protegida utiliza la sesión de esa instancia. El consumidor conserva la asociación entre empresa, establecimiento e ID seleccionado. La selección requiere conocer el establecimiento, incluso cuando varios rangos pasan la evaluación.

`evaluateNumberingRange(range, expectedDocument?, today?)` devuelve `{potentiallyUsable, reasons}`. Evalúa estado, eliminación, límites conocidos, fecha civil en Bogotá, expiración y tipo. Factus describe `current` como el siguiente número, por lo que `current === to` conserva un último número potencialmente disponible. Un límite o fecha nulos no aportan una restricción conocida. La documentación consultada muestra `is_external` sin precisar todas sus condiciones de uso. Como decisión conservadora, la utilidad marca esos rangos con `external` para revisión. La decisión definitiva corresponde a Factus al emitir. El código de la factura es `01`, mientras los rangos de venta, crédito y débito usan `21`, `22` y `23`.

## Prueba manual con Postman

1. Iniciar la API con `pnpm dev`. Importar la colección y el entorno de la carpeta `postman`. Seleccionar **FactusLab local**.
2. Ejecutar **Health**, luego **Catalogs → municipalities**. La consulta de ejemplo devuelve Medellín con código `05001`.
3. Ejecutar **Authentication → Auth Test** y **Numbering Ranges → List**. Verificar tipo, prefijo, resolución y establecimiento aplicable.
4. Copiar el ID elegido a la variable local `numberingRangeId`. Ejecutar **Detail**. **DIAN** consulta los rangos asociados al software.
5. Para repetir la verificación real del SDK desde la raíz, ejecutar `node --env-file=.env scripts/check-ranges-sandbox.mjs` tras compilar. Este script informa conteos y verifica página, detalle y filtro por ID. Las pruebas Jest habituales usan Fetch simulado.

## Informe de QA del 4 de diciembre de 2026

| Comando o comprobación | Resultado observado |
|---|---|
| `node scripts/update-catalogs.mjs` | 21 catálogos generados a partir de las fuentes públicas |
| `pnpm build` | SDK en ESM y CommonJS, y API NestJS compilados |
| `pnpm typecheck` y `pnpm lint` | Ambos finalizaron con código 0 |
| `pnpm test` | 115 pruebas del SDK, 1 unitaria de Nest y 7 e2e aprobadas |
| `pnpm --filter @noxusbyte/factus-sdk pack` | Archivo privado 0.1.0 generado localmente |
| Extracción con `tar -xzf` e importación por nombre de paquete con `node --input-type=module` y `node --input-type=commonjs` | 1.122 municipios desde ESM y 249 países desde CommonJS en el paquete extraído |
| `node --env-file=.env scripts/check-ranges-sandbox.mjs` | 6 rangos locales del facturador, detalle y filtro por ID correctos, página 2 confirmada y 1 rango DIAN |
| Instancia temporal de Nest en loopback con credenciales reales | Health, Auth Test, Auth Status, Company, lista filtrada, detalle y DIAN devolvieron HTTP 200. Las tres respuestas locales de rangos omitieron la clave técnica. Instancia cerrada. |

El aislamiento entre empresas se verificó mediante dos clientes, sesiones y respuestas distintas con Fetch simulado. La comprobación real utilizó la cuenta configurada en el laboratorio. La colección quedó preparada para pruebas manuales. La suite detectó durante el desarrollo una regresión de serialización del cliente, corregida al exponer los servicios mediante getters.

### Archivos de la entrega

| Área | Creados | Modificados |
|---|---|---|
| SDK, dentro de `packages/factus-sdk/` | `src/catalog-data.ts`, `src/catalogs.ts`, `src/numbering-ranges.ts`, `test/reference.test.cjs` | `src/client.ts`, `src/index.ts`, `README.md` |
| Nest, dentro de `apps/api/` | `src/factus.module.ts`, `src/reference.controller.ts`, `test/reference.e2e-spec.ts` | `src/app.module.ts`, `src/factus.controller.ts` |
| Mantenimiento y sandbox | `scripts/update-catalogs.mjs`, `scripts/check-ranges-sandbox.mjs` | |
| Documentación y Postman | `docs/FASE-03.md` | `README.md`, `CHANGELOG.md`, `docs/ROADMAP.md`, `postman/FactusLab.postman_collection.json` |
