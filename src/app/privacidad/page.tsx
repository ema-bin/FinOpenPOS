import type { Metadata } from "next";
import Link from "next/link";
import { Space_Grotesk } from "next/font/google";
import {
  privacyContactAddress,
  privacyContactEmail,
  privacyControllerName,
  privacyProductName,
} from "@/lib/legal/privacy";
import { BrandLogo, Container } from "@/app/producto/ui";
import "@/app/producto/landing.css";

const display = Space_Grotesk({ subsets: ["latin"], weight: ["500", "700"], variable: "--font-display" });

export const metadata: Metadata = {
  title: `Política de privacidad — ${privacyProductName()}`,
  description: `Cómo ${privacyProductName()} trata datos personales y datos de WhatsApp.`,
  robots: { index: true, follow: true },
};

export default function PrivacyPolicyPage() {
  const product = privacyProductName();
  const controller = privacyControllerName();
  const email = privacyContactEmail();
  const address = privacyContactAddress();
  const updatedAt = "11 de diciembre de 2026";

  return (
    <main className={`${display.variable} min-h-screen bg-[#F4F7FB] text-[#0B1018]`}>
      <header className="border-b border-black/5 bg-[#0B1018] text-white">
        <Container className="flex items-center justify-between py-5">
          <BrandLogo tone="dark" />
          <Link href="/producto" className="text-sm text-white/70 transition hover:text-white">
            Volver
          </Link>
        </Container>
      </header>

      <Container className="max-w-3xl py-12 sm:py-16">
        <p className="text-xs font-bold uppercase tracking-[0.22em] text-[#5B7A1E]">Legal</p>
        <h1 className="mt-3 text-balance text-3xl font-bold tracking-tight sm:text-4xl">
          Política de privacidad
        </h1>
        <p className="mt-3 text-sm text-slate-600">Última actualización: {updatedAt}</p>

        <div className="prose prose-slate mt-10 max-w-none space-y-8 text-[15px] leading-relaxed prose-headings:font-bold prose-headings:tracking-tight">
          <section className="space-y-3">
            <h2 className="text-xl">1. Quiénes somos</h2>
            <p>
              {product} es una plataforma tecnológica de gestión para complejos deportivos de pádel.
              Los complejos (clubes) que usan la plataforma son clientes independientes y responsables
              de su propia relación con sus socios, jugadores y clientes finales.
            </p>
            <p>
              {product} actúa como proveedor de tecnología (incluyendo integraciones como WhatsApp
              Cloud API de Meta) para que esos complejos gestionen operaciones y comunicaciones.
            </p>
            {controller ? (
              <p>
                Responsable del tratamiento a nivel de la plataforma: <strong>{controller}</strong>.
              </p>
            ) : (
              <p className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-950">
                El nombre legal del responsable aún no está publicado. Configurá{" "}
                <code>NEXT_PUBLIC_PRIVACY_CONTROLLER_NAME</code> en el entorno de despliegue.
              </p>
            )}
          </section>

          <section className="space-y-3">
            <h2 className="text-xl">2. Qué datos tratamos</h2>
            <p>Según el uso de la plataforma, podemos tratar:</p>
            <ul className="list-disc space-y-1 pl-5">
              <li>Datos de cuenta de administradores y personal del complejo (email, nombre, rol).</li>
              <li>
                Datos operativos del complejo: socios, reservas, clases, torneos, ventas y pagos,
                cargados o generados por el propio complejo.
              </li>
              <li>
                Datos de mensajería de WhatsApp vinculados a la integración Cloud API: identificadores
                de WhatsApp (wa_id), Phone Number ID, contenido o metadatos de mensajes necesarios para
                prestar el servicio, estados de entrega y registros técnicos de eventos.
              </li>
              <li>Datos técnicos de uso (registros de servidor, IP, fecha/hora) para seguridad y soporte.</li>
            </ul>
          </section>

          <section className="space-y-3">
            <h2 className="text-xl">3. Datos provenientes de WhatsApp / Meta</h2>
            <p>
              Cuando un complejo conecta WhatsApp Business mediante Meta, {product} puede recibir
              webhooks y respuestas de la Graph API de Meta. Eso puede incluir el número o identificador
              de WhatsApp del usuario final, el texto u otros componentes del mensaje, plantillas y
              estados de mensajería.
            </p>
            <p>
              Esos datos se usan solo para operar la integración del complejo (enviar/recibir mensajes,
              administrar plantillas autorizadas, diagnosticar errores y cumplir requisitos de la
              plataforma). No vendemos datos de WhatsApp a terceros.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-xl">4. Finalidades</h2>
            <ul className="list-disc space-y-1 pl-5">
              <li>Prestar y mantener el software de gestión del complejo.</li>
              <li>Permitir comunicaciones por WhatsApp iniciadas o configuradas por el complejo.</li>
              <li>Seguridad, prevención de abuso, auditoría técnica y soporte.</li>
              <li>Cumplir obligaciones legales y requisitos de Meta Platform Terms.</li>
            </ul>
          </section>

          <section className="space-y-3">
            <h2 className="text-xl">5. Servicios externos</h2>
            <p>
              Usamos proveedores de infraestructura y APIs necesarios para el servicio, entre ellos
              Meta (WhatsApp Cloud API / Graph API), hosting y base de datos. Cada proveedor trata
              datos según sus propios términos y solo en la medida requerida para la integración.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-xl">6. Responsabilidad del complejo</h2>
            <p>
              Cada complejo es responsable de la base legal y de las comunicaciones que envía a sus
              clientes (consentimiento, contenido de mensajes, horarios y cumplimiento de políticas de
              WhatsApp Business). {product} provee la herramienta técnica; no decide por sí sola el
              contenido de las campañas ni sustituye las políticas internas del complejo.
            </p>
          </section>

          <section id="eliminacion" className="scroll-mt-24 space-y-3">
            <h2 className="text-xl">7. Cómo solicitar la eliminación de datos</h2>
            <p>
              Podés pedir la eliminación o la revisión de datos personales asociados a {product} de
              estas formas:
            </p>
            <ul className="list-disc space-y-1 pl-5">
              <li>
                Si sos usuario final de un complejo: pedí primero al complejo donde jugás o te
                atendieron; ellos administran gran parte de los datos operativos.
              </li>
              <li>
                Si sos administrador de un complejo o querés ejercer derechos frente a la plataforma:
                escribinos a{" "}
                {email ? (
                  <a className="font-semibold text-[#5B7A1E] underline" href={`mailto:${email}`}>
                    {email}
                  </a>
                ) : (
                  <span className="font-semibold">
                    el email de privacidad configurado en el despliegue (
                    <code>NEXT_PUBLIC_PRIVACY_CONTACT_EMAIL</code>)
                  </span>
                )}
                , indicando tu nombre, el complejo (si aplica) y el dato que querés eliminar.
              </li>
              <li>
                Si usaste Facebook Login / Apps de Meta con nuestra app: también podés solicitar el
                borrado desde la configuración de Apps y sitios web de Facebook; Meta puede notificar
                a nuestra URL de Data Deletion Request.
              </li>
            </ul>
            <p>
              Atenderemos el pedido en un plazo razonable, salvo retención legalmente exigida o datos
              anonimizados/agregados que ya no identifiquen a una persona.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-xl">8. Conservación</h2>
            <p>
              Conservamos los datos mientras el complejo mantenga la cuenta activa o mientras sea
              necesario para la finalidad del tratamiento, soporte, seguridad o cumplimiento legal.
              Los registros técnicos de mensajería pueden retenerse el tiempo mínimo útil para
              diagnóstico y auditoría.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-xl">9. Contacto</h2>
            <ul className="list-none space-y-1 pl-0">
              <li>
                Producto: <strong>{product}</strong>
              </li>
              {controller ? (
                <li>
                  Responsable: <strong>{controller}</strong>
                </li>
              ) : null}
              {email ? (
                <li>
                  Email:{" "}
                  <a className="font-semibold text-[#5B7A1E] underline" href={`mailto:${email}`}>
                    {email}
                  </a>
                </li>
              ) : (
                <li className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-950">
                  Configurá <code>NEXT_PUBLIC_PRIVACY_CONTACT_EMAIL</code> (o{" "}
                  <code>NEXT_PUBLIC_SALES_EMAIL</code>) para publicar un contacto de privacidad.
                </li>
              )}
              {address ? (
                <li>
                  Domicilio: <strong>{address}</strong>
                </li>
              ) : null}
            </ul>
          </section>
        </div>
      </Container>
    </main>
  );
}
