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
    return lines.join("\n");
  },
} as const;
