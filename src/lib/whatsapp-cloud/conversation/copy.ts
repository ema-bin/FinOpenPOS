/** Textos del bot. Español argentino, con voseo. */

function hello(name: string | null): string {
  return name ? `¡Hola, ${name}! 👋` : "¡Hola! 👋";
}

function place(club: { name: string; city: string | null; province: string | null }): string {
  const where = [club.city, club.province].filter(Boolean).join(", ");
  return where ? `${club.name} (${where})` : club.name;
}

export const COPY = {
  welcomeAskLocation: "¡Hola! 👋 Bienvenido a PadelCentral.\n\n¿En qué localidad querés jugar?",
  askLocation: "¿En qué localidad querés jugar?",
  askLocationAgain: "Decime en qué localidad querés jugar, o el nombre del complejo.",
  changeClub: "Dale, busquemos otro complejo.\n\n¿En qué localidad querés jugar?",
  restart: "Listo, empezamos de nuevo.\n\n¿En qué localidad querés jugar?",
  noClubsInLocality: "Todavía no tenemos complejos disponibles en esa localidad.\n\n¿Querés buscar en otra?",
  refineSearch: "Encontré muchos resultados. ¿Me das un poco más de detalle? Podés escribir la localidad o el nombre del complejo.",
  clubUnavailable: "Ese complejo no está disponible por WhatsApp en este momento.\n\n¿En qué localidad querés jugar?",
  staleOption: "Esa opción ya no está vigente.",
  unsupportedMessage: "Por ahora solo puedo leer mensajes de texto 🙂",
  invalidOption: "No encontré esa opción. Elegí una de la lista o escribí el número.",
  pickHint: "Elegí uno de la lista o escribí el número.",
  pickNumber: "Escribí el número.",
  listButton: "Ver opciones",
  moreOption: "Ver más",
  searchOtherOption: "Buscar otro complejo",
  continueHere: "Continuar acá",
  changeClubButton: "Cambiar complejo",
  noActiveClub: "Todavía no elegiste un complejo.\n\n¿En qué localidad querés jugar?",

  clubSelected(club: { name: string }): string {
    return `¡Perfecto! 🎾\n\nEstás en ${club.name}.\n\nPodés escribir "Cambiar complejo" cuando quieras.`;
  },
  onlyClubInLocality(club: { name: string; city: string | null }): string {
    const city = club.city ? ` en ${club.city}` : "";
    return `Por ahora el único complejo disponible${city} es ${club.name}. 🎾\n\nYa quedaste ahí. Podés escribir "Cambiar complejo" cuando quieras.`;
  },
  enteredByLink(club: { name: string }, name: string | null): string {
    return `${hello(name)}\n\nEstás en ${club.name}. 🎾\n\nPodés escribir "Cambiar complejo" cuando quieras.`;
  },
  recurring(club: { name: string }, name: string | null): string {
    return `${hello(name)}\n\nEstás en ${club.name}.\n\nPodés cambiar de complejo cuando quieras.`;
  },
  singleAssociation(club: { name: string }, name: string | null): string {
    return `${hello(name)}\n\nEstás en ${club.name}.\n\n¿Querés continuar acá o cambiar de complejo?`;
  },
  multipleAssociations(name: string | null): string {
    return `${hello(name)}\n\n¿Con qué complejo querés continuar?`;
  },
  clubsInLocality(city: string): string {
    return `Estos son los complejos disponibles en ${city}.`;
  },
  clubsMatching: "Encontré estos complejos.",
  whichClub: "¿Con cuál querés continuar?",
  localityChoice: "Encontré varias localidades con ese nombre. ¿Cuál es la tuya?",
  confirmedHere(club: { name: string }): string {
    return `¡Genial! Seguimos en ${club.name}. 🎾`;
  },
  whereAmI(club: { name: string; city: string | null; province: string | null }): string {
    return `Estás en ${place(club)}.\n\nPodés escribir "Cambiar complejo" cuando quieras.`;
  },
  clubNoLongerAvailable(name: string | null): string {
    const which = name ? name : "El complejo que tenías elegido";
    return `${which} ya no está disponible por WhatsApp.\n\n¿En qué localidad querés jugar?`;
  },
  selectedIdle(club: { name: string }): string {
    return `Estás en ${club.name}. Por ahora desde acá puedo ayudarte a elegir el complejo.\n\nEscribí "Ayuda" para ver las opciones.`;
  },
  help(hasClub: boolean): string {
    const lines = [
      "Podés escribirme:",
      '• "Cambiar complejo" para elegir otro',
      '• "Dónde estoy" para ver en qué complejo estás',
      '• "Reiniciar" para empezar de nuevo',
    ];
    if (!hasClub) lines.push("", "O decime en qué localidad querés jugar.");
    if (hasClub) {
      lines.splice(1, 0, '• "Reservar" o "Disponibilidad"', '• "Mis reservas"', '• "Contactar al complejo"', '• "Menú"');
    }
    return lines.join("\n");
  },

  mainMenu(clubName: string, name: string | null): string {
    const hi = name ? `¡Hola, ${name}! 👋` : "¡Hola! 👋";
    return `${hi}\n\n🎾 ${clubName}\n\n¿Qué querés hacer?`;
  },
  askDay: "¿Para qué día querés jugar?",
  askCustomDay: "Escribí la fecha. Por ejemplo: lunes, 21/12 o 21/12/2026.",
  invalidDate: "No entendí esa fecha. Probá con hoy, mañana, un día de la semana o 21/12.",
  pastDate: "Esa fecha ya pasó. ¿Para qué día querés jugar?",
  ambiguousDate(options: string[]): string {
    return `¿Cuál de estas fechas?\n\n${options.map((option, index) => `${index + 1}. ${option}`).join("\n")}`;
  },
  noSchedule(dateLabel: string): string {
    return `📅 Todavía no tenemos habilitada la agenda para el ${dateLabel}.\n\nSi querés reservar con mayor anticipación, comunicate directamente con el complejo.`;
  },
  closedDay(dateLabel: string): string {
    return `El complejo permanece cerrado el ${dateLabel}.`;
  },
  fullyBooked: "Por el momento no tenemos turnos disponibles para ese día.",
  noEligible: "No quedan horarios disponibles para reservar por WhatsApp en esa fecha.",
  availabilityIntro(clubName: string, dateLabel: string): string {
    return `🎾 ${clubName}\n📅 ${dateLabel}\n\nEstos son los turnos disponibles.`;
  },
  pickSlot: "Seleccioná un turno para continuar.",
  pickCourt(startTime: string): string {
    return `¿Qué cancha querés para las ${startTime}?`;
  },
  slotTaken: "Ese turno acaba de ser reservado por otra persona.\n\nTe mostramos los horarios que siguen disponibles.",
  slotGone: "Ese horario ya no está disponible.",
  changedOffer: "Cambió el horario o el precio. Revisalo de nuevo antes de confirmar.",
  askPlayerName: "Para completar tu primera reserva necesitamos algunos datos.\n\n¿Cuál es tu nombre y apellido?",
  needFullName: "Necesito nombre y apellido, por ejemplo: Juan Pérez.",
  confirmPlayer(name: string, phone: string): string {
    return `¿Son correctos estos datos?\n\nNombre: ${name}\nTeléfono: ${phone}`;
  },
  newPlayersOff: "Este complejo no toma reservas de jugadores nuevos por WhatsApp. Comunicate con la administración.",
  ambiguousPlayer: "No pude identificarte con seguridad. Comunicate con el complejo para reservar.",
  playerBlocked: "No puedo completar la reserva con este registro. Comunicate con el complejo.",
  bookingLimit(max: number): string {
    return `Ya tenés ${max} reservas futuras en este complejo. Cancelá alguna o comunicate con la administración.`;
  },
  bookingsOff: "Este complejo todavía no toma reservas por WhatsApp. Podés consultar disponibilidad o contactar a la administración.",
  confirmBooking(lines: string[], cancelNote: string): string {
    return `🎾 Confirmá tu reserva\n\n${lines.join("\n")}\n\n${cancelNote}`;
  },
  cancelPolicy(hoursLabel: string): string {
    return `Podés cancelar por WhatsApp hasta ${hoursLabel} antes del turno.`;
  },
  cancelAtClub: "Las cancelaciones se gestionan directamente con el complejo.",
  cancelWarning(hoursLabel: string): string {
    return `⚠️ Como falta menos de ${hoursLabel} para el turno, esta reserva no podrá cancelarse automáticamente por WhatsApp.\n\nUna vez confirmada, deberás comunicarte directamente con el complejo para solicitar una cancelación.`;
  },
  booked(lines: string[]): string {
    return `✅ ¡Reserva confirmada!\n\n${lines.join("\n")}\n\n¡Nos vemos en la cancha! 🎾`;
  },
  noBookings(clubName: string): string {
    return `Por el momento no tenés reservas pendientes en ${clubName}.`;
  },
  bookingsIntro(clubName: string): string {
    return `📋 Tus próximas reservas\n\n🎾 ${clubName}`;
  },
  pickBooking: "Seleccioná una reserva para ver el detalle.",
  askCancel: "¿Seguro que querés cancelar esta reserva?",
  cancelled: "✅ Tu reserva fue cancelada correctamente.",
  cancelLate(hoursLabel: string): string {
    return `No es posible cancelar esta reserva por WhatsApp porque faltan menos de ${hoursLabel} para el turno.\n\nPor favor, comunicate directamente con el complejo.`;
  },
  cancelAtDesk: "Esta reserva se cancela con la administración del complejo.",
  cancellationsOff: "Las cancelaciones por WhatsApp no están habilitadas. Comunicate directamente con el complejo.",
  contactIntro: "Podés escribirle a la administración del complejo:",
  contactMissing: "Este complejo todavía no publicó un WhatsApp de administración.",
  flowAbandoned: "Listo, dejamos eso ahí.",
  expiredBooking: "Esa consulta venció. Pedime de nuevo la disponibilidad.",
  otherDay: "Otra fecha",
  today: "Hoy",
  tomorrow: "Mañana",
  bookAction: "Reservar turno",
  seeAvailability: "Ver disponibilidad",
  myBookings: "Mis reservas",
  moreOptions: "Más opciones",
  contactClub: "Contactar",
  backMenu: "Volver al menú",
  confirmBookingBtn: "Confirmar reserva",
  otherSlot: "Elegir otro turno",
  cancelFlow: "Cancelar",
  confirmYes: "Confirmar",
  correctData: "Corregir",
  cancelYes: "Sí, cancelar",
  keepBooking: "Mantener reserva",
  bookAnother: "Reservar otro turno",
  searchOtherDay: "Buscar otro día",
  chooseOtherDate: "Elegir otra fecha",
} as const;
