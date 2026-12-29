import Link from "next/link";
import { Step } from "./MercadoPagoTutorial";

/** Enlace interno con el mismo estilo que usa el resto de la guía. */
const A = ({ href, children }: { href: string; children: React.ReactNode }) => (
  <Link href={href} className="text-lime-600 underline underline-offset-2 dark:text-lime-300">
    {children}
  </Link>
);

export function PrimerosPasosTutorial() {
  return (
    <div className="space-y-8 [&_ol]:list-decimal [&_ol]:space-y-1 [&_ol]:pl-5 [&_ul]:list-disc [&_ul]:space-y-1 [&_ul]:pl-5">
      <p className="text-sm leading-relaxed text-muted-foreground">
        Esta es la lista de cosas a verificar y completar en el primer día del complejo. Al crear el complejo
        ya quedaron cargados el primer usuario administrador, los nombres de las canchas y los medios de pago
        que completaste en el alta. Lo que arranca vacío —y más se olvida— son los <strong>precios de las
        canchas</strong>, los usuarios de tu equipo y la página pública. Seguí el orden: primero los datos y
        los horarios, porque de ahí salen los turnos.
      </p>

      <Step n={1} title="Completá la ficha del complejo">
        <ol>
          <li>
            Entrá a <strong>Administración → Configuración → pestaña Ficha</strong>.
          </li>
          <li>
            Revisá <strong>Nombre</strong> y <strong>Nombre corto</strong>: son los que ven los jugadores en
            la página pública, el flier de turnos y el buscador de complejos.
          </li>
          <li>
            Confirmá la <strong>Zona horaria</strong> del lugar donde está el complejo. No es un dato decorativo:
            de ahí salen los horarios de turnos, los cierres y los reportes automáticos. Si queda mal, todo se
            corre unas horas.
          </li>
          <li>
            Subí el <strong>Logo</strong>, elegí los colores (<strong>Principal</strong>, <strong>Acento</strong>{" "}
            y <strong>Texto sobre principal</strong>) y la imagen de <strong>Fondo</strong>, que se usa en el
            flier y como portada de la página pública.
          </li>
          <li>
            Cargá el <strong>Contacto de reservas</strong> (teléfono o WhatsApp). Si queda vacío, el flier
            simplemente no lo muestra.
          </li>
        </ol>
        <p>Tocá <strong>Guardar</strong> al terminar la pestaña.</p>
      </Step>

      <Step n={2} title="Dejá lista la grilla de canchas">
        <ol>
          <li>
            En la <strong>pestaña Canchas</strong>, cargá <strong>Apertura</strong>, <strong>Cierre</strong> y{" "}
            <strong>Duración del turno (minutos)</strong> tal como trabaja tu complejo. Si el último turno
            cruza la medianoche, activá <strong>Turno que cruza medianoche</strong>.
          </li>
          <li>
            El <strong>Índice de ocupación</strong> es solo la ventana en la que se mide cuánto se usan las
            canchas (entran turnos, clases y torneos): no cambia la grilla. Dejalo en tu horario fuerte, por
            ejemplo la tarde-noche.
          </li>
          <li>
            En <strong>Turnos fijos</strong> marcá los días en los que se puede dejar un horario fijo para todas
            las semanas.
          </li>
          <li>
            Si vas a usar turnos fijos, activá el módulo <strong>Reservas</strong> y encendé{" "}
            <strong>Generar la semana siguiente</strong>, eligiendo día y hora de generación.
          </li>
        </ol>
        <p>
          <strong>Ojo con esto:</strong> cambiar el horario o la duración se aplica a los turnos que se generen
          desde ese momento. Los días que ya tienen turnos generados no se rehacen solos, así que ajustá estos
          datos <em>antes</em> de generar tu primer día (paso 4).
        </p>
      </Step>

      <Step n={3} title="Activá solo los módulos que vas a usar">
        <p>
          Cada pestaña de Configuración tiene su módulo. Un módulo apagado oculta su menú y sus pantallas, así
          que activá únicamente lo que tu complejo realmente usa:
        </p>
        <ul>
          <li>
            <strong>Pestaña Canchas:</strong> <strong>Reservas</strong> (turnos fijos semanales) y{" "}
            <strong>Packs</strong> de turnos si vendés packs de crédito.
          </li>
          <li>
            <strong>Pestaña Clases:</strong> el módulo de clases y el <strong>Cupo de alumnos</strong> por clase.
          </li>
          <li>
            <strong>Pestaña Torneos:</strong> el módulo de torneos, el <strong>Descuento por categoría
            superior</strong> y los <strong>Puntos por ronda</strong> del ranking (se aplican al finalizar un
            torneo puntuable; los ya cerrados no se recalculan).
          </li>
          <li>
            <strong>Pestaña Ventas:</strong> la cantina. Ahí también se activa el <strong>Cierre de caja
            diario</strong> automático: la hora del cierre (06:00) es la misma para todos los complejos.
          </li>
        </ul>
        <p>
          Si al guardar te dice que un módulo no está en tu plan, entrá a <A href="/admin/plan">Mi plan</A>{" "}
          (también está el enlace en la pestaña Ficha) para ver qué módulos y límites incluye el tuyo. Activar
          todo “por las dudas” solo llena el menú de cosas que no se usan.
        </p>
      </Step>

      <Step n={4} title="Cargá los precios y generá los primeros turnos">
        <ol>
          <li>
            Andá a <strong>Canchas → Turnos</strong>.
          </li>
          <li>
            Por cada cancha, tocá el botón <strong>Configurar</strong> con el nombre de la cancha: se abre{" "}
            <strong>Precios por jugador</strong>. Elegí la fecha en <strong>A partir del</strong> (hoy, para
            empezar) y agregá al menos un rango con <strong>Desde</strong>, <strong>Hasta</strong> y{" "}
            <strong>Precio por jugador</strong>. Repetí en cada cancha: son botones independientes.
          </li>
          <li>
            Tocá <strong>Generar turnos del día</strong> para hoy y revisá que la grilla muestre todas las
            canchas en tu horario de apertura a cierre.
          </li>
        </ol>
        <p>
          Los precios quedan vacíos al crear el complejo, así que este paso no se puede saltear. Y si el nombre
          de una cancha está mal o falta alguna, las canchas no se editan desde Configuración: pedí la corrección
          al equipo de PadelCentral.
        </p>
      </Step>

      <Step n={5} title="Revisá los medios de pago y conectá Mercado Pago">
        <ol>
          <li>
            En <strong>Administración → Configuración → pestaña Medios de pago</strong> hay una lista por
            actividad: <strong>Canchas</strong>, <strong>Cantina</strong>, <strong>Clases</strong> y{" "}
            <strong>Torneos</strong>.
          </li>
          <li>
            Verificá que estén los medios que realmente usa tu complejo y agregá los que falten con{" "}
            <strong>Agregar</strong>. Un medio que sirve para canchas y cantina aparece en las dos listas. Sin
            medios cargados no hay forma de registrar cómo pagó cada turno o cada venta.
          </li>
          <li>
            Si cobrás con Mercado Pago, activá su interruptor en el medio de canchas y/o cantina que corresponda
            y pegá el Access Token: seguí el{" "}
            <A href="/admin/tutorials/mercado-pago">tutorial de Mercado Pago</A> (pasos 1 a 3). Si canchas y
            cantina cobran con la misma cuenta de Mercado Pago, el token es el mismo en ambos medios.
          </li>
        </ol>
      </Step>

      <Step n={6} title="Creá tu equipo: roles primero, usuarios después">
        <ol>
          <li>
            En <strong>Administración → Roles</strong> revisá el rol <strong>Admin</strong> (tiene todos los
            permisos y no se puede borrar) y creá un rol por tipo de tarea. Por ejemplo:
            <ul>
              <li>
                <strong>Recepción / canchas:</strong> Turnos de canchas y Reservas en escritura, Clientes en
                lectura.
              </li>
              <li>
                <strong>Cajero de cantina:</strong> las secciones de Cantina (ventas y cierre de caja) en
                escritura, y nada de canchas ni de usuarios.
              </li>
              <li>
                <strong>Encargado:</strong> todo menos <strong>Usuarios y roles</strong>.
              </li>
            </ul>
          </li>
          <li>
            Después, en <strong>Administración → Usuarios</strong>, creá cada cuenta: email, nombre, contraseña
            y rol. El usuario queda habilitado para entrar enseguida.
          </li>
        </ol>
        <p>
          Un usuario por persona, sin compartir la contraseña del Admin: cada turno, venta y cierre queda
          registrado a nombre de quien lo hizo.
        </p>
      </Step>

      <Step n={7} title="Si vendés en cantina, cargá el catálogo inicial">
        <ol>
          <li>
            Con el módulo de Ventas activado (paso 3), entrá a <strong>Cantina → Productos</strong>.
          </li>
          <li>
            Creá las categorías y los productos con <strong>nombre</strong>, <strong>precio</strong> y{" "}
            <strong>categoría</strong>. Activá <strong>Control de stock</strong> solo en los productos que
            realmente controlás: lo que queda apagado se excluye del control de stock.
          </li>
          <li>
            Cargá el stock inicial ajustándolo desde el <strong>Resumen de stock</strong> de la misma pantalla.
          </li>
        </ol>
        <p>
          Con eso listo, la primera venta de cantina y el primer cierre ya funcionan sin nada manual: si
          activaste el cierre diario automático, corre solo a las 06:00.
        </p>
      </Step>

      <Step n={8} title="Publicá tu página y compartila">
        <ol>
          <li>
            En <strong>Administración → Configuración → pestaña Página pública</strong>, activá{" "}
            <strong>Habilitar página pública</strong>. El <strong>Slug personalizado</strong> define la dirección
            corta de tu página (por ejemplo, <em>padelcentral.com.ar/tu-complejo</em>): revisalo como
            revisarías el nombre de tu local, porque es el link que vas a compartir.
          </li>
          <li>
            <strong>Aparecer en el buscador</strong> es opcional: si está apagado, la página no aparece en el
            buscador de complejos, pero sigue funcionando para quien tenga el enlace o el QR.
          </li>
          <li>
            Completá lo que ve un jugador antes de reservar: <strong>Dirección</strong>, <strong>Localidad</strong>,{" "}
            <strong>Provincia</strong>, <strong>WhatsApp público</strong>, teléfono, Google Maps, Instagram y la{" "}
            <strong>descripción</strong>. El WhatsApp público es el que se abre listo para escribir cuando alguien
            sin cuenta quiere reservar un turno.
          </li>
          <li>
            Tocá <strong>Guardar página pública</strong> y probá la dirección de turnos de tu página en el
            celular, como haría un jugador.
          </li>
        </ol>
        <p>
          El botón <strong>Reservar turno</strong> para jugadores con cuenta se activa desde PadelCentral para
          cada complejo: si todavía no lo ves en tu página pública, pedilo y te lo habilitamos. Mientras tanto,
          el WhatsApp público ya cubre a quien no tiene cuenta.
        </p>
      </Step>

      <Step n={9} title="Probá el circuito completo">
        <ol>
          <li>
            En <strong>Turnos</strong>, con el día de hoy ya generado, cargá la primera reserva real: jugador,
            cancha, horario y medio de pago.
          </li>
          <li>
            Desde <strong>Compartir</strong> en la pantalla de Turnos, mandá los huecos libres del día a tus
            jugadores habituales y dejá el link de tu página pública a mano (perfil de Instagram, QR en el
            mostrador, grupo de WhatsApp).
          </li>
          <li>
            Confirmá que cada empleado entra con su usuario y ve solo las secciones de su rol. Si alguien ve de
            más —o de menos—, es el rol del paso 6, no un problema del sistema.
          </li>
        </ol>
        <p>
          Con esto el complejo ya opera: turnos con precio, pagos registrados, equipo con accesos acotados y
          página pública compartible.
        </p>
      </Step>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold">Problemas frecuentes de la puesta en marcha</h2>
        <div className="space-y-2 pl-1 text-sm leading-relaxed text-muted-foreground [&_strong]:text-foreground">
          <p>
            <strong>Cambié el horario o la duración y los días que ya existían se ven igual.</strong> Es lo
            esperado: el cambio aplica a los turnos que se generen después. Por eso el paso 2 va antes de
            generar el primer día.
          </p>
          <p>
            <strong>Hoy no hay turnos cargados.</strong> Falta tocar <strong>Generar turnos del día</strong> en{" "}
            <A href="/admin/court-slots">Canchas → Turnos</A>. Si tampoco aparecen las canchas, se cargan al
            crear el complejo: pedí la corrección al equipo de PadelCentral.
          </p>
          <p>
            <strong>Al guardar, un módulo no se activa.</strong> Casi siempre es el plan: revisá en{" "}
            <A href="/admin/plan">Mi plan</A> si ese módulo está incluido antes de insistir.
          </p>
          <p>
            <strong>Un empleado ve todo (o no ve nada).</strong> Es el rol asignado en{" "}
            <A href="/admin/roles">Roles</A>: ajustá su sección Cantina/Canchas y reasignalo en{" "}
            <A href="/admin/users">Usuarios</A>. Y acordate de que un módulo apagado (paso 3) esconde el menú
            aunque el rol tenga el permiso.
          </p>
          <p>
            <strong>La tarjeta de Mercado Pago no me deja guardar el token.</strong> Falta marcar el medio como
            Mercado Pago en el paso 5; el detalle está en el{" "}
            <A href="/admin/tutorials/mercado-pago">tutorial de Mercado Pago</A>.
          </p>
          <p>
            <strong>Mi página pública no aparece en el buscador.</strong> Revisá que{" "}
            <strong>Aparecer en el buscador</strong> esté activado en la pestaña Página pública. Aun apagado, el
            enlace y el QR siguen funcionando.
          </p>
          <p>
            <strong>Un jugador entra a mi página y no ve «Reservar turno».</strong> La reserva online con cuenta
            se habilita por complejo desde PadelCentral: pedila y te la activamos. Hasta entonces, el{" "}
            <strong>WhatsApp público</strong> del paso 8 es la vía para quien no tiene cuenta.
          </p>
        </div>
      </section>
    </div>
  );
}
