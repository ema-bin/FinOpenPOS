"use client";

import { useQuery } from "@tanstack/react-query";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { weekdayOf } from "@/lib/class-time";
import { reconciliationTone, type ExpectedBySource } from "@/lib/finance/settlement-match";
import type { TournamentPrize } from "@/lib/finance/class-tournament-charges";
import { cn } from "@/lib/utils";
import { usePermissions } from "@/components/permissions-provider";
import { ExpectedSources } from "@/components/court-balance/ExpectedSources";
import { ExpenseNoteInput } from "@/components/court-balance/ExpenseNoteInput";
import { CourtOccupancyCard } from "@/components/court-balance/CourtOccupancyCard";
import { TONE_CARD, TONE_TEXT } from "@/components/court-balance/SettlementMatch";
import type { CourtOccupancy } from "@/lib/court-occupancy";

type MonthDay = { date: string; expectedCents: number; collectedCents: number };

type MonthMethod = {
  paymentMethodId: number;
  paymentMethodName: string;
  expectedCents: number;
  collectedCents: number;
  reconciles?: boolean;
  sources?: ExpectedBySource;
};

type MonthExpense = {
  id: number;
  sourceId: string | null;
  at: string | null;
  amountCents: number;
  kind: "collection" | "yield" | "withdrawal" | "refund";
  paymentMethodName: string;
  description?: string | null;
};

type MonthResponse = {
  balance: { slotRevenueCents: number; packRevenueCents: number; totalRevenueCents: number };
  expectedCents: number;
  collectedCents: number;
  sources?: ExpectedBySource;
  prizes?: TournamentPrize[];
  pendingScript?: string | null;
  methods: MonthMethod[];
  days: MonthDay[];
  timezone?: string;
  expenses?: MonthExpense[];
  occupancy?: CourtOccupancy | null;
};

function pesos(cents: number) {
  return (cents / 100).toLocaleString("es-AR", { style: "currency", currency: "ARS" });
}

function whenOf(iso: string | null, timeZone: string) {
  if (!iso) return "Sin fecha";
  return new Intl.DateTimeFormat("es-AR", {
    timeZone,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(new Date(iso));
}

function chip(cents: number) {
  return (cents / 100).toLocaleString("es-AR", { maximumFractionDigits: 0 });
}

const WEEKDAYS = ["Lu", "Ma", "Mi", "Ju", "Vi", "Sá", "Do"];

export function MonthBalance({ month, onPickDay }: { month: string; onPickDay: (date: string) => void }) {
  const { can, loading: permissionsLoading } = usePermissions();
  const canWrite = !permissionsLoading && can("finance.manage");
  const query = useQuery({
    queryKey: ["court-balance-month", month],
    enabled: /^\d{4}-\d{2}$/.test(month),
    queryFn: async (): Promise<MonthResponse> => {
      const response = await fetch(`/api/court-balance/month?month=${month}`, { cache: "no-store" });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.error || "No se pudo cargar el mes.");
      return body;
    },
  });
  const data = query.data;
  const difference = data ? data.collectedCents - data.expectedCents : 0;
  const tone = reconciliationTone(difference);
  const lead = data && data.days.length > 0 ? (weekdayOf(data.days[0].date) + 6) % 7 : 0;
  const expenses = data?.expenses ?? [];
  const expenseCents = expenses.reduce((total, expense) => total + expense.amountCents, 0);
  const prizes = data?.prizes ?? [];
  const timeZone = data?.timezone || "America/Argentina/Buenos_Aires";

  return (
    <section className="space-y-4">
      {query.isLoading && <p className="text-sm text-muted-foreground">Cargando el mes…</p>}
      {query.isError && (
        <p className="text-sm text-destructive">{query.error instanceof Error ? query.error.message : "No se pudo cargar el mes."}</p>
      )}
      {data && (
        <>
          <div className="grid gap-3 md:grid-cols-3">
            <div className="rounded-lg border p-3">
              <p className="text-xs text-muted-foreground">Turnos del mes</p>
              <p className="text-lg font-semibold">{pesos(data.balance.slotRevenueCents)}</p>
            </div>
            <div className="rounded-lg border p-3">
              <p className="text-xs text-muted-foreground">Packs del mes</p>
              <p className="text-lg font-semibold">{pesos(data.balance.packRevenueCents)}</p>
            </div>
            <div className="rounded-lg border p-3">
              <p className="text-xs text-muted-foreground">Balance del mes</p>
              <p className="text-lg font-semibold">{pesos(data.balance.totalRevenueCents)}</p>
            </div>
          </div>

          <CourtOccupancyCard occupancy={data.occupancy} title="Ocupación del mes" />

          <div className={cn("grid gap-3 rounded-lg border p-3 md:grid-cols-3", TONE_CARD[tone.tone])}>
            <div>
              <p className="text-xs text-muted-foreground">Debía entrar</p>
              <p className="text-lg font-semibold">{pesos(data.expectedCents)}</p>
              <ExpectedSources sources={data.sources} />
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Entró en la cuenta</p>
              <p className="text-lg font-semibold">{pesos(data.collectedCents)}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Diferencia</p>
              <p className="text-lg font-semibold">{pesos(difference)}</p>
              <p className="text-xs">{tone.label}</p>
            </div>
          </div>

          {data.pendingScript ? (
            <p className="text-sm text-destructive">
              Clases y torneos todavía no se suman. Falta aplicar {data.pendingScript}
            </p>
          ) : null}

          {data.methods.length > 0 && (
            <section className="space-y-2">
              <h2 className="text-sm font-semibold">Por medio de pago</h2>
              <p className="text-xs text-muted-foreground">
                Solo Mercado Pago se compara con lo que entró en la cuenta, y ahí se suman las clases y los torneos que entran en ese medio.
              </p>
              <div className="space-y-2 md:hidden">
                {data.methods.map((method) => {
                  if (method.reconciles === false) {
                    return (
                      <div key={method.paymentMethodId} className="space-y-2 rounded-lg border p-3">
                        <p className="font-medium">{method.paymentMethodName}</p>
                        <div>
                          <p className="text-xs text-muted-foreground">Registrado</p>
                          <p className="text-sm font-semibold">{pesos(method.expectedCents)}</p>
                          <ExpectedSources sources={method.sources} />
                        </div>
                        <p className="text-xs text-muted-foreground">Sin conciliación</p>
                      </div>
                    );
                  }
                  const methodDifference = method.collectedCents - method.expectedCents;
                  const methodTone = reconciliationTone(methodDifference);
                  return (
                    <div key={method.paymentMethodId} className={cn("space-y-2 rounded-lg border p-3", TONE_CARD[methodTone.tone])}>
                      <p className="font-medium">{method.paymentMethodName}</p>
                      <div className="grid grid-cols-3 gap-2">
                        <div>
                          <p className="text-xs text-muted-foreground">Debía entrar</p>
                          <p className="text-sm font-semibold">{pesos(method.expectedCents)}</p>
                          <ExpectedSources sources={method.sources} />
                        </div>
                        <div>
                          <p className="text-xs text-muted-foreground">Entró</p>
                          <p className="text-sm font-semibold">{pesos(method.collectedCents)}</p>
                        </div>
                        <div>
                          <p className="text-xs text-muted-foreground">Diferencia</p>
                          <p className={cn("text-sm font-semibold", TONE_TEXT[methodTone.tone])}>{pesos(methodDifference)}</p>
                          <p className={cn("text-xs", TONE_TEXT[methodTone.tone])}>{methodTone.label}</p>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
              <div className="hidden rounded-lg border md:block">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Medio</TableHead>
                      <TableHead className="text-right">Debía entrar</TableHead>
                      <TableHead className="text-right">Entró</TableHead>
                      <TableHead className="text-right">Diferencia</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.methods.map((method) => {
                      if (method.reconciles === false) {
                        return (
                          <TableRow key={method.paymentMethodId}>
                            <TableCell>{method.paymentMethodName}</TableCell>
                            <TableCell className="text-right">
                              {pesos(method.expectedCents)}
                              <ExpectedSources sources={method.sources} />
                            </TableCell>
                            <TableCell className="text-right text-muted-foreground">—</TableCell>
                            <TableCell className="text-right text-muted-foreground">Sin conciliación</TableCell>
                          </TableRow>
                        );
                      }
                      const methodDifference = method.collectedCents - method.expectedCents;
                      const methodTone = reconciliationTone(methodDifference);
                      return (
                        <TableRow key={method.paymentMethodId} className={TONE_CARD[methodTone.tone]}>
                          <TableCell>{method.paymentMethodName}</TableCell>
                          <TableCell className="text-right">
                            {pesos(method.expectedCents)}
                            <ExpectedSources sources={method.sources} />
                          </TableCell>
                          <TableCell className="text-right">{pesos(method.collectedCents)}</TableCell>
                          <TableCell className={cn("text-right", TONE_TEXT[methodTone.tone])}>
                            {pesos(methodDifference)}
                            <span className="ml-2 text-xs">{methodTone.label}</span>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            </section>
          )}

          {prizes.length > 0 && (
            <section className="space-y-2">
              <h2 className="text-sm font-semibold">Premios de torneos en efectivo</h2>
              <p className="text-xs text-muted-foreground">
                Sale de las inscripciones pagadas en el mes, con cualquier medio. No cambia lo que debía entrar en Mercado Pago.
              </p>
              <div className="space-y-2 rounded-lg border p-3">
                {prizes.map((prize) => (
                  <div key={prize.tournamentId} className="flex items-start justify-between gap-3 text-sm">
                    <div>
                      <p>{prize.tournamentName}</p>
                      <p className="text-xs text-muted-foreground">{prize.percent}% de {pesos(prize.collectedCents)}</p>
                    </div>
                    <p className="font-semibold">{pesos(prize.prizeCents)}</p>
                  </div>
                ))}
                <div className="flex justify-between gap-3 border-t pt-2 text-sm font-semibold">
                  <p>Total a repartir</p>
                  <p>{pesos(prizes.reduce((total, prize) => total + prize.prizeCents, 0))}</p>
                </div>
              </div>
            </section>
          )}

          <section className="space-y-2">
            <h2 className="text-sm font-semibold">Gastos</h2>
            <p className="text-xs text-muted-foreground">
              Movimientos en los que salió plata. No entran en lo cobrado de canchas.
            </p>
            <div className="rounded-lg border p-3">
              <p className="text-xs text-muted-foreground">Total</p>
              <p className="text-lg font-semibold">{pesos(expenseCents)}</p>
            </div>
            {expenses.length === 0 ? (
              <p className="text-sm text-muted-foreground">No hay gastos en el mes.</p>
            ) : (
              <>
                <div className="space-y-2 md:hidden">
                  {expenses.map((expense) => (
                    <div key={expense.id} className="space-y-1 rounded-lg border p-3">
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-sm whitespace-nowrap">{whenOf(expense.at, timeZone)}</p>
                        <p className="text-sm font-semibold">{pesos(expense.amountCents)}</p>
                      </div>
                      <p className="text-sm">{expense.paymentMethodName}</p>
                      <p className="text-xs text-muted-foreground">{expense.sourceId ?? "Sin operación"}</p>
                      <ExpenseNoteInput
                        rowId={expense.id}
                        initialValue={expense.description}
                        canWrite={canWrite}
                        invalidateKey={["court-balance-month", month]}
                      />
                    </div>
                  ))}
                </div>
                <div className="hidden rounded-lg border md:block">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Fecha</TableHead>
                        <TableHead>Operación</TableHead>
                        <TableHead>Medio</TableHead>
                        <TableHead>Descripción</TableHead>
                        <TableHead className="text-right">Monto</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {expenses.map((expense) => (
                        <TableRow key={expense.id}>
                          <TableCell className="whitespace-nowrap">{whenOf(expense.at, timeZone)}</TableCell>
                          <TableCell>{expense.sourceId ?? "Sin operación"}</TableCell>
                          <TableCell>{expense.paymentMethodName}</TableCell>
                          <TableCell>
                            <ExpenseNoteInput
                              rowId={expense.id}
                              initialValue={expense.description}
                              canWrite={canWrite}
                              invalidateKey={["court-balance-month", month]}
                            />
                          </TableCell>
                          <TableCell className="text-right whitespace-nowrap">{pesos(expense.amountCents)}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </>
            )}
          </section>

          <div>
            <p className="mb-2 text-xs text-muted-foreground">Cada día: arriba lo que debía entrar, abajo lo que entró.</p>
            <div className="grid grid-cols-7 gap-1">
              {WEEKDAYS.map((label) => (
                <p key={label} className="text-center text-[10px] text-muted-foreground">{label}</p>
              ))}
              {Array.from({ length: lead }, (_, index) => (
                <div key={`empty-${index}`} />
              ))}
              {data.days.map((day) => {
                const quiet = day.expectedCents === 0 && day.collectedCents === 0;
                const dayTone = reconciliationTone(day.collectedCents - day.expectedCents);
                return (
                  <button
                    key={day.date}
                    type="button"
                    className={cn(
                      "rounded-md border px-0.5 py-1 text-center leading-tight",
                      quiet ? "border-border bg-background" : TONE_CARD[dayTone.tone],
                    )}
                    onClick={() => onPickDay(day.date)}
                  >
                    <p className="text-xs font-medium">{Number(day.date.slice(8, 10))}</p>
                    {quiet ? (
                      <p className="text-[10px] text-muted-foreground">—</p>
                    ) : (
                      <>
                        <p className="text-[10px]">{chip(day.expectedCents)}</p>
                        <p className="text-[10px]">{chip(day.collectedCents)}</p>
                      </>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </>
      )}
    </section>
  );
}
