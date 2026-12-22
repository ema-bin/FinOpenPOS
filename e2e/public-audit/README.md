# Auditoría pública con Playwright

Esta suite evalúa las páginas públicas de PadelCentral con **emulación** de Playwright.
No reemplaza pruebas sobre dispositivos físicos.

## Configuración

```
PUBLIC_AUDIT_BASE_URL=https://padelcentral.com.ar
PUBLIC_AUDIT_CLUB_SLUG=pcp
PUBLIC_AUDIT_WORKERS=1
```

La fecha de los escenarios se calcula en `America/Argentina/Buenos_Aires`.

Los descriptores oficiales de Playwright se usan como base (navegador, user agent, touch y device scale factor).
Cuando el viewport oficial no coincide con la matriz pedida, se conserva el descriptor y se ajusta la resolución CSS documentada.

## Scripts

- `npm run audit:quick`
- `npm run audit:mobile`
- `npm run audit:tablet`
- `npm run audit:desktop`
- `npm run audit:all`
- `npm run audit:report`
- `npm run audit:zip`

`audit:quick` cubre iPhone 13 y Android de 360 px.
La matriz funcional completa se ejecuta en dispositivos representativos para no repetir las mismas acciones en cada resolución.
La cobertura visual sí recorre todas las resoluciones de la suite elegida.

Los resultados quedan en `playwright-audit/`. El reporte HTML se abre localmente, sin servidor.

Las capturas y mediciones corresponden a emulación de Playwright (viewport, user agent, touch y device scale factor). No sustituyen pruebas sobre teléfonos o tablets físicos.

Los traces se conservan solo ante fallos y sin screencast, para limitar disco y evitar cierres incompletos en Windows.
