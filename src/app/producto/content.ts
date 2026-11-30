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

/** Nombre comercial provisorio del producto. */
export const PRODUCT_NAME = "ClubCenter";

const SALES_WHATSAPP = (process.env.NEXT_PUBLIC_SALES_WHATSAPP ?? "").replace(/\D/g, "");
const SALES_EMAIL = process.env.NEXT_PUBLIC_SALES_EMAIL ?? "";

/** Sin contacto configurado, los botones llevan a la sección final. */
export function demoHref(): string {
  const text = `Hola! Quiero conocer ${PRODUCT_NAME} para mi club.`;
  if (SALES_WHATSAPP) return `https://wa.me/${SALES_WHATSAPP}?text=${encodeURIComponent(text)}`;
  if (SALES_EMAIL) return `mailto:${SALES_EMAIL}?subject=${encodeURIComponent(`Demo de ${PRODUCT_NAME}`)}`;
  return "#contacto";
}

export const SALES_CONTACT = { whatsapp: SALES_WHATSAPP, email: SALES_EMAIL };

export type ModuleId =
  | "courts"
  | "packs"
  | "tournaments"
  | "classes"
  | "buffet"
  | "cash"
  | "mercadopago"
  | "players"
  | "signage"
  | "ads"
  | "roles"
  | "dashboard";

export type ProductModule = {
  id: ModuleId;
  name: string;
  tagline: string;
  icon: LucideIcon;
  /** Clases de Tailwind para el ícono y el acento de la tarjeta. */
  tone: string;
  features: string[];
  connectsTo: ModuleId[];
  /** Cómo se relaciona con cada módulo conectado, para el diagrama. */
  links: Partial<Record<ModuleId, string>>;
};

export const MODULES: ProductModule[] = [
  {
    id: "courts",
    name: "Turnos y reservas",
    tagline: "La grilla del día, siempre al día.",
    icon: CalendarRangeIcon,
    tone: "from-emerald-500 to-teal-500",
    features: [
      "Grilla por cancha con cobro por jugador y medio de pago",
      "Turnos fijos con excepciones y semana generada sola",
      "Tarifas por franja con historial de vigencias",
      "Mensaje de turnos libres listo para WhatsApp",
    ],
    connectsTo: ["players", "packs", "classes", "tournaments", "cash", "mercadopago"],
    links: {
      players: "Cada lugar de la cancha queda a nombre de un cliente.",
      packs: "Los créditos de un pack se descuentan al ocupar el turno.",
      classes: "Las clases bloquean su cancha y se pueden liberar o restaurar.",
      tournaments: "Los partidos del torneo reservan las canchas que usan.",
      cash: "Cada turno cobrado entra a la caja del día.",
      mercadopago: "Los cobros con QR se cruzan contra la liquidación de Mercado Pago.",
    },
  },
  {
    id: "packs",
    name: "Packs de turnos",
    tagline: "Vendé por adelantado, cobrá hoy.",
    icon: TicketIcon,
    tone: "from-lime-500 to-emerald-500",
    features: [
      "Definí packs con precio y cantidad de créditos",
      "Venta en segundos desde el mostrador",
      "Saldo de créditos por cliente con movimientos",
      "Ajustes manuales auditados",
    ],
    connectsTo: ["players", "courts", "cash", "mercadopago"],
    links: {
      players: "Los créditos viven en la ficha del cliente.",
      courts: "Se consumen directamente desde la grilla de turnos.",
      cash: "La venta del pack entra a la caja con su medio de pago.",
      mercadopago: "Las ventas por Mercado Pago también se concilian.",
    },
  },
  {
    id: "tournaments",
    name: "Torneos",
    tagline: "De la inscripción al campeón, sin planillas.",
    icon: TrophyIcon,
    tone: "from-orange-500 to-amber-500",
    features: [
      "Invitaciones por WhatsApp a los jugadores de la categoría",
      "Fixture automático que respeta los horarios de cada pareja",
      "Zonas, playoffs, formato Master y ranking por puntos",
      "Placas para historias con tus sponsors en un clic",
    ],
    connectsTo: ["players", "courts", "cash", "ads"],
    links: {
      players: "Invita a los jugadores de la categoría que todavía no se anotaron y arma las parejas con el padrón.",
      courts: "El fixture ocupa canchas reales de la grilla.",
      cash: "Las inscripciones cobradas suman a la caja.",
      ads: "Cada flier y cada resultado que comparte el club lleva los logos de tus sponsors.",
    },
  },
  {
    id: "classes",
    name: "Clases y academia",
    tagline: "Profes, alumnos y cuotas, ordenados.",
    icon: GraduationCapIcon,
    tone: "from-sky-500 to-cyan-500",
    features: [
      "Horarios fijos con cupos y lugares libres a la vista",
      "Tarifas por profesor según frecuencia semanal",
      "Cuotas del mes generadas a partir de las inscripciones",
      "Reparto automático entre profe, canchas y club",
    ],
    connectsTo: ["players", "courts", "cash"],
    links: {
      players: "Cada alumno es el mismo cliente que juega y consume.",
      courts: "La clase reserva su cancha en la grilla.",
      cash: "Las cuotas cobradas entran a la caja con el reparto ya hecho.",
    },
  },
  {
    id: "buffet",
    name: "Cantina y stock",
    tagline: "Un punto de venta pensado para el club.",
    icon: ShoppingCartIcon,
    tone: "from-rose-500 to-orange-500",
    features: [
      "Venta rápida en un paso o cuentas abiertas",
      "Stock que se descuenta solo al cerrar la venta",
      "Compras y proveedores con carga express",
      "Recordatorio de deuda con detalle por WhatsApp",
    ],
    connectsTo: ["players", "cash", "signage"],
    links: {
      players: "Las cuentas abiertas quedan a nombre del cliente.",
      cash: "Cada venta y cada compra impactan en la caja y el balance.",
      signage: "Los productos y promos se muestran en las pantallas del club.",
    },
  },
  {
    id: "cash",
    name: "Caja y balance",
    tagline: "Una sola caja para todo el negocio.",
    icon: ReceiptIcon,
    tone: "from-violet-500 to-fuchsia-500",
    features: [
      "Cierre de caja diario automático, por medio de pago",
      "Cierre mensual consolidado para la contabilidad",
      "Ingresos, egresos, retiros de socios y ajustes",
      "Ganancia y margen por categoría",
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
    name: "Conciliación Mercado Pago",
    tagline: "Lo que dice la app es lo que entró a la cuenta.",
    icon: LandmarkIcon,
    tone: "from-blue-500 to-indigo-500",
    features: [
      "Descarga diaria automática de la liquidación",
      "Cruce sugerido movimiento por movimiento",
      "Alertas de cobros ambiguos o sin identificar",
      "Credenciales protegidas por club",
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
    name: "Clientes",
    tagline: "Una sola ficha por persona, en todo el club.",
    icon: UsersIcon,
    tone: "from-emerald-500 to-lime-500",
    features: [
      "Detección de duplicados al dar de alta",
      "Categorías masculina y femenina",
      "Ranking de mejores clientes de cantina",
      "WhatsApp a un clic desde cualquier pantalla",
    ],
    connectsTo: ["courts", "packs", "tournaments", "classes", "buffet"],
    links: {
      courts: "Juega turnos.",
      packs: "Tiene créditos.",
      tournaments: "Se inscribe y suma ranking.",
      classes: "Toma clases.",
      buffet: "Consume y tiene cuenta corriente.",
    },
  },
  {
    id: "signage",
    name: "Cartelería digital",
    tagline: "Las TVs del club trabajan para vos.",
    icon: MonitorPlayIcon,
    tone: "from-fuchsia-500 to-pink-500",
    features: [
      "Cada pantalla con su link, sin instalar nada",
      "Playlists programadas por día y franja horaria",
      "Promociones con vigencia",
      "Mensaje urgente que pisa la programación",
    ],
    connectsTo: ["buffet"],
    links: {
      buffet: "Tarjetas de promo con precio para empujar las ventas de la cantina.",
    },
  },
  {
    id: "ads",
    name: "Publicidades",
    tagline: "Tus sponsors en cada flier que compartís.",
    icon: MegaphoneIcon,
    tone: "from-amber-500 to-orange-500",
    features: [
      "Biblioteca de sponsors con logo y link",
      "8 logos en cada flier de horarios y posiciones",
      "12 logos en cada resultado con foto del partido",
      "Rotación al azar para repartir la exposición",
    ],
    connectsTo: ["tournaments"],
    links: {
      tournaments: "Los logos se insertan solos en los fliers de horarios, posiciones y resultados de cada torneo.",
    },
  },
  {
    id: "roles",
    name: "Roles y permisos",
    tagline: "Cada uno ve lo que tiene que ver.",
    icon: ShieldCheckIcon,
    tone: "from-slate-500 to-slate-700",
    features: [
      "22 permisos con nivel de lectura o escritura",
      "Roles a medida: cajero, profe, encargado, dueño",
      "Descuentos y anulaciones con permiso aparte",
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
    name: "Dashboard",
    tagline: "El club entero, de un vistazo.",
    icon: LayoutDashboardIcon,
    tone: "from-teal-500 to-sky-500",
    features: [
      "Ventas del día por medio de pago",
      "Turnos jugados con cobro incompleto",
      "Cuentas abiertas y montos pendientes",
      "Torneos en curso y próximos",
    ],
    connectsTo: ["courts", "buffet", "tournaments", "roles"],
    links: {
      courts: "Avisa qué turnos jugados quedaron sin cobrar.",
      buffet: "Muestra las ventas del día y las cuentas abiertas.",
      tournaments: "Resume los torneos en curso y los próximos.",
      roles: "Se arma según lo que cada usuario puede ver.",
    },
  },
];

export const HERO_STATS = [
  { value: "12", label: "módulos integrados" },
  { value: "1", label: "ficha por cliente" },
  { value: "0", label: "planillas de Excel" },
  { value: "24/7", label: "cierres automáticos" },
];

export const PAINS = [
  { before: "La grilla en un cuaderno y los turnos fijos de memoria", after: "Grilla por cancha y semana de turnos fijos generada sola" },
  { before: "Armar el fixture del torneo un domingo entero", after: "Fixture automático que respeta la disponibilidad de cada pareja" },
  { before: "Contar la caja a mano y que nunca cierre", after: "Cierre diario automático, desglosado por medio de pago" },
  { before: "Revisar Mercado Pago movimiento por movimiento", after: "Cruce sugerido contra cada turno y cada pack" },
  { before: "Perseguir deudas de cantina y cuotas de clases", after: "Recordatorios con el detalle exacto, listos para WhatsApp" },
  { before: "Diseñar placas para redes en cada fecha", after: "Placas para historias con tus sponsors en un clic" },
  { before: "Invitar al torneo uno por uno sin saber a quién ya le escribiste", after: "Lista por categoría de quién falta anotarse, con el mensaje listo" },
  { before: "Conseguir sponsors sin nada concreto para ofrecerles", after: "Sus logos en cada flier y cada resultado que publica el club" },
];

export const ACHIEVEMENTS = [
  {
    title: "Un motor de fixtures de verdad",
    body: "Búsqueda heurística sobre miles de combinaciones posibles: respeta las franjas prohibidas de cada pareja, el descanso entre partidos y la disponibilidad de canchas, y antes optimiza la distribución en zonas para que los horarios cierren.",
    tag: "Torneos",
  },
  {
    title: "Progreso en vivo",
    body: "Regenerar un fixture grande muestra el avance en tiempo real, y nada se publica hasta que lo revisás. Los playoffs se previsualizan sin tocar lo ya jugado.",
    tag: "Torneos",
  },
  {
    title: "La caja se cierra sola",
    body: "Todos los días, sin que nadie tenga que acordarse, se calcula el cierre por medio de pago, producto y categoría. Si se reabre un día, queda registrada la revisión.",
    tag: "Caja",
  },
  {
    title: "Conciliación bancaria automática",
    body: "Cada mañana se descarga la liquidación de Mercado Pago y se propone el cruce con cada turno y cada pack. Los casos dudosos quedan marcados para revisar.",
    tag: "Finanzas",
  },
  {
    title: "Tarifas con memoria",
    body: "Cambiar precios no rompe el pasado: cada turno se valoriza con la tarifa vigente ese día y en esa franja horaria.",
    tag: "Canchas",
  },
  {
    title: "Diseño gráfico con sponsors incluidos",
    body: "Horarios, posiciones, resultados con foto y cuadros de playoffs se exportan como imágenes para redes. Los horarios, las posiciones y los resultados llevan hasta 12 logos de sponsors elegidos al azar, así todos tienen su exposición.",
    tag: "Redes",
  },
  {
    title: "WhatsApp que no parece spam",
    body: "Invitaciones, turnos libres, deudas y cuotas salen con el texto justo, y las plantillas rotan variantes para que no llegue siempre el mismo mensaje.",
    tag: "Comunicación",
  },
  {
    title: "Seguridad de nivel empresa",
    body: "Permisos dentro del token de sesión, reglas de acceso en la propia base de datos y un mapa que protege cada pantalla y cada endpoint. Tus datos los ve solo tu equipo.",
    tag: "Seguridad",
  },
];

export const ENGINEERING_STATS = [
  { value: "178", label: "endpoints protegidos" },
  { value: "29", label: "pantallas de gestión" },
  { value: "93", label: "archivos de tests automáticos" },
  { value: "22", label: "permisos granulares" },
];

export const CUSTOM_POINTS = [
  { title: "Módulos a la carta", body: "Reservas, clases, torneos, packs y cantina se prenden o apagan cuando quieras. Tu equipo ve solo lo que usás." },
  { title: "Tu marca", body: "Tu logo y tus colores en toda la aplicación y en las placas que compartís en redes." },
  { title: "Tu horario", body: "Zona horaria y día comercial propios: la caja de la noche cierra en el día que corresponde." },
  { title: "Tu equipo", body: "Roles para cajeros, profes y encargados, con permisos de lectura o escritura sección por sección." },
];

export const FAQ = [
  {
    q: "¿Tengo que contratar todos los módulos?",
    a: "No. Cada módulo se activa por separado. Podés arrancar con turnos y caja y sumar torneos, clases o cantina cuando quieras, sin migrar nada.",
  },
  {
    q: "¿Puedo venderle espacios a sponsors?",
    a: "Sí. Cargás sus logos una vez y aparecen solos en los fliers de horarios, posiciones y resultados de cada torneo, rotando para que todos tengan su lugar.",
  },
  {
    q: "¿Necesito instalar algo?",
    a: "No. Funciona en el navegador de la computadora, la tablet o el celular. Las pantallas de cartelería solo necesitan abrir un link.",
  },
  {
    q: "¿Cómo se integra con Mercado Pago?",
    a: "Cargás las credenciales de tu cuenta y el sistema descarga la liquidación todos los días para cruzarla con los cobros registrados.",
  },
  {
    q: "¿Mis datos están seguros?",
    a: "Los datos de tu club están aislados a nivel base de datos, y cada usuario accede solo a las secciones que su rol permite, en lectura o escritura.",
  },
  {
    q: "¿Ya se usa en un club real?",
    a: "Sí. Nació y se usa todos los días en Padel Center Puan, donde se probó cada módulo con turnos, torneos y cantina reales.",
  },
];
