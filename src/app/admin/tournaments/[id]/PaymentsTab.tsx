"use client";

import { useState, useMemo } from "react";
import React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Loader2Icon, SaveIcon } from "lucide-react";
import { toast } from "sonner";
import { TournamentPrizeCard } from "./TournamentPrizeCard";
import { tournamentsService, paymentMethodsService } from "@/services";
import type { TournamentDTO, TournamentRegistrationPaymentDTO } from "@/models/dto/tournament";

async function fetchPayments(tournamentId: number) {
  return tournamentsService.getRegistrationPayments(tournamentId);
}

async function fetchPaymentMethods() {
  const tournament = await paymentMethodsService.getAll(true, "TOURNAMENT");
  if (tournament.length > 0) return tournament;
  return paymentMethodsService.getAll(true);
}

export default function PaymentsTab({ 
  tournament 
}: { 
  tournament: Pick<TournamentDTO, "id" | "registration_fee"> 
}) {
  const queryClient = useQueryClient();
  const [saving, setSaving] = useState(false);
  type LocalPaymentRow = {
    has_paid: boolean;
    is_registration_free: boolean;
    apply_registration_discount: boolean;
    payment_method_id: number | null;
    notes: string | null;
  };

  const [localPayments, setLocalPayments] = useState<Map<string, LocalPaymentRow>>(new Map());

  const {
    data: paymentsData,
    isLoading,
    isError,
    error,
  } = useQuery({
    queryKey: ["tournament-payments", tournament.id],
    queryFn: () => fetchPayments(tournament.id),
    retry: 1,
  });

  const { data: paymentMethods } = useQuery({
    queryKey: ["payment-methods"],
    queryFn: fetchPaymentMethods,
  });

  const payments = paymentsData?.payments || [];
  const registrationFee = paymentsData?.registration_fee ?? tournament.registration_fee ?? 0;
  const discountPercent = paymentsData?.pricing_settings?.puntuable_lower_category_discount_percent ?? 20;
  const paymentMethodsList = paymentMethods || [];

  const getAmountDue = (p: TournamentRegistrationPaymentDTO) =>
    typeof p.amount_due === "number" ? p.amount_due : registrationFee;

  const getEffectiveRow = (
    p: TournamentRegistrationPaymentDTO,
    key: string
  ): LocalPaymentRow => {
    const local = localPayments.get(key);
    if (local) return local;
    return {
      has_paid: p.has_paid,
      is_registration_free: p.is_registration_free ?? false,
      apply_registration_discount: p.apply_registration_discount ?? false,
      payment_method_id: p.payment_method_id,
      notes: p.notes,
    };
  };

  const manualDiscountAmount = () => {
    const pct = Math.min(100, Math.max(0, discountPercent));
    return Math.round(Math.max(0, registrationFee) * (1 - pct / 100) * 100) / 100;
  };

  const getDisplayAmountDue = (p: TournamentRegistrationPaymentDTO, key: string) => {
    const row = getEffectiveRow(p, key);
    if (row.is_registration_free) return 0;
    if (row.apply_registration_discount) return manualDiscountAmount();
    if (typeof p.rules_amount_due === "number") return p.rules_amount_due;
    return getAmountDue(p);
  };

  const getDisplayPricingReason = (p: TournamentRegistrationPaymentDTO, key: string) => {
    const row = getEffectiveRow(p, key);
    if (row.is_registration_free) return "Inscripción gratis (manual)";
    if (row.apply_registration_discount) return `Descuento ${discountPercent}% (manual)`;
    return p.rules_pricing_reason ?? p.pricing_reason ?? "—";
  };

  // Agrupar pagos por equipo
  const paymentsByTeam = new Map<number, TournamentRegistrationPaymentDTO[]>();
  payments.forEach((payment) => {
    const teamId = payment.tournament_team_id;
    if (!paymentsByTeam.has(teamId)) {
      paymentsByTeam.set(teamId, []);
    }
    paymentsByTeam.get(teamId)!.push(payment);
  });

  const handlePaymentChange = (
    p: TournamentRegistrationPaymentDTO,
    key: string,
    hasPaid: boolean
  ) => {
    const current = getEffectiveRow(p, key);
    setLocalPayments(new Map(localPayments.set(key, {
      ...current,
      has_paid: hasPaid,
    })));
  };

  const handleMethodChange = (p: TournamentRegistrationPaymentDTO, key: string, methodId: string) => {
    const current = getEffectiveRow(p, key);
    setLocalPayments(new Map(localPayments.set(key, {
      ...current,
      payment_method_id: methodId === "none" ? null : Number(methodId),
    })));
  };

  const handleRegistrationFreeChange = (
    p: TournamentRegistrationPaymentDTO,
    key: string,
    isFree: boolean
  ) => {
    const current = getEffectiveRow(p, key);
    setLocalPayments(new Map(localPayments.set(key, {
      ...current,
      is_registration_free: isFree,
      apply_registration_discount: isFree ? false : current.apply_registration_discount,
    })));
  };

  const handleRegistrationDiscountChange = (
    p: TournamentRegistrationPaymentDTO,
    key: string,
    applyDiscount: boolean
  ) => {
    const current = getEffectiveRow(p, key);
    setLocalPayments(new Map(localPayments.set(key, {
      ...current,
      apply_registration_discount: applyDiscount,
      is_registration_free: applyDiscount ? false : current.is_registration_free,
    })));
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const updates = Array.from(localPayments.entries()).map(([key, data]) => {
        const [teamId, playerId] = key.split('_').map(Number);
        const existingPayment = payments.find(
          p => p.tournament_team_id === teamId && p.player_id === playerId
        );
        return {
          teamId,
          playerId,
          paymentId: existingPayment?.id,
          data,
        };
      });

      await Promise.all(
        updates.map(async ({ teamId, playerId, paymentId, data }) => {
          if (paymentId) {
            await tournamentsService.updateRegistrationPayment(tournament.id, paymentId, data);
          } else {
            await tournamentsService.createRegistrationPayment(
              tournament.id, 
              teamId, 
              playerId,
              data
            );
          }
        })
      );

      toast.success("Pagos actualizados correctamente");
      queryClient.invalidateQueries({ queryKey: ["tournament-payments", tournament.id] });
      setLocalPayments(new Map());
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Error al guardar pagos");
    } finally {
      setSaving(false);
    }
  };

  const getPaymentKey = (teamId: number, playerId: number) => `${teamId}_${playerId}`;

  const hasChanges = localPayments.size > 0;

  // Calcular estadísticas
  const totalPlayers = payments.length;
  const paidPlayers = payments.filter(p => {
    const key = getPaymentKey(p.tournament_team_id, p.player_id);
    const row = getEffectiveRow(p, key);
    return row.has_paid;
  }).length;
  const totalExpected = payments.reduce(
    (sum, p) => sum + getDisplayAmountDue(p, getPaymentKey(p.tournament_team_id, p.player_id)),
    0
  );
  const totalPaid = payments.reduce((sum, p) => {
    const key = getPaymentKey(p.tournament_team_id, p.player_id);
    const row = getEffectiveRow(p, key);
    return row.has_paid ? sum + getDisplayAmountDue(p, key) : sum;
  }, 0);

  // Calcular recaudación por medio de pago
  const revenueByPaymentMethod = useMemo(() => {
    const revenueMap = new Map<number, { name: string; amount: number; count: number }>();

    payments.forEach(payment => {
      const key = getPaymentKey(payment.tournament_team_id, payment.player_id);
      const row = getEffectiveRow(payment, key);
      const hasPaid = row.has_paid;
      const methodId = row.payment_method_id;

      if (hasPaid && methodId) {
        const method = paymentMethodsList.find(m => m.id === methodId);
        const methodName = method?.name || `Método #${methodId}`;
        
        const existing = revenueMap.get(methodId) || {
          name: methodName,
          amount: 0,
          count: 0,
        };
        
        existing.amount += getDisplayAmountDue(payment, key);
        existing.count += 1;
        revenueMap.set(methodId, existing);
      }
    });

    return Array.from(revenueMap.values()).sort((a, b) => b.amount - a.amount);
  }, [payments, localPayments, paymentMethodsList, registrationFee, discountPercent]);

  if (isLoading) {
    return (
      <Card>
        <CardContent className="p-6 text-center">
          <Loader2Icon className="h-8 w-8 animate-spin mx-auto" />
        </CardContent>
      </Card>
    );
  }

  if (isError) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Pagos de Inscripción</CardTitle>
          <CardDescription>
            No se pudieron cargar los datos de pagos. Suele deberse a que falta aplicar la migración
            SQL en la base (columna{" "}
            <code className="rounded bg-muted px-1 text-xs">is_registration_free</code> en{" "}
            <code className="rounded bg-muted px-1 text-xs">tournament_registration_payments</code>
            ).
          </CardDescription>
        </CardHeader>
        <CardContent className="text-sm text-destructive">
          {error instanceof Error ? error.message : "Error desconocido"}
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Pagos de Inscripción</CardTitle>
        <CardDescription>
          Registrar pagos por jugador. Los descuentos por categoría en puntuables vienen de la
          configuración global ({discountPercent}%). Con <strong>Descuento</strong> se aplica ese
          mismo porcentaje a mano. Con <strong>Gratis</strong> la inscripción queda en $0.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="space-y-4">
          {/* Resumen de pagos */}
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-5 gap-4 p-4 bg-muted rounded-lg">
              <div>
                <div className="text-sm text-muted-foreground">Cuota base (torneo)</div>
                <div className="text-2xl font-bold">${registrationFee.toFixed(2)}</div>
              </div>
              <div>
                <div className="text-sm text-muted-foreground">Total jugadores</div>
                <div className="text-2xl font-bold">{totalPlayers}</div>
              </div>
              <div>
                <div className="text-sm text-muted-foreground">Jugadores pagados</div>
                <div className="text-2xl font-bold text-green-600">{paidPlayers}</div>
              </div>
              <div>
                <div className="text-sm text-muted-foreground">Total recaudado</div>
                <div className="text-2xl font-bold text-green-600">${totalPaid.toFixed(2)}</div>
              </div>
              <div>
                <div className="text-sm text-muted-foreground">Faltante recaudado</div>
                <div className="text-2xl font-bold text-red-600">${(totalExpected - totalPaid).toFixed(2)}</div>
              </div>
            </div>

            <TournamentPrizeCard tournamentId={tournament.id} totalPaid={totalPaid} />

            {/* Recaudación por medio de pago */}
            {revenueByPaymentMethod.length > 0 && (
              <div className="p-4 bg-muted rounded-lg border">
                <h3 className="text-sm font-semibold mb-3">Recaudación por medio de pago</h3>
                <div className="space-y-2">
                  {revenueByPaymentMethod.map((method) => (
                    <div key={method.name} className="flex items-center justify-between text-sm">
                      <span className="text-muted-foreground">
                        {method.name}
                        <span className="ml-2 text-xs">({method.count} jug.)</span>
                      </span>
                      <span className="font-semibold">
                        ${method.amount.toFixed(2)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="flex justify-end max-md:justify-stretch">
            <Button 
              className="max-md:w-full"
              onClick={handleSave} 
              disabled={!hasChanges || saving}
            >
              {saving ? (
                <>
                  <Loader2Icon className="h-4 w-4 animate-spin mr-2" />
                  Guardando...
                </>
              ) : (
                <>
                  <SaveIcon className="h-4 w-4 mr-2" />
                  Guardar cambios
                </>
              )}
            </Button>
          </div>

          <div className="space-y-3 md:hidden">
            {payments.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                No hay equipos registrados todavía
              </p>
            ) : (
              Array.from(paymentsByTeam.entries()).map(([teamId, teamPayments]) => {
                const teamName = teamPayments[0]?.team?.display_name || `Equipo #${teamId}`;
                const ordered = [...teamPayments].sort((a, b) => a.player_id - b.player_id);
                return (
                  <div key={teamId} className="space-y-3 rounded-lg border p-3">
                    <div className="font-medium">{teamName}</div>
                    {ordered.map((payment) => {
                      const key = getPaymentKey(teamId, payment.player_id);
                      const row = getEffectiveRow(payment, key);
                      const playerName = payment.player
                        ? `${payment.player.first_name} ${payment.player.last_name}`
                        : "Jugador";
                      return (
                        <div key={key} className="space-y-2 border-t pt-3">
                          <div className="flex items-start justify-between gap-2">
                            <span className="font-medium">{playerName}</span>
                            <span className={row.has_paid ? "font-medium text-green-700" : ""}>
                              ${getDisplayAmountDue(payment, key).toFixed(2)}
                            </span>
                          </div>
                          <label className="flex items-center gap-2 text-sm">
                            <Checkbox
                              checked={row.is_registration_free}
                              onCheckedChange={(checked) =>
                                handleRegistrationFreeChange(payment, key, checked as boolean)
                              }
                              aria-label="Inscripción gratis"
                            />
                            Gratis
                          </label>
                          <label className="flex items-center gap-2 text-sm">
                            <Checkbox
                              checked={row.apply_registration_discount}
                              onCheckedChange={(checked) =>
                                handleRegistrationDiscountChange(payment, key, checked as boolean)
                              }
                              aria-label="Aplicar descuento del torneo"
                            />
                            Descuento {discountPercent}%
                          </label>
                          <label className="flex items-center gap-2 text-sm">
                            <Checkbox
                              checked={row.has_paid}
                              onCheckedChange={(checked) =>
                                handlePaymentChange(payment, key, checked as boolean)
                              }
                              aria-label="Pagó inscripción"
                            />
                            Pagó
                          </label>
                          <Select
                            value={row.payment_method_id?.toString() || "none"}
                            onValueChange={(value) => handleMethodChange(payment, key, value)}
                            disabled={!row.has_paid}
                          >
                            <SelectTrigger className="w-full">
                              <SelectValue placeholder="Seleccionar método" />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="none">No especificado</SelectItem>
                              {paymentMethodsList.map((method) => (
                                <SelectItem key={method.id} value={method.id.toString()}>
                                  {method.name}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          <p className="text-xs text-muted-foreground">
                            {getDisplayPricingReason(payment, key)}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                );
              })
            )}
          </div>
          <div className="hidden rounded-lg border md:block">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Pareja</TableHead>
                  <TableHead>Jugador</TableHead>
                  <TableHead className="text-center w-[72px]">Gratis</TableHead>
                  <TableHead className="text-center w-[88px]">Descuento</TableHead>
                  <TableHead className="text-center w-[72px]">Pagó</TableHead>
                  <TableHead className="min-w-[140px]">Medio de pago</TableHead>
                  <TableHead className="text-right">Cuota</TableHead>
                  <TableHead className="text-muted-foreground min-w-[120px]">Detalle</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {payments.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={8} className="text-center text-muted-foreground">
                      No hay equipos registrados todavía
                    </TableCell>
                  </TableRow>
                ) : (
                  Array.from(paymentsByTeam.entries()).map(([teamId, teamPayments]) => {
                    const teamName = teamPayments[0]?.team?.display_name || `Equipo #${teamId}`;
                    const [player1Payment, player2Payment] = teamPayments.sort((a, b) => 
                      a.player_id - b.player_id
                    );

                    return (
                      <React.Fragment key={teamId}>
                        {/* Jugador 1 */}
                        {player1Payment && (() => {
                          const key = getPaymentKey(teamId, player1Payment.player_id);
                          const row = getEffectiveRow(player1Payment, key);
                          const hasPaid = row.has_paid;
                          const isFree = row.is_registration_free;
                          const hasDiscount = row.apply_registration_discount;
                          const methodId = row.payment_method_id;
                          const playerName = player1Payment.player 
                            ? `${player1Payment.player.first_name} ${player1Payment.player.last_name}`
                            : 'Jugador 1';

                          return (
                            <TableRow key={`${teamId}_${player1Payment.player_id}`}>
                              <TableCell className="font-medium align-top">
                                {teamPayments.indexOf(player1Payment) === 0 && (
                                  <div className="font-medium">{teamName}</div>
                                )}
                              </TableCell>
                              <TableCell>{playerName}</TableCell>
                              <TableCell className="text-center">
                                <Checkbox
                                  checked={isFree}
                                  onCheckedChange={(checked) =>
                                    handleRegistrationFreeChange(
                                      player1Payment,
                                      key,
                                      checked as boolean
                                    )
                                  }
                                  aria-label="Inscripción gratis"
                                />
                              </TableCell>
                              <TableCell className="text-center">
                                <Checkbox
                                  checked={hasDiscount}
                                  onCheckedChange={(checked) =>
                                    handleRegistrationDiscountChange(
                                      player1Payment,
                                      key,
                                      checked as boolean
                                    )
                                  }
                                  aria-label="Aplicar descuento del torneo"
                                />
                              </TableCell>
                              <TableCell className="text-center">
                                <Checkbox
                                  checked={hasPaid}
                                  onCheckedChange={(checked) =>
                                    handlePaymentChange(player1Payment, key, checked as boolean)
                                  }
                                  aria-label="Pagó inscripción"
                                />
                              </TableCell>
                              <TableCell>
                                <Select
                                  value={methodId?.toString() || "none"}
                                  onValueChange={(value) =>
                                    handleMethodChange(player1Payment, key, value)
                                  }
                                  disabled={!hasPaid}
                                >
                                  <SelectTrigger className="w-full">
                                    <SelectValue placeholder="Seleccionar método" />
                                  </SelectTrigger>
                                  <SelectContent>
                                    <SelectItem value="none">No especificado</SelectItem>
                                    {paymentMethodsList.map((method) => (
                                      <SelectItem key={method.id} value={method.id.toString()}>
                                        {method.name}
                                      </SelectItem>
                                    ))}
                                  </SelectContent>
                                </Select>
                              </TableCell>
                              <TableCell className="text-right">
                                <span className={hasPaid ? "text-green-700 font-medium" : ""}>
                                  ${getDisplayAmountDue(player1Payment, key).toFixed(2)}
                                </span>
                              </TableCell>
                              <TableCell className="text-xs text-muted-foreground max-w-[240px] align-top">
                                {getDisplayPricingReason(player1Payment, key)}
                              </TableCell>
                            </TableRow>
                          );
                        })()}

                        {/* Jugador 2 */}
                        {player2Payment && (() => {
                          const key = getPaymentKey(teamId, player2Payment.player_id);
                          const row = getEffectiveRow(player2Payment, key);
                          const hasPaid = row.has_paid;
                          const isFree = row.is_registration_free;
                          const hasDiscount = row.apply_registration_discount;
                          const methodId = row.payment_method_id;
                          const playerName = player2Payment.player 
                            ? `${player2Payment.player.first_name} ${player2Payment.player.last_name}`
                            : 'Jugador 2';

                          return (
                            <TableRow key={`${teamId}_${player2Payment.player_id}`}>
                              <TableCell className="font-medium align-top">
                                {/* Solo mostrar nombre del equipo en la primera fila */}
                              </TableCell>
                              <TableCell>{playerName}</TableCell>
                              <TableCell className="text-center">
                                <Checkbox
                                  checked={isFree}
                                  onCheckedChange={(checked) =>
                                    handleRegistrationFreeChange(
                                      player2Payment,
                                      key,
                                      checked as boolean
                                    )
                                  }
                                  aria-label="Inscripción gratis"
                                />
                              </TableCell>
                              <TableCell className="text-center">
                                <Checkbox
                                  checked={hasDiscount}
                                  onCheckedChange={(checked) =>
                                    handleRegistrationDiscountChange(
                                      player2Payment,
                                      key,
                                      checked as boolean
                                    )
                                  }
                                  aria-label="Aplicar descuento del torneo"
                                />
                              </TableCell>
                              <TableCell className="text-center">
                                <Checkbox
                                  checked={hasPaid}
                                  onCheckedChange={(checked) =>
                                    handlePaymentChange(player2Payment, key, checked as boolean)
                                  }
                                  aria-label="Pagó inscripción"
                                />
                              </TableCell>
                              <TableCell>
                                <Select
                                  value={methodId?.toString() || "none"}
                                  onValueChange={(value) =>
                                    handleMethodChange(player2Payment, key, value)
                                  }
                                  disabled={!hasPaid}
                                >
                                  <SelectTrigger className="w-full">
                                    <SelectValue placeholder="Seleccionar método" />
                                  </SelectTrigger>
                                  <SelectContent>
                                    <SelectItem value="none">No especificado</SelectItem>
                                    {paymentMethodsList.map((method) => (
                                      <SelectItem key={method.id} value={method.id.toString()}>
                                        {method.name}
                                      </SelectItem>
                                    ))}
                                  </SelectContent>
                                </Select>
                              </TableCell>
                              <TableCell className="text-right">
                                <span className={hasPaid ? "text-green-700 font-medium" : ""}>
                                  ${getDisplayAmountDue(player2Payment, key).toFixed(2)}
                                </span>
                              </TableCell>
                              <TableCell className="text-xs text-muted-foreground max-w-[240px] align-top">
                                {getDisplayPricingReason(player2Payment, key)}
                              </TableCell>
                            </TableRow>
                          );
                        })()}
                      </React.Fragment>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
