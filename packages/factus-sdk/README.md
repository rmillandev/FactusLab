# @noxusbyte/factus-sdk

SDK privado de FactusLab. El SDK ofrece un transporte HTTP reutilizable para aplicaciones Node.js y Bun con Fetch estándar.

## Inicialización y prueba sin red

```ts
import { FactusClient } from '@noxusbyte/factus-sdk';

const client = new FactusClient({
  timeoutMs: 5000,
  fetch: async () => Response.json({ disponible: true }),
});
const resultado = await client.request<{ disponible: boolean }>('ejemplo', {
  method: 'GET',
  query: { pagina: 1 },
  responseType: 'json',
});
```

El genérico describe el JSON esperado por el consumidor. Si los datos externos requieren un esquema, el consumidor debe validarlo en ejecución.

## Configuración

| Opción de FactusConfig | Comportamiento |
|---|---|
| baseUrl | URL HTTPS de confianza configurada por la aplicación. Predeterminado: `https://api-sandbox.factus.com.co`. Admite un prefijo de ruta. |
| timeoutMs | Entero entre 1 y 2147483647. Predeterminado: 30000 ms. Cubre recepción de encabezados y lectura del cuerpo. |
| fetch | Implementación compatible con Fetch. Por defecto se usa la global. Un sustituto debe respetar AbortSignal y el modo de redirección. |
| clientId, clientSecret, username, password | Opcionales como grupo. Si se especifica una, las cuatro deben ser cadenas con contenido. Se usan para OAuth2 en el sandbox. |

## Solicitudes y respuestas

`client.request(path, options?)` admite GET (por defecto), POST, PUT, PATCH y DELETE. Las rutas son relativas a la base, incluso con una barra inicial. El transporte comprueba el origen y el prefijo y entrega los 3xx como errores HTTP. Las solicitudes públicas realizan un único envío.

- `query` acepta un registro de cadenas, números y booleanos, o `URLSearchParams` para valores repetidos.
- `headers` acepta `HeadersInit`. Cada petición crea su propia copia. En las solicitudes protegidas el SDK establece Authorization.
- `json` serializa el valor y `form` codifica un registro de cadenas o un `URLSearchParams`. Son excluyentes. GET requiere una petición sin cuerpo.
- `responseType` acepta `auto`, `json`, `text` y `binary`. En modo automático se decodifica JSON para MIME JSON o +json, texto para text/* o MIME ausente y ArrayBuffer para los demás. Una respuesta 204, 205 o sin cuerpo devuelve undefined.
- `signal` permite cancelar una solicitud en curso o impedir su envío.

## Errores y exportaciones

`FactusError` extiende Error y expone `code`, además de `method`, `path` y `status` cuando están disponibles. Los segmentos de la ruta se anonimizan. El estado numérico se conserva aunque el cuerpo del error tenga una estructura desconocida. Se omiten consultas, encabezados, cuerpos y causas de terceros porque pueden contener secretos.

| Clase pública | Condición |
|---|---|
| FactusConfigError | Configuración u opciones inválidas |
| FactusHttpError | Respuesta fuera del intervalo 2xx |
| FactusTimeoutError | Vencimiento del plazo del SDK |
| FactusCancelledError | Cancelación solicitada por el consumidor |
| FactusNetworkError | Fallo de transporte o lectura del cuerpo |
| FactusResponseError | JSON inválido en una respuesta exitosa |

Las entradas ESM y CommonJS exportan estas clases, `FactusClient` y `SDK_VERSION`. Las declaraciones exportan los tipos `FactusConfig`, `FactusRequest`, `HttpMethod` y `ResponseType`. El SDK usa APIs web estándar y recibe toda su configuración del consumidor.


## OAuth2 y empresa autenticada

```ts
// credenciales viene de la configuración privada del consumidor.
const factus = new FactusClient({ ...credenciales, refreshMarginSeconds: 60 });
const estado = await factus.auth.authenticate();
const empresa = await factus.companies.get(); // Promise<unknown>
const local = factus.auth.getStatus();
factus.auth.clear();
```

- `authenticate()` obtiene o reutiliza una sesión. Con `{ force: true }` comprueba el intercambio con Factus incluso cuando la sesión está vigente. Devuelve únicamente `AuthStatus`.
- `getStatus()` es síncrono y local. Devuelve `authenticated`, `expiresAt` (ISO UTC o null), `expiresInSeconds` y `hasRefreshToken`. La revocación remota puede ocurrir antes del vencimiento local.
- `clear()` descarta los tokens en memoria. Una operación pendiente anterior al borrado no puede reinstalarlos. La revocación en Factus es independiente.
- `companies.get()` consulta la empresa del usuario autenticado. La documentación oficial identifica la ruta y los encabezados, pero omite el esquema de respuesta. El resultado se tipa como `unknown`. Antes de habilitar emisión en un sistema comercial, verifica el campo del NIT con una respuesta real de tu sandbox y compáralo con el facturador esperado. [Consulta de empresa](https://developers.factus.com.co/empresas/ver/)

El SDK envía ambos grants a `POST /oauth/token` con `Accept: application/json` y formulario URL encoded. Para renovar envía también el Bearer anterior. Calcula la expiración con el `expires_in` de cada respuesta y sustituye conjuntamente el acceso, el refresh y el vencimiento. Si una renovación omite el refresh, conserva el anterior. El margen configurable `refreshMarginSeconds` es un entero no negativo, por defecto 60, limitado a la mitad de cada vigencia. La renovación se evalúa al pedir un token. [Autenticación](https://developers.factus.com.co/autenticacion/auth/) · [Renovación](https://developers.factus.com.co/autenticacion/refresh-token/)

Una instancia comparte una única promesa de intercambio entre llamadas concurrentes. Un 400 o 401 de renovación con el código OAuth `invalid_grant` permite un único intento con contraseña. Errores ambiguos, de transporte, 429 y 5xx se propagan al consumidor. Los errores conservan la jerarquía del transporte y descartan el cuerpo OAuth.

Para una ruta protegida usa `request(path, { protected: true })`. El SDK añade el Bearer y comprueba la identidad de la sesión al recibir un 401. Solo una lectura GET admite una segunda ejecución. Las escrituras propagan el primer 401 y la siguiente operación podrá renovar. Los intercambios OAuth utilizan el transporte directo. En esta fase la autenticación administrada requiere el origen oficial de sandbox.

### Uso multiempresa

El consumidor puede mantener una instancia por clave compuesta de identificador interno de empresa, ambiente y versión de credenciales. Resuelve esa clave a partir de la empresa autorizada para la operación. Al rotar credenciales crea una instancia nueva y retira la anterior con `auth.clear()`. Evita usar secretos o tokens como claves.

La configuración se copia al construir el cliente. Cada instancia tiene su propia sesión y su propia operación pendiente. Un reinicio pierde la caché. Dos procesos o réplicas mantienen cachés independientes y pueden autenticarse simultáneamente. FactusLab mantiene una sola instancia para su sandbox local.

## Catálogos y numeración

```ts
import { CatalogService, FactusClient, evaluateNumberingRange } from '@noxusbyte/factus-sdk';

const municipios = new CatalogService().municipalities({ departmentCode: '05', name: 'medellin' });
const factus = new FactusClient(credenciales);
const pais = factus.catalogs.countries({ code: 'CO' });
const pagina = await factus.numberingRanges.list({ document: '21', is_active: 1, page: 1 });
const { data: rango } = await factus.numberingRanges.findById(idElegidoParaElEstablecimiento);
const evaluacion = evaluateNumberingRange(rango, '21');
const asociados = await factus.numberingRanges.listDian();
```

Las respuestas de rangos del SDK son privadas de la empresa y pueden contener la clave técnica. El laboratorio omite ese campo. La evaluación es orientativa y el consumidor elige el rango. [Métodos, tipos, fuentes y actualización](../../docs/FASE-03.md)
