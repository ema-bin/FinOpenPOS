export const dynamic = "force-dynamic";
export const maxDuration = 60;

import { NextResponse } from "next/server";
import { requirePermission } from "@/lib/auth/require-permission";
import { ClubContextError } from "@/lib/clubs/actor-club";
import {
  analyzeDayDiff,
  buildDiffDayPayload,
  DiffAnalysisOpenAIError,
  diffSummary,
  validateDiffAnalysis,
  type DayForDiffAnalysis,
} from "@/lib/finance/diff-analysis";
import { loadDaySettlement } from "@/lib/finance/load-day-settlement";
import { createRepositories } from "@/lib/repository-factory";

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const DEFAULT_MODEL = "gpt-4o-mini";

function failure(error: unknown) {
  if (error instanceof ClubContextError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }
  const message = error instanceof Error ? error.message : "Internal server error";
  const status = message === "Unauthorized" ? 401 : message === "Forbidden" ? 403 : 500;
  return NextResponse.json({ error: message }, { status });
}

export async function POST(request: Request) {
  try {
    // Cuesta plata y es de finanzas: solo escritura de finance.manage.
    const auth = await requirePermission("finance.manage");
    if (!auth.ok) return auth.response;

    const apiKey = process.env.OPENAI_API_KEY?.trim();
    if (!apiKey) {
      return NextResponse.json(
        { error: "Falta configurar OPENAI_API_KEY en el servidor para usar el análisis con IA." },
        { status: 503 },
      );
    }
    const model = process.env.OPENAI_MODEL?.trim() || DEFAULT_MODEL;

    const body = (await request.json().catch(() => null)) as { date?: unknown } | null;
    const date = String(body?.date ?? "");
    if (!DATE.test(date)) {
      return NextResponse.json({ error: "La fecha no es válida." }, { status: 400 });
    }

    const day = await loadDaySettlement(auth.userId, date);
    if ("error" in day) return day.error;

    const summary = diffSummary(day.methods);
    if (!summary.anyDiff) {
      return NextResponse.json(
        { error: "Este día no tiene diferencias para analizar en los medios que concilian." },
        { status: 400 },
      );
    }

    // Reserva de cada turno y notas del día: suman contexto, pero si esa carga
    // falla el análisis sigue con lo demás.
    let reservations: DayForDiffAnalysis["reservations"] = [];
    let dayNotes: string | null = null;
    try {
      const repos = await createRepositories();
      const [reservationRows, note] = await Promise.all([
        repos.courtReservations.listDay(date).catch(() => []),
        repos.courtSlotDayNotes.findByDate(date).catch(() => null),
      ]);
      reservations = reservationRows;
      dayNotes = note?.notes ?? null;
    } catch (error) {
      console.error("POST /court-balance/analyze-diff contexto del día:", error);
    }

    const payload = buildDiffDayPayload({
      date,
      timezone: day.timezone,
      methods: day.methods,
      charges: day.charges,
      slots: day.slots,
      packs: day.packs,
      prizes: day.prizes,
      manualExpenses: day.manualExpenses,
      reservations,
      dayNotes,
      pendingScript: day.pendingScript,
    });

    const raw = await analyzeDayDiff(payload, { apiKey, model });
    const analysis = validateDiffAnalysis(raw, payload);
    if (!analysis) {
      return NextResponse.json(
        { error: "ChatGPT devolvió un análisis que no se pudo verificar contra los datos del día. Probá de nuevo." },
        { status: 502 },
      );
    }

    return NextResponse.json({
      date,
      model,
      generatedAt: new Date().toISOString(),
      summary: {
        totalDifferenceCents: summary.totalDifferenceCents,
        compensatesBetweenMethods: summary.compensatesBetweenMethods,
        differences: summary.differences,
      },
      analysis,
    });
  } catch (error) {
    if (error instanceof DiffAnalysisOpenAIError) {
      console.error("POST /court-balance/analyze-diff OpenAI:", error.code, error.message);
      if (error.code === "timeout") {
        return NextResponse.json(
          { error: "La consulta a ChatGPT tardó demasiado. Probá de nuevo en un rato." },
          { status: 504 },
        );
      }
      return NextResponse.json(
        { error: "ChatGPT no pudo analizar el día. Probá de nuevo en un rato." },
        { status: 502 },
      );
    }
    console.error("POST /court-balance/analyze-diff error:", error);
    return failure(error);
  }
}
