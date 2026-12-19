# WhatsApp Flows — prueba de concepto de disponibilidad PCP

Esta prueba permite consultar la disponibilidad real de un complejo desde WhatsApp, sin crear reservas y sin cambiar el bot conversacional.

La aceptación con Meta queda pendiente de la configuración manual y de la prueba con un teléfono real. Este documento no afirma que Meta ya haya aceptado el Flow.

## 1. Análisis del proyecto

### Integración actual de WhatsApp

- Webhook: `GET/POST /api/webhooks/whatsapp`. Runtime `nodejs`. Firma `X-Hub-Signature-256`.
- Envío: `src/lib/whatsapp-cloud/graph.ts`, `send-text.ts`, `send-reply.ts`.
- Entrada: `parse-webhook.ts` y `process-inbound.ts`.
- Número central: `WHATSAPP_CENTRAL_PHONE_NUMBER_ID` y `WHATSAPP_CENTRAL_PHONE_NUMBER`.
- Graph API: `WHATSAPP_GRAPH_API_VERSION` (default `v21.0`).
- Credenciales solo de servidor: `WHATSAPP_APP_SECRET`, `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_TEST_ACCESS_TOKEN`.
- Bot conversacional: `WHATSAPP_CONVERSATIONS_MODE` y allowlist propia.
- Persistencia: `whatsapp_cloud_events`, `whatsapp_contacts`, `whatsapp_conversations`.
- Despliegue: Next.js 14 en Vercel, región `pdx1`. El webhook ya es público.

WABA ID y Phone Number ID viven en `club_whatsapp_accounts` y en las variables del número central. No se hardcodean.

### Disponibilidad

La regla vigente del mensaje de Reservas y del bot es `publishedFreeSlots` en `src/lib/free-slots-message.ts`:

- el horario tiene que existir en `court_slots`;
- cancha activa;
- no reservado, no fijo, no jugado;
- sin clase ni torneo que se superponga;
- dentro de la ventana de ocupación;
- si es hoy, desde la hora actual del complejo, contemplando cierre de madrugada.

`queryAvailability` en `src/lib/court-availability.ts` es un motor más estricto y hoy solo lo usan tests.

No hay tabla de días cerrados. Una fecha sin filas en `court_slots` es `SCHEDULE_NOT_GENERATED`.

La zona horaria sale de `clubs.timezone`. Si falta, se usa `America/Argentina/Buenos_Aires`.

### Documentación de Meta usada

- Flow JSON `7.3`
- Data API `4.0` (`flow_token_signature`)
- Flow message version `3`
- Cifrado: RSA-OAEP SHA-256 + AES-128-GCM
- Health check `ping`
- Completar el Flow genera `nfm_reply`
- Categoría adecuada: `APPOINTMENT_BOOKING`
- Envío de sesión dentro de la ventana de 24 h, modo `draft` para pruebas

No se asume que las llamadas HTTP del Flow sean gratis. Eso se mide con la prueba real y con `pricing_analytics`.

## 2. Arquitectura implementada

- `src/lib/club-availability.ts`: consulta compartida, solo lectura.
- `src/lib/whatsapp-cloud/flows/*`: comando, cifrado, sesiones, pantallas, envío, endpoint.
- `POST /api/whatsapp/flows/availability`: endpoint público de Meta.
- `whatsapp/flows/pcp-availability.flow.json`: definición del Flow.
- El bot actual solo se desvía si la prueba está habilitada, el número está autorizado y el texto es el comando.

Pantallas:

- `SELECT_DATE`: `CalendarPicker` con fecha mínima = día actual del complejo.
- `RESULTS`: horarios informativos. Atrás vuelve a elegir fecha. Finalizar cierra el Flow.

El routing model no cicla: `SELECT_DATE → RESULTS`. Volver a otra fecha usa el botón atrás nativo.

## 3. Aislamiento

Variables:

| Variable | Obligatoria | Default | Uso |
| --- | --- | --- | --- |
| `WHATSAPP_FLOWS_POC_ENABLED` | sí para activar | `false` | Feature flag |
| `WHATSAPP_FLOWS_POC_ALLOWED_PHONES` | sí para activar | vacío | Allowlist. Vacío = nadie |
| `WHATSAPP_FLOWS_POC_CLUB_ID` | sí para activar | vacío | Id real de PCP |
| `WHATSAPP_FLOWS_POC_FLOW_ID` | sí para enviar | vacío | Id del Flow en Meta |
| `WHATSAPP_FLOWS_PRIVATE_KEY` | sí para el endpoint | vacío | PEM privado |
| `WHATSAPP_FLOWS_POC_MODE` | no | `draft` | `draft` o `published` |
| `WHATSAPP_FLOWS_POC_MAX_DAYS` | no | `90` | Horizonte técnico del calendario |
| `WHATSAPP_FLOWS_PRIVATE_KEY_PASSPHRASE` | no | vacío | Si la clave está cifrada |
| `WHATSAPP_FLOWS_SESSION_TTL_MINUTES` | no | `30` | Vida de la sesión |

Si el flag está apagado, el sistema se comporta como antes.

El complejo no se toma del cliente. Sale de la sesión y de `WHATSAPP_FLOWS_POC_CLUB_ID`.

La prueba no exige que el bot de PCP esté habilitado al público. Si hay canchas WhatsApp seleccionadas, se respetan.

## 4. SQL

Correr en Supabase, después de los scripts de WhatsApp ya aplicados:

`scripts/add-whatsapp-flows-poc.sql`

Crea `whatsapp_flow_sessions` y `whatsapp_flow_metrics`. No toca reservas ni turnos.

## 5. Claves de cifrado

No sobrescribir una clave pública ya registrada en el número si otro Flow la usa.

1. Generar un par nuevo solo si hace falta:

```powershell
node scripts/generate-whatsapp-flows-keys.mjs --out $env:USERPROFILE\whatsapp-flows-private.pem
```

2. Guardar el PEM privado en el servidor. En Vercel se puede pegar el PEM multilínea o el mismo texto con `\n`.
3. Registrar solo la clave pública en Meta.
4. Verificar el estado de la clave. No imprimir la privada.

Consultar la clave actual, sin modificarla:

```powershell
$phoneId = $env:WHATSAPP_CENTRAL_PHONE_NUMBER_ID
$token = $env:WHATSAPP_ACCESS_TOKEN
$version = if ($env:WHATSAPP_GRAPH_API_VERSION) { $env:WHATSAPP_GRAPH_API_VERSION } else { "v21.0" }
Invoke-RestMethod -Headers @{ Authorization = "Bearer $token" } `
  -Uri "https://graph.facebook.com/$version/$phoneId/whatsapp_business_encryption"
```

Subir una clave pública solo si se decidió reemplazar la actual:

```powershell
$publicKey = Get-Content -Raw .\whatsapp-flows-public.pem
Invoke-RestMethod -Method POST -Headers @{ Authorization = "Bearer $token" } `
  -Uri "https://graph.facebook.com/$version/$phoneId/whatsapp_business_encryption" `
  -Body @{ business_public_key = $publicKey }
```

Este repositorio no ejecuta ese POST.

## 6. Configuración en Meta

1. Entrar a [WhatsApp Manager](https://business.facebook.com/wa/manage/flows/).
2. Crear un Flow.
3. Nombre: `PCP - Consulta de disponibilidad`. Nombre técnico sugerido: `pcp_availability_poc`.
4. Categoría: `APPOINTMENT_BOOKING`.
5. Cargar `whatsapp/flows/pcp-availability.flow.json`.
6. Validar el JSON en el Builder. La validación local es `node scripts/validate-whatsapp-flow-json.mjs`.
7. Configurar el endpoint: `{NEXT_PUBLIC_SITE_URL}/api/whatsapp/flows/availability`.
8. Conectar la app de Meta al Flow.
9. Registrar la clave pública si todavía no hay una válida.
10. Verificar el health check. Meta envía `action: ping` y espera `{ "data": { "status": "active" } }` cifrado.
11. Copiar el Flow ID a `WHATSAPP_FLOWS_POC_FLOW_ID`.
12. Dejar el Flow en `DRAFT` y `WHATSAPP_FLOWS_POC_MODE=draft` para las primeras pruebas.
13. Cargar los teléfonos de prueba en Meta y en `WHATSAPP_FLOWS_POC_ALLOWED_PHONES`.
14. Publicar el endpoint en un despliegue HTTPS. Este cambio no se despliega solo.
15. Desde un teléfono autorizado, escribir `FLOW`.
16. Revisar errores en WhatsApp Manager → Flows → el Flow → métricas / health.
17. Comparar consumo en Insights y con pricing analytics.

No publicar el Flow de forma irreversible hasta terminar las pruebas.

## 7. Endpoint

Ruta exacta: `POST /api/whatsapp/flows/availability`

- Lee el body original.
- Valida `X-Hub-Signature-256`.
- Descifra.
- Responde `421` si no puede descifrar.
- Cifra la respuesta y la devuelve como `text/plain`.
- Atiende `ping`, `INIT`, `BACK`, `data_exchange` y notificaciones de error.
- Verifica `flow_token_signature` cuando Meta la envía.

## 8. Prueba desde WhatsApp

1. Aplicar el SQL.
2. Configurar variables y desplegar.
3. Crear el Flow en Meta, sin publicarlo.
4. Anotar el consumo inicial.
5. Desde un número autorizado, enviar `FLOW`.
6. Abrir **Ver disponibilidad**.
7. Consultar hoy y comparar con Reservas.
8. Tocar atrás y consultar mañana.
9. Consultar una tercera fecha.
10. Consultar una fecha sin calendario.
11. Volver a hoy.
12. Finalizar.
13. Confirmar que no llega otro mensaje automático.
14. Revisar `whatsapp_flow_metrics`.
15. Esperar a que Meta actualice Insights / pricing analytics.

Comando de pricing, con variables:

```powershell
$env:WHATSAPP_WABA_ID = "<waba-id>"
node scripts/whatsapp-flows-pricing.mjs --start <unix> --end <unix>
```

También se puede usar, con sesión de plataforma:

`GET /api/platform/whatsapp/flows/pricing?start=<unix>&end=<unix>`

Un costo cero bajo la cuota gratuita no demuestra que el Flow sea siempre gratis. Las llamadas HTTP al endpoint no se cuentan como mensajes de WhatsApp.

## 9. Despliegue

- Runtime `nodejs`, necesario para `crypto`.
- El endpoint es público y no usa login de PadelCentral.
- No hay redirect en esa ruta.
- La consulta corre en la misma request; no depende de un cron.
- No desplegar ni publicar el Flow desde este cambio.

## 10. Limitaciones

- Meta todavía tiene que validar el JSON, el endpoint y el health check.
- El consumo real solo se conoce después de la prueba con teléfono.
- No hay fuente de días cerrados: `CLOSED` está preparado, pero hoy no se dispara.
- El horizonte del calendario es 90 días por límite técnico del selector, configurable.
- Si el usuario cierra el Flow con la X, puede no llegar `nfm_reply`.
- Completar el Flow genera el webhook `nfm_reply`. La app no responde con otro mensaje.
- `pricing_analytics` se consulta como campo del WABA: `GET /{WABA_ID}?fields=pricing_analytics.start(...).end(...)`. Puede demorar y requiere permisos del token.
- El Flow no reserva.

## 11. Pasos manuales pendientes

1. Correr `scripts/add-whatsapp-flows-poc.sql`.
2. Configurar variables en el entorno de prueba.
3. Generar claves solo si el número no tiene una clave usable.
4. Crear y validar el Flow en Meta.
5. Configurar la URL del endpoint.
6. Desplegar.
7. Probar con un teléfono autorizado.
8. Medir consumo.

## 12. Evolución hacia reservas

Reutilizar la misma sesión, el mismo servicio de disponibilidad y el mismo endpoint. Recién después agregar selección de horario, confirmación y las reglas de reserva del bot actual. No mezclar esa etapa con esta prueba de lectura.
