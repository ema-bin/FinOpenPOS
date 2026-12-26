import { NextResponse } from "next/server";
import { PlayerAccountError } from "./types";

export function playerAccountErrorResponse(error: unknown) {
  if (error instanceof PlayerAccountError) {
    return NextResponse.json({ error: error.message, code: error.code }, { status: error.status });
  }
  return NextResponse.json({ error: "No pudimos completar la operación." }, { status: 500 });
}

export function publicGenericOk(message = "Recibimos tu solicitud. El complejo la va a revisar.") {
  return NextResponse.json({ ok: true, message });
}
