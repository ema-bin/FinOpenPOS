import Link from "next/link";

export function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2">
      <h2 className="flex items-center gap-2 text-lg font-semibold">
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-lime-400 text-sm font-bold text-slate-950">
          {n}
        </span>
        {title}
      </h2>
      <div className="space-y-2 pl-9 text-sm leading-relaxed text-muted-foreground [&_a]:text-lime-600 [&_a]:underline [&_a]:underline-offset-2 [&_strong]:text-foreground dark:[&_a]:text-lime-300">
        {children}
      </div>
    </section>
  );
}

export function MercadoPagoTutorial() {
  return (
    <div className="space-y-8 [&_ol]:list-decimal [&_ol]:space-y-1 [&_ol]:pl-5 [&_ul]:list-disc [&_ul]:space-y-1 [&_ul]:pl-5">
      <p className="text-sm leading-relaxed text-muted-foreground">
        Con el token de Mercado Pago guardado, PadelCentral baja todos los días las liquidaciones de tu
        cuenta y las cruza contra lo que registraste en canchas y en cantina. Así ves, por día, qué cobró
        realmente Mercado Pago y qué quedó distinto. No hace falta cargar ningún archivo a mano.{" "}
        <strong className="text-foreground">
          Este acceso se usa únicamente para pedir y descargar el reporte diario de movimientos:
        </strong>{" "}
        PadelCentral no mueve dinero, no hace transferencias, no emite pagos ni modifica nada en tu cuenta.
      </p>

      <Step n={1} title="Marcá el medio como Mercado Pago">
        <ol>
          <li>
            Entrá a <strong>Administración → Configuración → pestaña Pagos</strong>.
          </li>
          <li>
            En la tarjeta <strong>Medios de pago</strong>, activá el interruptor <strong>Mercado Pago</strong>{" "}
            junto al medio que representa los cobros con Mercado Pago (por ejemplo, “Mercado Pago” en la
            lista Canchas y/u otro en la lista Cantina).
          </li>
          <li>
            Si ese medio todavía no existe, crealo primero con <strong>Agregar</strong> y después activá el
            interruptor.
          </li>
          <li>
            Si también cobrás clases o torneos, en las listas <strong>Clases</strong> y{" "}
            <strong>Torneos</strong> fijate en <strong>Entra en (Balance)</strong> a qué medio de Canchas entra
            cada medio. Si se llama igual que uno de Canchas (por ejemplo, <strong>EFECTIVO</strong>), entra ahí
            solo, sin tocar nada. Si tiene otro nombre, elegí la cuenta que recibe esos cobros. Así las cuotas y
            las inscripciones se suman a lo que debía entrar.
          </li>
        </ol>
        <p>
          Sin este paso, el medio nunca aparece en la tarjeta de Mercado Pago del paso 3: es la señal que usa
          el sistema para saber qué cobros tienen que conciliar.
        </p>
      </Step>

      <Step n={2} title="Creá la aplicación en Mercado Pago y copiá el Access Token de producción">
        <p>
          El token sale de una <strong>aplicación de Mercado Pago Developers</strong> creada en la misma cuenta
          que recibe los cobros del complejo. Si todavía no creaste ninguna, la primera vez hay que crearla:
          sin aplicación no hay token.
        </p>
        <ol>
          <li>
            Entrá a{" "}
            <a href="https://www.mercadopago.com.ar/developers" target="_blank" rel="noreferrer">
              mercadopago.com.ar/developers
            </a>{" "}
            con la cuenta de Mercado Pago del complejo (la misma que cobra en canchas y cantina).
          </li>
          <li>
            <strong>Si no tenés ninguna aplicación, creala ahora:</strong> andá a{" "}
            <strong>Tus integraciones</strong> y tocá <strong>Crear aplicación</strong>. Ponéle un nombre que
            identifique al complejo, elegí la solución de pago <strong>Pagos online</strong> y el producto{" "}
            <strong>Checkout Pro</strong>. En <strong>Otros datos → Tipo de API</strong>, dejá{" "}
            <strong>API de Orders</strong>. Aceptá la Declaración de Privacidad y los Términos y condiciones,
            completá el “No soy un robot” y tocá <strong>Crear aplicación</strong>. Si Mercado Pago te pide
            reautenticar tu identidad o verificar datos, completá ese paso: sin eso no deja crearla.
            <br />
            Si ya tenés una aplicación del complejo, abrila directamente.
          </li>
          <li>
            Dentro de la aplicación, entrá a <strong>Credenciales</strong> en el menú lateral y elegí el entorno{" "}
            <strong>Producción</strong> en el selector de la parte superior.
          </li>
          <li>
            <strong>La primera vez el entorno de producción viene desactivado:</strong> tocá{" "}
            <strong>Activar ambiente de producción</strong>, completá el sector de actividad y el sitio web de tu
            negocio, aceptá la Declaración de Privacidad y los Términos y condiciones y hacé clic en{" "}
            <strong>Activar</strong>. Recién ahí Mercado Pago muestra las credenciales de producción. Si el
            entorno ya estaba activo, ese botón no aparece.
          </li>
          <li>
            Verificá que el selector diga <strong>Producción</strong> y copiá el <strong>Access Token</strong>{" "}
            completo, sin espacios al principio ni al final.
          </li>
        </ol>
        <ul>
          <li>
            Para este uso alcanza con crear la aplicación: no hace falta integrar Checkout ni configurar
            webhooks o URLs de redirección. PadelCentral solo usa el token para pedir y bajar los reportes de
            liquidación de tu cuenta.
          </li>
          <li>
            Tiene que ser el token de <strong>producción</strong>. El de prueba (entorno <strong>Prueba</strong>)
            no trae liquidaciones reales y la conciliación queda vacía.
          </li>
          <li>
            Pegá solo el <strong>Access Token</strong>: no hacen falta la Public Key ni el Client Secret.
          </li>
          <li>
            Es un secreto equivalente a una contraseña: no lo compartas por WhatsApp, mail ni capturas. Si se
            filtra, regeneralo en Mercado Pago y reemplazalo acá (paso 3).
          </li>
        </ul>
      </Step>

      <Step n={3} title="Pegá el token en PadelCentral">
        <ol>
          <li>
            En <strong>Administración → Configuración → pestaña Pagos</strong>, bajá a la tarjeta{" "}
            <strong>Mercado Pago</strong>.
          </li>
          <li>
            Cada medio marcado en el paso 1 aparece con un campo <strong>Access token</strong>. Pegá el token
            y tocá <strong>Guardar</strong>.
          </li>
          <li>
            Si guardó bien, el medio pasa a decir <strong>“Conectado”</strong>. La pantalla no vuelve a
            mostrar el token: queda cifrado en el servidor.
          </li>
        </ol>
        <p>
          Repetí el paso para cada medio marcado. Si canchas y cantina cobran con la misma cuenta de Mercado
          Pago, el token es el mismo en ambos.
        </p>
      </Step>

      <Step n={4} title="Cómo funciona solo, todos los días">
        <ul>
          <li>
            <strong>03:00</strong> (hora del complejo): el sistema le pide a Mercado Pago el reporte de ayer y
            de hoy. Mercado Pago arma los archivos por días enteros, de 00:00 a 23:59.
          </li>
          <li>
            <strong>09:00</strong>: baja los archivos que Mercado Pago ya procesó y guarda las filas. Si una
            liquidación ya estaba, se omite sola: nunca duplica.
          </li>
        </ul>
        <p>
          A mano, desde la misma tarjeta de Mercado Pago: <strong>Generar reporte</strong> pide un rango a
          elección (hasta 60 días, días enteros) y <strong>Traer liquidaciones</strong> baja lo que ya esté
          listo. Útil el primer día de configuración para recuperar el historial reciente.
        </p>
      </Step>

      <Step n={5} title="Dónde ver la conciliación">
        <ul>
          <li>
            <strong>Canchas:</strong>{" "}
            <Link href="/admin/court-balance">Administración → Balance de canchas</Link> muestra el cruce del
            día entre lo registrado y lo liquidado por Mercado Pago.
          </li>
          <li>
            <strong>Cantina:</strong>{" "}
            <Link href="/admin/daily-sales-closure">Administración → Cierre de caja</Link> incluye el cruce
            del día dentro del cierre.
          </li>
        </ul>
        <p>
          Si un cobro figura en un solo lado, revisá fecha, importe y medio: suele ser un cobro cargado con
          otro medio de pago, en otra fecha, o un reintegro.
        </p>
      </Step>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold">Problemas frecuentes</h2>
        <div className="space-y-2 pl-1 text-sm leading-relaxed text-muted-foreground [&_strong]:text-foreground">
          <p>
            <strong>La tarjeta de Mercado Pago dice que ningún medio está marcado.</strong> Falta el paso 1:
            activá el interruptor Mercado Pago en el medio de pago.
          </p>
          <p>
            <strong>El medio quedó en “Sin token”.</strong> Pegá el Access Token completo y tocá Guardar; si
            el token tiene espacios o está cortado, el guardado falla.
          </p>
          <p>
            <strong>“Traer liquidaciones” no encuentra nada.</strong> Mercado Pago todavía no armó el
            archivo. Generá primero el reporte del rango y volvé a traer pasadas unas horas.
          </p>
          <p>
            <strong>“Mercado Pago respondió 404” al generar el reporte.</strong> La cuenta todavía no tenía
            creada la configuración de reportes de liquidación. No hay que hacer nada a mano: la primera vez
            que PadelCentral pide un reporte, crea esa configuración sola, con las columnas que usa la
            conciliación, y vuelve a pedir el reporte. Después esperá a que Mercado Pago arme el archivo y
            tocá <strong>Traer liquidaciones</strong>.
          </p>
          <p>
            <strong>La conciliación viene vacía pero el token está conectado.</strong> Casi seguro pegaste el
            token de prueba. Volvé al paso 2 y copiá el de producción.
          </p>
          <p>
            <strong>No encuentro ninguna aplicación, o no aparece el Access Token de producción.</strong> Falta
            crear la aplicación en <strong>Tus integraciones → Crear aplicación</strong> y después activar el
            ambiente de producción, como explica el paso 2. Las credenciales de producción no existen hasta
            activar ese entorno.
          </p>
          <p>
            <strong>Quiero desconectar Mercado Pago.</strong> En la misma tarjeta, <strong>Quitar</strong>{" "}
            borra el token de ese medio. La conciliación deja de actualizarse para ese medio y el historial ya
            bajado queda guardado.
          </p>
        </div>
      </section>
    </div>
  );
}
