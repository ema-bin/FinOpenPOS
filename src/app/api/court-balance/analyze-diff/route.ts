import { publicFailureMessage } from "@/lib/api-error";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

import { NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth/require-permission";
import { ClubContextError } from "@/lib/clubs/actor-club";
import {
  buildDiffPayload,
  DiffAnalysisAIError,
  diffSummary,
  explainDayDiff,
  parseDiffExplanation,
  reservationNames,
  type DiffExplanation,
  type DiffPayload,
} from "@/lib/finance/diff-analysis";
import { crossByTime } from "@/lib/finance/diff-crossing";
import { loadDaySettlement } from "@/lib/finance/load-day-settlement";
import { createRepositories } from "@/lib/repository-factory";
import type { CourtReservationSlot } from "@/repositories/court-reservations.repository";

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const DEFAULT_MODEL = "gemini-3.5-flash-lite";

function failure(error: unknown) {
  if (error instanceof ClubContextError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }
  const message = error instanceof Error ? error.message : "Internal server error";
  const status = message === "Unauthorized" ? 401 : message === "Forbidden" ? 403 : 500;
  return NextResponse.json({ error: status >= 500 ? publicFailureMessage(error) : message }, { status });
}

/** La explicación es un extra: si Gemini falla, el cruce se muestra igual. */
async function explain(payload: DiffPayload, model: string): Promise<{ explanation: DiffExplanation | null; aiError: string | null }> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return { explanation: null, aiError: "Falta configurar GEMINI_API_KEY en el servidor." };
  try {
    const explanation = parseDiffExplanation(await explainDayDiff(payload, { apiKey, model }));
    return { explanation, aiError: explanation ? null : "Gemini no devolvió una explicación legible." };
  } catch (error) {
    if (!(error instanceof DiffAnalysisAIError)) throw error;
    console.error("POST /court-balance/analyze-diff Gemini:", error.code, error.message);
    return { explanation: null, aiError: error.message };
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requirePermission("finance.manage");
    if (!auth.ok) return auth.response;

    const body = (await request.json().catch(() => null)) as { date?: unknown } | null;
    const date = String(body?.date ?? "");
    if (!DATE.test(date)) {
      return NextResponse.json({ error: "La fecha no es válida." }, { status: 400 });
    }

    const day = await loadDaySettlement(auth.userId, date);
    if ("error" in day) return day.error;
    if (!diffSummary(day.methods).anyDiff) {
      return NextResponse.json(
        { error: "Este día no tiene diferencias para analizar en los medios que concilian." },
        { status: 400 },
      );
    }

    // Reservas y notas suman contexto. Si esa carga falla, el análisis sigue.
    const repos = await createRepositories();
    const [reservations, note] = await Promise.all([
      repos.courtReservations.listDay(date).catch((error): CourtReservationSlot[] => {
        console.error("POST /court-balance/analyze-diff reservas:", error);
        return [];
      }),
      repos.courtSlotDayNotes.findByDate(date).catch((error) => {
        console.error("POST /court-balance/analyze-diff notas:", error);
        return null;
      }),
    ]);

    const crossings = crossByTime({
      date,
      timezone: day.timezone,
      methods: day.methods,
      charges: day.charges,
      slots: day.slots,
      reservationNames: reservationNames(reservations),
    });
    const model = process.env.GEMINI_MODEL?.trim() || DEFAULT_MODEL;
    const payload = buildDiffPayload(
      {
        date,
        timezone: day.timezone,
        methods: day.methods,
        charges: day.charges,
        slots: day.slots,
        packs: day.packs,
        manualExpenses: day.manualExpenses,
        reservations,
        dayNotes: note?.notes ?? null,
      },
      crossings,
    );
    const { explanation, aiError } = await explain(payload, model);
    return NextResponse.json({ date, model, crossings, explanation, aiError });
  } catch (error) {
    console.error("POST /court-balance/analyze-diff error:", error);
    return failure(error);
  }
}
