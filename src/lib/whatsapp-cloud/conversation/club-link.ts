/** Sin 0/O/1/I para que el código se pueda dictar o copiar sin errores. */
const CODE_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
export const PUBLIC_CODE_LENGTH = 6;

const CODE_IN_TEXT = /(?:^|[^a-z0-9])pcp-([a-z0-9]{4,10})(?![a-z0-9])/i;

export function generatePublicCode(random: () => number = Math.random): string {
  let code = "";
  for (let i = 0; i < PUBLIC_CODE_LENGTH; i++) {
    code += CODE_ALPHABET[Math.floor(random() * CODE_ALPHABET.length)];
  }
  return code;
}

export function isValidPublicCode(code: string): boolean {
  return /^[A-Z0-9]{4,10}$/.test(code);
}

/** Código "PCP-XXXX" dentro de un mensaje (aunque el usuario haya editado el resto). */
export function extractClubCode(text: string | null | undefined): string | null {
  const match = (text ?? "").match(CODE_IN_TEXT);
  return match ? match[1].toUpperCase() : null;
}

export function clubLinkMessage(clubName: string, code: string): string {
  return `Hola, quiero jugar en ${clubName}. [PCP-${code}]`;
}

/** Link wa.me al número central con el mensaje precargado. null si falta el número. */
export function buildClubWhatsAppLink(
  centralNumber: string | null | undefined,
  clubName: string,
  code: string
): string | null {
  const digits = (centralNumber ?? "").replace(/\D/g, "");
  if (!digits) return null;
  return `https://wa.me/${digits}?text=${encodeURIComponent(clubLinkMessage(clubName, code))}`;
}
