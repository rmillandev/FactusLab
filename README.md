# FactusLab

Laboratorio privado de integración con Factus Colombia. En fase 01 el SDK incluye FactusClient y un transporte Fetch con cancelación, timeout y errores tipados. Consulta el [contrato y los ejemplos del SDK](packages/factus-sdk/README.md). La ruta local de salud permite verificar qué versión cargó la API.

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
- El SDK carece de dependencias de ejecución. Su código exportado usa JavaScript estándar. La aplicación consumidora será responsable de proporcionar la configuración cuando se incorpore OAuth2.
- Jest cubre el SDK con Fetch simulado y la aplicación y Supertest ejerce la ruta HTTP. La colección Postman reproduce ese contrato contra una instancia en ejecución.
- Se usa Semantic Versioning. Al cambiar la versión, actualiza el manifiesto, la constante pública y las expectativas de integración.

La planificación está en [docs/ROADMAP.md](docs/ROADMAP.md). La integración futura utilizará el sandbox de [Factus](https://developers.factus.com.co/).
