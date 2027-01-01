# Separación de API — archivado

Este documento describía cómo sacar las API routes de Next.js a un servidor aparte (Express en Render o Railway) y llamarlas cross-origin.

Esa estrategia **no es la actual**. Hoy hay un solo repo y un solo proyecto de Vercel. El navegador llama al `/api` del mismo origen en cada host:

- `padelcentral.com.ar`
- `admin.padelcentral.com.ar`
- `app.padelcentral.com.ar`
- `api.padelcentral.com.ar` para integraciones

La sesión viaja en cookies del host que respondió. No hay un backend separado ni CORS de aplicación.

Si en el futuro hiciera falta un servicio aparte, habría que rediseñar autenticación, cookies y el mapa de hosts. No alcanza con copiar las rutas a Express.
