# @noxusbyte/factus-sdk

SDK privado de FactusLab. La fase 01 ofrece un transporte HTTP reutilizable para aplicaciones Node.js y Bun con Fetch estándar.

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
| clientId, clientSecret, username, password | Opcionales como grupo. Si se especifica una, las cuatro deben ser cadenas con contenido. Quedan encapsuladas para la futura autenticación. |

## Solicitudes y respuestas

`client.request(path, options?)` admite GET (por defecto), POST, PUT, PATCH y DELETE. Las rutas son relativas a la base, incluso con una barra inicial. El transporte comprueba el origen y el prefijo y entrega los 3xx como errores HTTP. No realiza reintentos.

- `query` acepta un registro de cadenas, números y booleanos, o `URLSearchParams` para valores repetidos.
- `headers` acepta `HeadersInit`. Cada petición crea su propia copia. Este punto permite que un futuro servicio añada un encabezado de autorización por petición.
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

