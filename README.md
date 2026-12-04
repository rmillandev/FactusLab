# FactusLab

Laboratorio privado de integración con Factus Colombia. El SDK incluye OAuth2, renovación y consulta de empresa por instancia sobre el transporte Fetch. Consulta el [contrato y los ejemplos del SDK](packages/factus-sdk/README.md). La ruta local de salud permite verificar qué versión cargó la API.

## Desarrollo

Desde la raíz, con Node.js 24 LTS y pnpm 12.26.0:

```sh
pnpm install --frozen-lockfile
pnpm build
pnpm dev
```

La API escucha en el puerto 3000 por defecto. Para usar un puerto propio, define `PORT` antes de ejecutar `pnpm dev`. Para cargar variables, copia `.env.example` a `.env` en la raíz. La API usa @nestjs/config e inyecta una instancia compartida de FactusClient. Puedes arrancar sin credenciales. Si editas el SDK, vuelve a ejecutar `pnpm dev` para recompilarlo.

Importa `postman/FactusLab.postman_collection.json` y ejecuta la petición local. `GET /api/health` devuelve `{"status":"ok","sdkVersion":"0.1.0"}`. El endpoint comprueba la integración con el SDK dentro del proceso.

## Verificación y empaquetado

```sh
pnpm lint
pnpm format
pnpm typecheck
pnpm test
pnpm build
pnpm --filter @noxusbyte/factus-sdk pack
```

## Decisiones técnicas

- La instalación y los scripts se ejecutan desde la raíz del workspace. NestJS consume el paquete privado mediante `workspace:*`.
- TypeScript compila la misma fuente en dos directorios. Las condiciones `import` y `require` seleccionan su JavaScript y sus declaraciones. Un manifiesto local en `dist/cjs` identifica el formato CommonJS.
- El SDK carece de dependencias de ejecución. Su código exportado usa JavaScript estándar. La aplicación consumidora será responsable de proporcionar la configuración para usar OAuth2.
- Jest cubre el SDK con Fetch simulado y la aplicación y Supertest ejerce la ruta HTTP. La colección Postman reproduce ese contrato contra una instancia en ejecución.
- Se usa Semantic Versioning. Al cambiar la versión, actualiza el manifiesto, la constante pública y las expectativas de integración.

La planificación está en [docs/ROADMAP.md](docs/ROADMAP.md). La integración futura utilizará el sandbox de [Factus](https://developers.factus.com.co/).

## Probar OAuth2 en Postman

1. Copia `.env.example` a `.env` en la raíz. Configura las cuatro variables de sandbox: `FACTUS_CLIENT_ID`, `FACTUS_CLIENT_SECRET`, `FACTUS_USERNAME` y `FACTUS_PASSWORD`. Reinicia la API después de cambiar el archivo.
2. Ejecuta `pnpm dev` desde la raíz. La API escucha en `127.0.0.1:3000`. Este laboratorio carece de autenticación propia y está destinado al equipo local. Una exposición por proxy o túnel requiere autenticación y autorización de la aplicación.
3. Importa `postman/FactusLab.postman_collection.json` y `postman/Local.example.postman_environment.json`. Selecciona el entorno **FactusLab local**. Su única variable es `baseUrl`.
4. Ejecuta **Health** y **Auth Status**. Ambos funcionan sin credenciales. En un proceso recién iniciado el estado contiene `authenticated: false`.
5. Para la prueba real explícita, ejecuta **Auth Test**. Un 200 con `authenticated: true` confirma que el intercambio con sandbox tuvo éxito. **Get Company** consulta el facturador con esa sesión. **Auth Status** permite revisar el vencimiento sin hacer otra llamada a Factus.

| Solicitud local | Resultado esperado |
|---|---|
| GET /api/health | Salud del laboratorio y versión del SDK |
| POST /api/factus/auth/test | Estado seguro tras un intercambio OAuth |
| GET /api/factus/auth/status | Estado de la sesión en memoria |
| GET /api/factus/company | Información de la empresa autenticada |

Sin credenciales completas, Auth Test y Get Company devuelven 503 con `FACTUS_CONFIG`. Los rechazos HTTP 400, 401, 403 y 429 conservan el estado. Los timeouts se traducen en 504 y otros fallos del proveedor en 502. Los errores del laboratorio contienen código y mensaje seguros. `pnpm test` ejecuta las pruebas automatizadas con Fetch simulado.

## Catálogos y rangos

La fase 03 incorpora 21 catálogos locales y consultas autenticadas de rangos. Para probar desde Postman, inicia la API con `pnpm dev`, selecciona **FactusLab local** y abre las carpetas **Catalogs** y **Numbering Ranges**. El listado admite filtros y la solicitud **Detail** usa la variable local `numberingRangeId`. [Rutas, fuentes y guía de prueba](docs/FASE-03.md)
