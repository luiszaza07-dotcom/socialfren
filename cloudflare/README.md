# Socialfren en Cloudflare

Este Worker hace de proxy para el servidor Flask de Socialfren que sigue ejecutándose en Render. No mueve el servidor Python ni los archivos del juego a Cloudflare.

- Worker: `socialfren-prueba`
- Rama de despliegue: `prueba`
- Servidor de origen: `https://socialfren-prueba.onrender.com`
- Configuración: `wrangler.jsonc`
- Código del proxy: `worker.js`

## Despliegue automático

El workflow `.github/workflows/cloudflare-socialfren.yml` despliega cuando cambia algún archivo en `cloudflare/` dentro de la rama `prueba`. También valida que existan estos secretos del repositorio:

- `CLOUDFLARE_API_TOKEN`
- `CLOUDFLARE_ACCOUNT_ID`

El primer despliegue crea el Worker, por lo que el token necesita permiso de administrador para Workers en la cuenta correcta. Después de crearlo, limita el token a Editor para este Worker si Cloudflare lo permite. No guardes el token en archivos del repositorio.

Render sigue siendo necesario: aloja la app Flask y el reproductor Ruffle; Cloudflare solo recibe las solicitudes y las reenvía a Render.
