import {
  CalendarRangeIcon,
  GraduationCapIcon,
  LandmarkIcon,
  LayoutDashboardIcon,
  MegaphoneIcon,
  MonitorPlayIcon,
  ReceiptIcon,
  ShieldCheckIcon,
  ShoppingCartIcon,
  TicketIcon,
  TrophyIcon,
  UsersIcon,
  type LucideIcon,
} from "lucide-react";
import { BRAND, type SignupMode } from "./brand";

export type ModuleId =
  | "courts"
  | "packs"
  | "classes"
  | "tournaments"
  | "ads"
  | "signage"
  | "buffet"
  | "cash"
  | "mercadopago"
  | "players"
  | "roles"
  | "dashboard";

export type AreaId = "canchas" | "negocio" | "oportunidades" | "gestion";

export type ProductModule = {
  id: ModuleId;
  area: AreaId;
  name: string;
  icon: LucideIcon;
  /** Beneficio principal, en una línea. */
  benefit: string;
  summary: string;
  features: string[];
  connectsTo: ModuleId[];
  /** Cómo se relaciona con cada módulo conectado, para el diagrama. */
  links: Partial<Record<ModuleId, string>>;
};

export const MODULES: ProductModule[] = [
  {
    id: "courts",
    area: "canchas",
    name: "Turnos y reservas",
    icon: CalendarRangeIcon,
    benefit: "Sabés qué pasa en cada cancha y quién pagó cada lugar.",
    summary: "Una grilla por cancha y por franja, con el cobro de cada jugador y su medio de pago.",
    features: [
      "Cobro por jugador con efectivo, QR, transferencia o créditos de pack",
      "Turnos fijos con excepciones y semana siguiente generada automáticamente",
      "Tarifas por cancha y franja horaria con historial de vigencias",
      "Mensaje de turnos libres listo para compartir por WhatsApp",
    ],
    connectsTo: ["players", "packs", "classes", "tournaments", "cash", "mercadopago"],
    links: {
      players: "Cada lugar de la cancha queda a nombre de un cliente.",
      packs: "Los créditos de un pack se descuentan al ocupar el turno.",
      classes: "Las clases bloquean su cancha y se pueden liberar o restaurar.",
      tournaments: "Los partidos del torneo ocupan las canchas que usan.",
      cash: "Cada turno cobrado entra a la caja del día.",
      mercadopago: "Los cobros con QR se cruzan contra la liquidación de Mercado Pago.",
    },
  },
  {
    id: "packs",
    area: "canchas",
    name: "Packs de turnos",
    icon: TicketIcon,
    benefit: "Vendés turnos por adelantado y fidelizás a los que más juegan.",
    summary: "Packs con precio y cantidad de créditos, que el cliente usa directamente desde la grilla.",
    features: [
      "Packs definidos por vos, con precio y cantidad de créditos",
      "Venta en segundos desde el mostrador",
      "Saldo de créditos y movimientos en la ficha de cada cliente",
      "Ajustes manuales registrados con su responsable",
    ],
    connectsTo: ["players", "courts", "cash", "mercadopago"],
    links: {
      players: "Los créditos viven en la ficha del cliente.",
      courts: "Se consumen directamente desde la grilla de turnos.",
      cash: "La venta del pack entra a la caja con su medio de pago.",
      mercadopago: "Las ventas cobradas por Mercado Pago también se concilian.",
    },
  },
  {
    id: "classes",
    area: "canchas",
    name: "Clases y academia",
    icon: GraduationCapIcon,
    benefit: "Profes, alumnos y cuotas ordenados, sin cuentas a mano.",
    summary: "Horarios fijos con cupos, tarifas por profesor y cuotas del mes calculadas desde las inscripciones.",
    features: [
      "Calendario semanal con cupos y lugares libres a la vista",
      "Tarifas por profesor según la frecuencia semanal del alumno",
      "Cuotas del mes generadas con un clic a partir de las inscripciones",
      "Reparto de lo cobrado entre profesor, canchas y club",
    ],
    connectsTo: ["players", "courts", "cash"],
    links: {
      players: "Cada alumno es el mismo cliente que juega y consume.",
      courts: "La clase reserva su cancha en la grilla.",
      cash: "Las cuotas cobradas entran a la caja con el reparto calculado.",
    },
  },
  {
    id: "tournaments",
    area: "oportunidades",
    name: "Torneos",
    icon: TrophyIcon,
    benefit: "Organizás más torneos, con menos horas de planilla.",
    summary: "Desde la invitación por categoría hasta el campeón, con un motor de fixtures que respeta la disponibilidad de cada pareja.",
    features: [
      "Invitaciones por categoría con el mensaje listo para WhatsApp",
      "Fixture calculado respetando horarios, descansos y canchas libres",
      "Zonas, playoffs, formato Master y ranking por puntos",
      "Fliers de horarios, posiciones y resultados listos para redes",
    ],
    connectsTo: ["players", "courts", "cash", "ads"],
    links: {
      players: "Invita a los jugadores de la categoría que todavía no se anotaron.",
      courts: "El fixture ocupa canchas reales de la grilla.",
      cash: "Las inscripciones cobradas suman a la caja.",
      ads: "Cada flier y cada resultado que comparte el club lleva los logos de tus sponsors.",
    },
  },
  {
    id: "ads",
    area: "oportunidades",
    name: "Publicidades",
    icon: MegaphoneIcon,
    benefit: "Tus sponsors aparecen en cada pieza que publica el club.",
    summary: "Una biblioteca de sponsors cuyos logos se insertan solos en los fliers del torneo.",
    features: [
      "Biblioteca de sponsors con logo, link y estado activo o pausado",
      "8 logos en cada flier de horarios y de posiciones de zona",
      "12 logos en cada resultado con la foto del partido",
      "Rotación al azar para repartir la exposición entre todos",
    ],
    connectsTo: ["tournaments"],
    links: {
      tournaments: "Los logos se insertan solos en los fliers de horarios, posiciones y resultados.",
    },
  },
  {
    id: "signage",
    area: "oportunidades",
    name: "Cartelería digital",
    icon: MonitorPlayIcon,
    benefit: "Las pantallas del club comunican y promocionan por vos.",
    summary: "Cada pantalla es un link con su propia programación por día y franja horaria.",
    features: [
      "Cada pantalla se abre con un link, sin instalar nada",
      "Playlists programadas por día y franja, incluso después de medianoche",
      "Promociones con precio y vigencia",
      "Mensaje urgente que reemplaza la programación en un clic",
    ],
    connectsTo: ["buffet"],
    links: {
      buffet: "Tarjetas de promoción con precio para impulsar las ventas de la cantina.",
    },
  },
  {
    id: "buffet",
    area: "negocio",
    name: "Cantina y stock",
    icon: ShoppingCartIcon,
    benefit: "Vendés rápido y sabés qué se vende, qué falta y quién debe.",
    summary: "Punto de venta pensado para el club, con cuentas abiertas, stock y compras.",
    features: [
      "Venta rápida en un paso o cuentas abiertas a nombre del cliente",
      "Stock que se descuenta al cerrar cada venta",
      "Compras y proveedores con carga ágil",
      "Recordatorio de deuda con el detalle, listo para WhatsApp",
    ],
    connectsTo: ["players", "cash", "signage"],
    links: {
      players: "Las cuentas abiertas quedan a nombre del cliente.",
      cash: "Cada venta y cada compra impactan en la caja y el balance.",
      signage: "Las promos de la cantina se muestran en las pantallas del club.",
    },
  },
  {
    id: "cash",
    area: "negocio",
    name: "Caja y balance",
    icon: ReceiptIcon,
    benefit: "Todo lo que entra y sale del club, en un mismo lugar.",
    summary: "Cierres diarios y mensuales, egresos, retiros y la ganancia por categoría.",
    features: [
      "Cierre diario automático por medio de pago, si lo activás",
      "Cierre mensual consolidado con un clic",
      "Ingresos, egresos, retiros de socios y ajustes",
      "Ganancia y margen por categoría de producto",
    ],
    connectsTo: ["courts", "packs", "tournaments", "classes", "buffet", "mercadopago"],
    links: {
      courts: "Recibe cada turno cobrado.",
      packs: "Recibe cada pack vendido.",
      tournaments: "Recibe cada inscripción pagada.",
      classes: "Recibe cada cuota cobrada.",
      buffet: "Recibe cada venta y cada compra de la cantina.",
      mercadopago: "Lo cobrado por Mercado Pago se valida contra la liquidación real.",
    },
  },
  {
    id: "mercadopago",
    area: "negocio",
    name: "Conciliación Mercado Pago",
    icon: LandmarkIcon,
    benefit: "Comprobás que lo registrado coincide con lo que entró a la cuenta.",
    summary: "La liquidación se descarga sola y el sistema propone con qué cobro coincide cada movimiento.",
    features: [
      "Descarga diaria automática de la liquidación",
      "Coincidencias sugeridas movimiento por movimiento",
      "Casos dudosos marcados para que los revises",
      "Credenciales guardadas por club",
    ],
    connectsTo: ["courts", "packs", "cash"],
    links: {
      courts: "Cruza cada pago con el turno y el jugador que lo hizo.",
      packs: "Cruza cada pago con la venta del pack.",
      cash: "Confirma que la caja coincide con la plata real.",
    },
  },
  {
    id: "players",
    area: "gestion",
    name: "Clientes",
    icon: UsersIcon,
    benefit: "Una sola ficha por persona, en todas las áreas del club.",
    summary: "El mismo cliente juega, compra packs, toma clases, compite y consume.",
    features: [
      "Detección de duplicados al dar de alta",
      "Categorías masculina y femenina para torneos",
      "Ranking de clientes de la cantina",
      "WhatsApp a un clic desde cualquier pantalla",
    ],
    connectsTo: ["courts", "packs", "tournaments", "classes", "buffet"],
    links: {
      courts: "Juega turnos.",
      packs: "Tiene créditos.",
      tournaments: "Se inscribe y suma ranking.",
      classes: "Toma clases.",
      buffet: "Consume y tiene cuenta abierta.",
    },
  },
  {
    id: "roles",
    area: "gestion",
    name: "Roles y permisos",
    icon: ShieldCheckIcon,
    benefit: "Cada persona de tu equipo ve y hace solo lo que le corresponde.",
    summary: "Roles a medida con 22 permisos de lectura o escritura.",
    features: [
      "22 permisos con nivel de lectura o escritura",
      "Roles a medida: encargado, cajero, profesor o los que necesites",
      "Descuentos y anulaciones con un permiso aparte",
      "Cada usuario entra directo a su sección",
    ],
    connectsTo: ["dashboard", "cash", "buffet"],
    links: {
      dashboard: "Cada usuario ve solo los indicadores que su rol permite.",
      cash: "Solo quien corresponde ve la plata del club.",
      buffet: "El cajero vende; el encargado anula y hace descuentos.",
    },
  },
  {
    id: "dashboard",
    area: "gestion",
    name: "Dashboard",
    icon: LayoutDashboardIcon,
    benefit: "El estado del club de un vistazo, apenas entrás.",
    summary: "Ventas del día, cuentas abiertas, turnos jugados y torneos activos.",
    features: [
      "Ventas del día por medio de pago",
      "Turnos jugados por cancha y aviso de pagos sin asignar",
      "Cuentas abiertas y monto pendiente",
      "Torneos activos con su fase y cantidad de parejas",
    ],
    connectsTo: ["courts", "buffet", "tournaments", "roles"],
    links: {
      courts: "Avisa qué turnos jugados tienen pagos sin asignar.",
      buffet: "Muestra las ventas del día y las cuentas abiertas.",
      tournaments: "Resume los torneos activos.",
      roles: "Se arma según lo que cada usuario puede ver.",
    },
  },
];

export const moduleById = (id: ModuleId) => MODULES.find((module) => module.id === id)!;

export type ProductArea = {
  id: AreaId;
  title: string;
  lead: string;
  modules: ModuleId[];
};

export const AREAS: ProductArea[] = [
  {
    id: "canchas",
    title: "Gestioná tus canchas",
    lead: "Ocupación, turnos fijos, packs y clases sobre una misma grilla.",
    modules: ["courts", "packs", "classes"],
  },
  {
    id: "negocio",
    title: "Controlá tu negocio",
    lead: "Cada cobro, cada venta y cada movimiento de Mercado Pago, en la misma caja.",
    modules: ["cash", "mercadopago", "buffet"],
  },
  {
    id: "oportunidades",
    title: "Generá nuevas oportunidades",
    lead: "Torneos, sponsors y pantallas que suman actividad y visibilidad al club.",
    modules: ["tournaments", "ads", "signage"],
  },
  {
    id: "gestion",
    title: "Profesionalizá tu gestión",
    lead: "Clientes unificados, un equipo con permisos claros e información a mano.",
    modules: ["players", "roles", "dashboard"],
  },
];

export const ORIGIN_STEPS = [
  { need: "La grilla del sábado a la noche", answer: "Turnos con cobro por jugador y turnos fijos que se generan solos" },
  { need: "El torneo con cuarenta parejas y sus horarios", answer: "Un motor de fixtures que respeta la disponibilidad de cada una" },
  { need: "La caja de todos los días", answer: "Cierres automáticos por medio de pago" },
  { need: "Los cobros por Mercado Pago", answer: "Conciliación contra la liquidación real" },
  { need: "Los sponsors del club", answer: "Sus logos en cada flier que se publica" },
  { need: "Las pantallas del bar", answer: "Cartelería programada por día y horario" },
];

export const PAINS = [
  {
    title: "La información está repartida",
    body: "Una planilla para los turnos, otra para la cantina, un cuaderno para las clases y varios grupos de WhatsApp. Juntar todo lleva tiempo.",
  },
  {
    title: "Quedan turnos sin ocupar",
    body: "Un hueco en la grilla a las seis de la tarde es una oportunidad que se pierde si nadie llega a ofrecerla a tiempo.",
  },
  {
    title: "Hay cobros pendientes",
    body: "Pagos parciales en la cancha, cuentas abiertas en la cantina y cuotas del mes. Seguir cada uno requiere orden.",
  },
  {
    title: "Organizar un torneo lleva horas",
    body: "Inscripciones, zonas, horarios que tienen que cerrar para todos y fliers para redes, fecha tras fecha.",
  },
  {
    title: "Las cuotas hay que calcularlas",
    body: "Cada alumno con su frecuencia, cada profesor con su tarifa y un reparto que tiene que dar bien.",
  },
  {
    title: "Los sponsors quieren visibilidad",
    body: "Las marcas que acompañan al club esperan aparecer. Sin un sistema, depende de que alguien se acuerde.",
  },
  {
    title: "Falta una foto completa",
    body: "Saber cuánto entró hoy, por qué medio y en qué área no debería requerir armar un resumen a mano.",
  },
];

export type SpotId = "courts" | "classes" | "tournaments" | "buffet" | "screens" | "ads" | "packs" | "admin";

export type ComplexSpot = {
  id: SpotId;
  label: string;
  title: string;
  body: string;
  points: string[];
};

export const COMPLEX_SPOTS: ComplexSpot[] = [
  {
    id: "courts",
    label: "Canchas y reservas",
    title: "Cada franja horaria, visible y cobrada.",
    body: "La grilla muestra qué cancha está ocupada, por quién y cómo pagó cada jugador. Los turnos libres se comparten por WhatsApp en un mensaje listo.",
    points: ["Cobro por jugador y medio de pago", "Turnos fijos generados cada semana", "Tarifas por franja con historial"],
  },
  {
    id: "classes",
    label: "Academia y clases",
    title: "Una academia ordenada es una academia que crece.",
    body: "Cupos a la vista, tarifas por profesor y cuotas del mes calculadas desde las inscripciones, con el reparto ya hecho.",
    points: ["Lugares libres por horario", "Cuotas generadas con un clic", "La clase reserva su cancha"],
  },
  {
    id: "tournaments",
    label: "Torneos",
    title: "Más torneos, con menos horas de organización.",
    body: "Invitás a los jugadores de la categoría, el sistema calcula el fixture respetando la disponibilidad de cada pareja y vos revisás antes de publicar.",
    points: ["Invitaciones por categoría", "Fixture con restricciones horarias", "Playoffs y ranking por puntos"],
  },
  {
    id: "buffet",
    label: "Cantina",
    title: "Cada venta suma y queda registrada.",
    body: "Venta rápida o cuentas abiertas a nombre del cliente. El stock se descuenta solo y los saldos pendientes se recuerdan con el detalle.",
    points: ["Venta en un paso", "Stock y compras", "Recordatorio de deuda por WhatsApp"],
  },
  {
    id: "screens",
    label: "Pantallas digitales",
    title: "Las pantallas del club, programadas.",
    body: "Cada pantalla abre un link y muestra la playlist que corresponde al día y al horario: promociones del bar, clases o lo que quieras comunicar.",
    points: ["Programación por franja horaria", "Promociones con vigencia", "Mensaje urgente en un clic"],
  },
  {
    id: "ads",
    label: "Publicidades y sponsors",
    title: "Un espacio más para ofrecerle a tus sponsors.",
    body: "Cargás los logos una vez y aparecen en los fliers de horarios, posiciones y resultados de cada torneo, rotando para repartir la exposición.",
    points: ["8 logos por flier de horarios o posiciones", "12 logos por resultado con foto", "Activás o pausás cada sponsor"],
  },
  {
    id: "packs",
    label: "Packs de turnos",
    title: "Ingresos por adelantado y clientes que vuelven.",
    body: "Vendés packs de turnos desde el mostrador. Los créditos quedan en la ficha del cliente y se descuentan cuando juega.",
    points: ["Packs con precio y créditos", "Saldo por cliente", "Consumo desde la grilla"],
  },
  {
    id: "admin",
    label: "Administración",
    title: "La foto completa del club, sin armarla a mano.",
    body: "Cierre de caja diario por medio de pago, conciliación con Mercado Pago, balance y un dashboard con lo importante del día.",
    points: ["Cierre diario automático", "Conciliación sugerida", "Permisos por rol"],
  },
];

export const JOURNEY = [
  { id: "courts" as ModuleId, moment: "Martes 19:30", title: "Reserva un turno", detail: "Su lugar en la cancha queda a su nombre, con el medio de pago que usó." },
  { id: "packs" as ModuleId, moment: "Jueves", title: "Compra un pack de 10 turnos", detail: "Los créditos quedan en su ficha y se descuentan desde la grilla." },
  { id: "tournaments" as ModuleId, moment: "Sábado", title: "Se anota en el torneo de 6ta", detail: "Le llega la invitación por categoría y su inscripción se registra en el torneo." },
  { id: "classes" as ModuleId, moment: "Todo el mes", title: "Toma clases con su profesor", detail: "Su cuota se calcula según la frecuencia y se cobra con el reparto hecho." },
  { id: "buffet" as ModuleId, moment: "Después del partido", title: "Consume en la cantina", detail: "La venta descuenta stock; si deja la cuenta abierta, queda a su nombre." },
];

export const JOURNEY_TARGETS = [
  { title: "Ficha del cliente", body: "Turnos, créditos, torneos, clases y cuenta abierta de la misma persona." },
  { title: "Caja y balance", body: "Cada cobro entra con su medio de pago y su área." },
  { title: "Conciliación y dashboard", body: "Mercado Pago se cruza con lo cobrado y el día se resume solo." },
];

export type AutomationMode = "auto" | "assisted" | "send";

export const AUTOMATION_MODES: Record<AutomationMode, { label: string; body: string }> = {
  auto: { label: "Automático", body: "Corre solo, sin que nadie tenga que acordarse." },
  assisted: { label: "Preparado por el sistema", body: "El sistema hace el trabajo pesado; vos revisás y confirmás." },
  send: { label: "Listo para enviar", body: "El mensaje queda armado; el envío lo hacés vos." },
};

export const AUTOMATIONS: Array<{ title: string; mode: AutomationMode; body: string }> = [
  {
    title: "Turnos fijos de la semana",
    mode: "auto",
    body: "Si lo activás, la semana siguiente se arma sola con todos los turnos fijos y sus excepciones. También podés generarla con un clic.",
  },
  {
    title: "Cierre de caja diario",
    mode: "auto",
    body: "Si lo activás, cada mañana se calcula el cierre del día anterior por medio de pago, producto y categoría. El cierre mensual se genera con un clic.",
  },
  {
    title: "Descarga de Mercado Pago",
    mode: "auto",
    body: "Todos los días se pide y se descarga la liquidación de tu cuenta, sin entrar a buscarla.",
  },
  {
    title: "Cartelería programada",
    mode: "auto",
    body: "Una vez programadas, las pantallas cambian solas de contenido según el día y la franja horaria.",
  },
  {
    title: "Conciliación con Mercado Pago",
    mode: "assisted",
    body: "El sistema propone con qué turno o pack coincide cada movimiento. Vos confirmás y revisás los casos dudosos.",
  },
  {
    title: "Fixture del torneo",
    mode: "assisted",
    body: "Se calculan zonas y horarios respetando la disponibilidad de cada pareja y el descanso entre partidos. Nada se publica hasta que lo revisás.",
  },
  {
    title: "Cuotas de alumnos",
    mode: "assisted",
    body: "Un clic genera las cuotas del mes según las inscripciones y la tarifa de cada profesor, con el reparto calculado.",
  },
  {
    title: "Fliers con sponsors",
    mode: "assisted",
    body: "Horarios, posiciones y resultados se generan como imagen con los logos de tus sponsors ya ubicados. Vos los descargás y publicás.",
  },
  {
    title: "Mensajes de WhatsApp",
    mode: "send",
    body: "Invitaciones a torneos, turnos libres, deudas y cuotas quedan redactados con el nombre y el detalle. Se abren en WhatsApp para que los envíes.",
  },
];

export const CUSTOMIZATION = [
  {
    title: "Canchas",
    body: "Cargás tus canchas y definís el horario de apertura y cierre, la duración del turno y si el último turno cruza la medianoche.",
  },
  {
    title: "Módulos",
    body: "Reservas, clases, torneos, packs y cantina se activan por separado. Lo que no usás no aparece en el menú de tu equipo.",
  },
  {
    title: "Identidad visual",
    body: "Nombre, logo, color principal y color de acento del complejo en toda la plataforma y en las piezas que compartís.",
  },
  {
    title: "Tarifas y horarios",
    body: "Precios por cancha y por franja con fecha de vigencia, días de turnos fijos y la zona horaria del club.",
  },
  {
    title: "Roles y permisos",
    body: "Armás los roles que necesites y definís, sección por sección, si cada uno puede ver o también modificar.",
  },
];

export function faqFor(mode: SignupMode) {
  const start = {
    signup: "Desde «Crear mi club gratis» iniciás el alta de tu complejo. Después configurás canchas, tarifas y módulos desde el panel de administración.",
    contact:
      "Por ahora habilitamos cada club a pedido: nos escribís desde «Crear mi club gratis», creamos tu complejo con sus canchas y medios de pago y te damos el usuario administrador. Desde ahí configurás todo lo demás.",
    pending:
      "Por ahora cada club se habilita a pedido: creamos tu complejo con sus canchas y medios de pago y te damos el usuario administrador. Desde ahí configurás todo lo demás.",
  }[mode];
  return [
    { q: "¿Cómo empiezo?", a: start },
    {
      q: "¿Qué incluye el acceso inicial?",
      a: `Durante el lanzamiento, el acceso a ${BRAND.name} es gratuito y no hace falta cargar una tarjeta. La duración de esta etapa y sus condiciones todavía no están definidas.`,
    },
    {
      q: "¿Sirve para mi cantidad de canchas?",
      a: "Sí. Está pensado para complejos de cualquier tamaño: cargás las canchas que tengas y cada una tiene su grilla y sus tarifas.",
    },
    {
      q: "¿Tengo que usar todos los módulos?",
      a: "No. Reservas, clases, torneos, packs de turnos y cantina se activan o desactivan desde la configuración del club. Lo que no está activo no aparece en el menú.",
    },
    {
      q: "¿Funciona en computadora, tablet y celular?",
      a: "Sí. Se usa desde el navegador, sin instalar nada. Las pantallas de cartelería solo necesitan abrir un link.",
    },
    {
      q: "¿Cómo funciona con Mercado Pago?",
      a: "Es opcional. Si cobrás con Mercado Pago, cargás las credenciales de tu cuenta y el sistema descarga la liquidación todos los días para proponerte el cruce con los cobros registrados.",
    },
    {
      q: "¿Mis datos están seguros?",
      a: "Los datos de cada club están separados a nivel de base de datos, y cada usuario accede solo a las secciones que su rol permite, en lectura o escritura.",
    },
    {
      q: "¿Hay una app para jugadores?",
      a: `No. ${BRAND.name} es una herramienta de gestión para el club y su equipo. Los jugadores reciben los mensajes por WhatsApp y ven lo que el club publica, sin instalar nada.`,
    },
    {
      q: "¿Qué hay que configurar al principio?",
      a: "Los datos y la identidad del club, el horario y la duración de los turnos, las canchas y sus tarifas, los medios de pago, los módulos que vas a usar y los usuarios de tu equipo.",
    },
    {
      q: "¿Cuánto va a costar?",
      a: "Todavía no hay precios publicados. El modelo comercial futuro va a depender de la cantidad de canchas del complejo.",
    },
  ];
}
