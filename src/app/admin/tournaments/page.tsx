"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { BanIcon, Loader2Icon, PencilIcon, PlusIcon, Trash2Icon } from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

import type { TournamentDTO, TournamentListItem } from "@/models/dto/tournament";
import type { TournamentStatus } from "@/models/db/tournament";
import { tournamentStatusLabel } from "@/lib/tournament-status-labels";
import type { Category } from "@/models/db/category";
import { tournamentsService } from "@/services";
import { RankingPuntuableSection } from "@/components/ranking-puntuable-section";
import { RegistrationPricingSettingsSection } from "./RegistrationPricingSettingsSection";
import { usePermissions } from "@/components/permissions-provider";
import { toast } from "sonner";
import { isAmericanoFormat, isMinitorneoFormat } from "@/lib/tournament-format";
import { suggestedMatchMinutes } from "@/lib/americano/estimate";

type FormatChoice = "standard" | "minitorneo" | "master" | "americano_individual" | "americano_pairs" | "americano_mixed";

function asFormat(value: string): FormatChoice {
  if (
    value === "minitorneo" ||
    value === "master" ||
    value === "americano_individual" ||
    value === "americano_pairs" ||
    value === "americano_mixed"
  ) {
    return value;
  }
  return "standard";
}

export default function TournamentsPage() {
  const { can, loading: permsLoading } = usePermissions();
  const canWrite = !permsLoading && can("tournaments.manage");
  const canDelete = !permsLoading && can("tournaments.delete");
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [tournamentToCancel, setTournamentToCancel] = useState<TournamentListItem | null>(null);
  const [tournaments, setTournaments] = useState<TournamentListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [name, setName] = useState("");
  const [categoryId, setCategoryId] = useState<number | null>(null);
  const [isPuntuable, setIsPuntuable] = useState(false);
  const [format, setFormat] = useState<FormatChoice>("standard");
  const [pointsTarget, setPointsTarget] = useState(15);
  const [startDate, setStartDate] = useState("");
  const [startTime, setStartTime] = useState("19:00");
  const [transitionMinutes, setTransitionMinutes] = useState(3);
  const [selectedCourts, setSelectedCourts] = useState<number[]>([]);
  const [isGrandPrix, setIsGrandPrix] = useState(false);
  const [isSuma13Damas, setIsSuma13Damas] = useState(false);

  const { data: categories = [] } = useQuery<Category[]>({
    queryKey: ["categories", "libre"],
    queryFn: async () => {
      const res = await fetch("/api/categories?type=libre");
      if (!res.ok) throw new Error("Failed to fetch categories");
      return res.json();
    },
    staleTime: 1000 * 60 * 10,
  });
  const { data: categoriesDamas = [] } = useQuery<Category[]>({
    queryKey: ["categories", "damas"],
    queryFn: async () => {
      const res = await fetch("/api/categories?type=damas");
      if (!res.ok) throw new Error("Failed to fetch categories");
      return res.json();
    },
    staleTime: 1000 * 60 * 10,
  });
  const suma13Category = categoriesDamas.find((c) => c.name === "Suma 13 damas");
  const selectableCategories = useMemo(
    () =>
      [...categories, ...categoriesDamas.filter((c) => c.name !== "Suma 13 damas")].sort(
        (a, b) => a.name.localeCompare(b.name, "es")
      ),
    [categories, categoriesDamas]
  );
  const [isCategorySpecific, setIsCategorySpecific] = useState(false);
  const [hasSuperTiebreak, setHasSuperTiebreak] = useState(false);
  const [matchDuration, setMatchDuration] = useState<number>(60);
  const [matchDurationQuarters, setMatchDurationQuarters] = useState<number>(60);
  const [registrationFee, setRegistrationFee] = useState<number>(0);
  const [creating, setCreating] = useState(false);
  const [groupSlots, setGroupSlots] = useState<Array<{ slot_date: string; start_time: string; end_time: string }>>([]);
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [tournamentToEdit, setTournamentToEdit] = useState<TournamentDTO | null>(null);
  const [updating, setUpdating] = useState(false);
  const router = useRouter();
  const [statusFilter, setStatusFilter] =
    useState<StatusFilterOption>("active");
  const [isFiltering, setIsFiltering] = useState(false);
  const hasFetchedRef = useRef(false);

  useEffect(() => {
    let isActive = true;
    const isFirstLoad = !hasFetchedRef.current;
    const statuses = getStatusesForFilter(statusFilter);

    const fetchData = async () => {
      try {
        if (isFirstLoad) {
          setLoading(true);
        } else {
          setIsFiltering(true);
        }

        const data = await tournamentsService.getAll(statuses);
        if (!isActive) return;
        setTournaments(data);
      } catch (err) {
        console.error(err);
      } finally {
        if (!isActive) return;
        if (isFirstLoad) {
          setLoading(false);
        } else {
          setIsFiltering(false);
        }
        hasFetchedRef.current = true;
      }
    };

    fetchData();

    return () => {
      isActive = false;
    };
  }, [statusFilter]);

  const handleCreate = async () => {
    if (!name.trim()) return;
    if (isAmericanoFormat(format)) {
      if (!startDate.trim()) {
        toast.error("Definí la fecha del americano.");
        return;
      }
      if (!startTime.trim()) {
        toast.error("Definí la hora de inicio.");
        return;
      }
    }
    try {
      setCreating(true);
      const created = await tournamentsService.create({
        name,
        start_date: isAmericanoFormat(format) ? startDate : "",
        end_date: isAmericanoFormat(format) ? startDate : "",
        description: null,
        category_id: isSuma13Damas ? (suma13Category?.id ?? null) : (isCategorySpecific ? categoryId ?? null : null),
        is_category_specific: isCategorySpecific && !isSuma13Damas,
        is_suma_13_damas: isSuma13Damas,
        is_puntuable: format === "master" || isAmericanoFormat(format) ? false : isPuntuable,
        is_grand_prix: format === "master" || isAmericanoFormat(format) ? false : isPuntuable && isGrandPrix,
        ...(format === "master" || format === "minitorneo" || isAmericanoFormat(format) ? { format } : {}),
        ...(isAmericanoFormat(format)
          ? {
              points_target: pointsTarget,
              start_time: startTime,
              transition_minutes: transitionMinutes,
              group_schedule_court_ids: selectedCourts,
            }
          : {}),
        has_super_tiebreak: isAmericanoFormat(format) || isMinitorneoFormat(format) ? false : hasSuperTiebreak,
        match_duration: isAmericanoFormat(format) ? suggestedMatchMinutes(pointsTarget) : matchDuration,
        match_duration_quarters_onwards: matchDurationQuarters,
        registration_fee: registrationFee,
        group_slots:
          groupSlots.filter(
            (s) =>
              s.slot_date.trim() !== "" &&
              s.start_time.trim() !== "" &&
              s.end_time.trim() !== ""
          ).length > 0
            ? groupSlots.filter(
                (s) =>
                  s.slot_date.trim() !== "" &&
                  s.start_time.trim() !== "" &&
                  s.end_time.trim() !== ""
              )
            : undefined,
      });
      setDialogOpen(false);
      setName("");
      setCategoryId(null);
      setIsPuntuable(false);
      setFormat("standard");
      setIsGrandPrix(false);
      setIsCategorySpecific(false);
      setIsSuma13Damas(false);
      setHasSuperTiebreak(false);
      setMatchDuration(60);
      setRegistrationFee(0);
      setGroupSlots([]);
      setTournaments((prev) => [created, ...prev]);
      router.push(`/admin/tournaments/${created.id}`);
    } catch (err) {
      console.error(err);
      toast.error(err instanceof Error ? err.message : "No se pudo crear el torneo.");
    } finally {
      setCreating(false);
    }
  };

  const openEditDialog = async (t: TournamentListItem) => {
    try {
      const full = await tournamentsService.getById(t.id);
      setTournamentToEdit(full);
      setName(full.name);
      setCategoryId(full.category_id ?? null);
      setIsPuntuable(full.is_puntuable ?? false);
      setFormat(asFormat(full.format ?? "standard"));
      setIsGrandPrix(full.is_grand_prix ?? false);
      setIsCategorySpecific(full.is_category_specific ?? false);
      setIsSuma13Damas(full.is_suma_13_damas ?? false);
      setMatchDuration(full.match_duration ?? 60);
      setMatchDurationQuarters(full.match_duration_quarters_onwards ?? full.match_duration ?? 60);
      setHasSuperTiebreak(full.has_super_tiebreak ?? false);
      setRegistrationFee(full.registration_fee ?? 0);
      setEditDialogOpen(true);
    } catch (err) {
      console.error(err);
    }
  };

  const handleUpdate = async () => {
    if (!tournamentToEdit || !name.trim()) return;
    try {
      setUpdating(true);
      const updated = await tournamentsService.update(tournamentToEdit.id, {
        name: name.trim(),
        category_id: isSuma13Damas ? (suma13Category?.id ?? null) : (isCategorySpecific ? categoryId : null),
        is_puntuable: format === "master" || isAmericanoFormat(format) ? false : isPuntuable,
        is_grand_prix: format === "master" || isAmericanoFormat(format) ? false : isPuntuable && isGrandPrix,
        ...(tournamentToEdit.status === "draft" ? { format } : {}),
        is_category_specific: isCategorySpecific && !isSuma13Damas,
        is_suma_13_damas: isSuma13Damas,
        match_duration: matchDuration,
        match_duration_quarters_onwards: matchDurationQuarters,
        has_super_tiebreak: isMinitorneoFormat(format) ? false : hasSuperTiebreak,
        registration_fee: registrationFee,
      });
      setTournaments((prev) =>
        prev.map((t) => (t.id === updated.id ? { ...t, name: updated.name, category_id: updated.category_id, category: updated.category, is_puntuable: updated.is_puntuable, is_grand_prix: updated.is_grand_prix, is_category_specific: updated.is_category_specific, is_suma_13_damas: updated.is_suma_13_damas, format: updated.format } : t))
      );
      setEditDialogOpen(false);
      setTournamentToEdit(null);
    } catch (err) {
      console.error(err);
    } finally {
      setUpdating(false);
    }
  };

  if (loading) {
    return (
      <div className="h-[80vh] flex items-center justify-center">
        <Loader2Icon className="h-10 w-10 animate-spin" />
      </div>
    );
  }

  return (
    <Card className="p-6 flex flex-col gap-4">
      <CardHeader className="p-0 flex items-center justify-between">
        <div>
          <CardTitle>Torneos</CardTitle>
          <CardDescription>
            Gestioná torneos, equipos, grupos y playoffs.
          </CardDescription>
        </div>
        <div className="flex items-center gap-2 max-md:flex-wrap">
          <Button size="sm" variant="outline" onClick={() => router.push("/admin/tournaments/schedule-review")}>
            Revisión global
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => router.push("/admin/tournaments/playoffs-ready")}
          >
            Playoffs global
          </Button>
          {canWrite ? (
            <Button size="sm" onClick={() => setDialogOpen(true)}>
              <PlusIcon className="w-4 h-4 mr-1" />
              Nuevo torneo
            </Button>
          ) : null}
        </div>
      </CardHeader>
      <CardContent className="p-0 pt-4 space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:gap-3">
            <Label htmlFor="tournament-status-filter">Estado</Label>
            <Select
              defaultValue={statusFilter}
              value={statusFilter}
              onValueChange={(value) =>
                setStatusFilter(value as StatusFilterOption)
              }
            >
              <SelectTrigger className="w-44">
                <SelectValue placeholder="Estado" />
              </SelectTrigger>
              <SelectContent>
                {statusFilterOptions.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {isFiltering && (
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <Loader2Icon className="h-4 w-4 animate-spin" />
              Actualizando...
            </div>
          )}
        </div>

        <RegistrationPricingSettingsSection />

        {tournaments.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Todavía no creaste ningún torneo.
          </p>
        ) : (
          <div className="space-y-2">
            {tournaments.map((t) => (
              <div
                key={t.id}
                className="w-full text-left border rounded-lg px-4 py-3 hover:bg-muted flex items-center justify-between group"
              >
                <button
                  className="flex-1 min-w-0 text-left"
                  onClick={() => router.push(`/admin/tournaments/${t.id}`)}
                >
                  <div className="font-semibold">{t.name}</div>
                  <div className="text-xs text-muted-foreground">
                    {t.category ?? "Sin categoría"} • {tournamentStatusLabel(t.status)}
                    {t.format === "master" ? " • Master" : ""}
                    {t.format === "minitorneo" ? " • Minitorneo" : ""}
                    {isAmericanoFormat(t.format) ? " • Americano" : ""}
                  </div>
                </button>
                <div className="flex shrink-0 items-center">
                  {canWrite && t.status === "draft" && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 opacity-70 hover:opacity-100"
                      onClick={(e) => {
                        e.stopPropagation();
                        openEditDialog(t);
                      }}
                      aria-label="Editar torneo"
                    >
                      <PencilIcon className="h-4 w-4" />
                    </Button>
                  )}
                  {canDelete && t.status !== "cancelled" ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 text-destructive opacity-70 hover:text-destructive hover:opacity-100"
                      disabled={deletingId === t.id}
                      onClick={(e) => {
                        e.stopPropagation();
                        setTournamentToCancel(t);
                      }}
                      aria-label="Cancelar torneo"
                    >
                      <BanIcon className="h-4 w-4" />
                    </Button>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        )}
        <div className="pt-4 border-t">
          <RankingPuntuableSection />
        </div>
      </CardContent>

      <Dialog
        open={dialogOpen}
        onOpenChange={(open) => {
          setDialogOpen(open);
          if (!open) setGroupSlots([]);
        }}
      >
        <DialogContent className="max-h-[90vh] flex flex-col p-0 gap-0">
          <DialogHeader className="px-6 pt-6 pb-2 shrink-0">
            <DialogTitle>Nuevo torneo</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 px-6 pb-4 overflow-y-auto min-h-0 flex-1">
            <div className="space-y-1">
              <Label>Nombre</Label>
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ej: Torneo 7ma Mixto"
              />
            </div>
            <div className="space-y-1">
              <Label>Formato</Label>
              <Select
                value={format}
                onValueChange={(value) => {
                  const next = asFormat(value);
                  setFormat(next);
                  if (next === "master" || isAmericanoFormat(next)) {
                    setIsPuntuable(false);
                    setIsGrandPrix(false);
                  }
                  if (next === "minitorneo" || isAmericanoFormat(next)) {
                    setHasSuperTiebreak(false);
                  }
                }}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="standard">Estándar</SelectItem>
                  <SelectItem value="minitorneo">Minitorneo (a un set)</SelectItem>
                  <SelectItem value="master">Master (8 parejas, o 6 por excepción)</SelectItem>
                  <SelectItem value="americano_individual">Americano individual</SelectItem>
                  <SelectItem value="americano_pairs">Americano de parejas fijas</SelectItem>
                  <SelectItem value="americano_mixed">Americano mixto</SelectItem>
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">
                {format === "master"
                  ? "2 zonas. Con 8 parejas, todos contra todos. Con 6, cada una juega 2 partidos. Clasifican 2 y juegan semis cruzadas."
                  : isAmericanoFormat(format)
                    ? "Evento continuo, a puntos. Todos tienen que estar disponibles durante todo el torneo."
                    : format === "minitorneo"
                      ? "Igual que el estándar, pero todos los partidos (zonas y playoffs) se juegan a un solo set."
                      : "El formato de siempre."}
              </p>
            </div>
            {format !== "master" && !isAmericanoFormat(format) && (
              <>
                <div className="flex items-center justify-between space-x-2 py-2">
                  <div className="space-y-0.5">
                    <Label htmlFor="create-puntuable">Puntuable</Label>
                    <p className="text-xs text-muted-foreground">Si suma para ranking o puntos</p>
                  </div>
                  <Switch
                    id="create-puntuable"
                    checked={isPuntuable}
                    onCheckedChange={(checked) => {
                      setIsPuntuable(checked);
                      if (!checked) setIsGrandPrix(false);
                    }}
                  />
                </div>
                <div className="flex items-center justify-between space-x-2 py-2">
                  <div className="space-y-0.5">
                    <Label htmlFor="create-grand-prix">Grand Prix</Label>
                    <p className="text-xs text-muted-foreground">Puntos de ranking ×2 (solo si es puntuable)</p>
                  </div>
                  <Switch
                    id="create-grand-prix"
                    checked={isGrandPrix}
                    onCheckedChange={setIsGrandPrix}
                    disabled={!isPuntuable}
                  />
                </div>
              </>
            )}
            <div className="flex items-center justify-between space-x-2 py-2">
              <div className="space-y-0.5">
                <Label htmlFor="create-suma-13">Suma 13 damas</Label>
                <p className="text-xs text-muted-foreground">Ambas mujeres; categorías damas suman ≥ 13</p>
              </div>
              <Switch
                id="create-suma-13"
                checked={isSuma13Damas}
                onCheckedChange={(checked) => {
                  setIsSuma13Damas(checked);
                  if (checked) setCategoryId(suma13Category?.id ?? null);
                  else if (!isCategorySpecific) setCategoryId(null);
                }}
              />
            </div>
            <div className="flex items-center justify-between space-x-2 py-2">
              <div className="space-y-0.5">
                <Label htmlFor="create-category-specific">De categoría específica</Label>
                <p className="text-xs text-muted-foreground">Restringir a una categoría libre o damas</p>
              </div>
              <Switch
                id="create-category-specific"
                checked={isCategorySpecific}
                onCheckedChange={(checked) => {
                  setIsCategorySpecific(checked);
                  if (!checked && !isSuma13Damas) setCategoryId(null);
                }}
                disabled={isSuma13Damas}
              />
            </div>
            {isSuma13Damas && (
              <p className="text-sm text-muted-foreground">Categoría del torneo: Suma 13 damas (para ranking)</p>
            )}
            {isCategorySpecific && !isSuma13Damas && (
              <div className="space-y-1">
                <Label>Categoría</Label>
                <Select value={categoryId != null ? String(categoryId) : "_"} onValueChange={(v) => setCategoryId(v === "_" ? null : Number(v))}>
                  <SelectTrigger>
                    <SelectValue placeholder="Seleccionar categoría" />
                  </SelectTrigger>
                  <SelectContent>
                    {selectableCategories.map((c) => (
                      <SelectItem key={c.id} value={String(c.id)}>
                        {c.name}
                        {c.type === "libre" ? " (Libre)" : " (Damas)"}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
            {isAmericanoFormat(format) ? (
              <div className="grid gap-3 rounded-md border p-3">
                <label className="grid gap-1 text-sm">
                  Puntos a alcanzar
                  <select className="h-9 rounded-md border bg-background px-2" value={pointsTarget} onChange={(event) => setPointsTarget(Number(event.target.value))}>
                    <option value={11}>11</option>
                    <option value={15}>15</option>
                    <option value={21}>21</option>
                  </select>
                </label>
                <label className="grid gap-1 text-sm">
                  Fecha *
                  <Input type="date" required value={startDate} onChange={(event) => setStartDate(event.target.value)} />
                </label>
                <label className="grid gap-1 text-sm">
                  Hora de inicio *
                  <Input type="time" required value={startTime} onChange={(event) => setStartTime(event.target.value)} />
                </label>
                <p className="text-xs text-muted-foreground">Fecha y hora definen los turnos que ocupa el americano. Canchas, cupo y rondas se terminan en la ficha. Duración sugerida del partido: {suggestedMatchMinutes(pointsTarget)} min.</p>
              </div>
            ) : null}
            {!isAmericanoFormat(format) ? <div className="space-y-1">
              <Label>Fase de grupos (minutos)</Label>
              <Input
                type="number"
                min="30"
                step="15"
                value={matchDuration}
                onChange={(e) => setMatchDuration(Number(e.target.value) || 90)}
                placeholder="60"
              />
            </div> : null}
            {!isAmericanoFormat(format) ? <div className="space-y-1">
              <Label>Playoffs —todas las rondas— (minutos)</Label>
              <Input
                type="number"
                min="30"
                step="15"
                value={matchDurationQuarters}
                onChange={(e) => setMatchDurationQuarters(Number(e.target.value) || 90)}
                placeholder="60"
              />
              <p className="text-xs text-muted-foreground">
                Primera: grupos. Segunda: todos los partidos de playoffs (16avos, octavos, cuartos, etc.).
              </p>
            </div> : null}
            <div className="space-y-1">
              <Label>Cuota de inscripción</Label>
              <Input
                type="number"
                min="0"
                step="1"
                value={registrationFee}
                onChange={(e) => setRegistrationFee(Math.max(0, Number(e.target.value) || 0))}
                placeholder="0"
              />
              <p className="text-xs text-muted-foreground">
                Monto en la moneda que uses (0 = sin cuota)
              </p>
            </div>
            {!isAmericanoFormat(format) && !isMinitorneoFormat(format) ? <div className="flex items-center justify-between space-x-2 py-2">
              <div className="space-y-0.5">
                <Label htmlFor="super-tiebreak">Super Tie-Break en 3er set</Label>
                <p className="text-xs text-muted-foreground">
                  Se aplicará a todos los matches excepto cuartos, semifinal y final
                </p>
              </div>
              <Switch
                id="super-tiebreak"
                checked={hasSuperTiebreak}
                onCheckedChange={setHasSuperTiebreak}
              />
            </div> : null}

            {!isAmericanoFormat(format) ? <div className="space-y-2 pt-2 border-t">
              <Label>Rangos horarios para partidos de zona</Label>
              <p className="text-xs text-muted-foreground">
                Definí por cada día un rango (ej. 9:00 a 22:00). Se generarán automáticamente slots de {matchDuration} min (duración del partido) dentro de cada rango.
              </p>
              {groupSlots.map((slot, idx) => (
                <div key={idx} className="flex flex-wrap items-end gap-2 p-2 rounded-md bg-muted/50">
                  <div className="space-y-1 min-w-[120px]">
                    <Label className="text-xs">Fecha</Label>
                    <Input
                      type="date"
                      value={slot.slot_date}
                      onChange={(e) =>
                        setGroupSlots((prev) =>
                          prev.map((s, i) => (i === idx ? { ...s, slot_date: e.target.value } : s))
                        )
                      }
                    />
                  </div>
                  <div className="space-y-1 w-24">
                    <Label className="text-xs">Desde</Label>
                    <Input
                      type="time"
                      value={slot.start_time}
                      onChange={(e) =>
                        setGroupSlots((prev) =>
                          prev.map((s, i) => (i === idx ? { ...s, start_time: e.target.value } : s))
                        )
                      }
                    />
                  </div>
                  <div className="space-y-1 w-24">
                    <Label className="text-xs">Hasta</Label>
                    <Input
                      type="time"
                      value={slot.end_time}
                      onChange={(e) =>
                        setGroupSlots((prev) =>
                          prev.map((s, i) => (i === idx ? { ...s, end_time: e.target.value } : s))
                        )
                      }
                    />
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="shrink-0 h-9 w-9 text-destructive hover:text-destructive"
                    onClick={() => setGroupSlots((prev) => prev.filter((_, i) => i !== idx))}
                    aria-label="Quitar slot"
                  >
                    <Trash2Icon className="h-4 w-4" />
                  </Button>
                </div>
              ))}
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  setGroupSlots((prev) => [
                    ...prev,
                    { slot_date: "", start_time: "09:00", end_time: "00:00" },
                  ])
                }
              >
                <PlusIcon className="h-4 w-4 mr-1" />
                Agregar rango horario
              </Button>
            </div> : null}
          </div>
          <DialogFooter className="px-6 py-4 border-t shrink-0">
            <Button
              onClick={handleCreate}
              disabled={creating || !name.trim()}
            >
              {creating && (
                <Loader2Icon className="mr-2 h-4 w-4 animate-spin" />
              )}
              Crear y abrir detalle
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={editDialogOpen}
        onOpenChange={(open) => {
          setEditDialogOpen(open);
          if (!open) {
            setTournamentToEdit(null);
            setName("");
            setCategoryId(null);
            setIsPuntuable(false);
            setIsGrandPrix(false);
            setIsCategorySpecific(false);
            setIsSuma13Damas(false);
            setMatchDuration(60);
            setHasSuperTiebreak(false);
            setRegistrationFee(0);
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Editar torneo</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1">
              <Label>Nombre</Label>
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ej: Torneo 7ma Mixto"
              />
            </div>
            <div className="space-y-1">
              <Label>Formato</Label>
              <Select
                value={format}
                onValueChange={(value) => {
                  const next = asFormat(value);
                  setFormat(next);
                  if (next === "master" || isAmericanoFormat(next)) {
                    setIsPuntuable(false);
                    setIsGrandPrix(false);
                  }
                  if (next === "minitorneo" || isAmericanoFormat(next)) {
                    setHasSuperTiebreak(false);
                  }
                }}
                disabled={tournamentToEdit?.status !== "draft"}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="standard">Estándar</SelectItem>
                  <SelectItem value="minitorneo">Minitorneo (a un set)</SelectItem>
                  <SelectItem value="master">Master (8 parejas, o 6 por excepción)</SelectItem>
                  <SelectItem value="americano_individual">Americano individual</SelectItem>
                  <SelectItem value="americano_pairs">Americano de parejas fijas</SelectItem>
                  <SelectItem value="americano_mixed">Americano mixto</SelectItem>
                </SelectContent>
              </Select>
              {tournamentToEdit?.status !== "draft" && (
                <p className="text-xs text-muted-foreground">
                  El formato se cambia solo mientras el torneo está en borrador.
                </p>
              )}
            </div>
            {format !== "master" && !isAmericanoFormat(format) && (
              <>
                <div className="flex items-center justify-between space-x-2 py-2">
                  <div className="space-y-0.5">
                    <Label htmlFor="edit-puntuable">Puntuable</Label>
                    <p className="text-xs text-muted-foreground">Si suma para ranking</p>
                  </div>
                  <Switch
                    id="edit-puntuable"
                    checked={isPuntuable}
                    onCheckedChange={(checked) => {
                      setIsPuntuable(checked);
                      if (!checked) setIsGrandPrix(false);
                    }}
                  />
                </div>
                <div className="flex items-center justify-between space-x-2 py-2">
                  <div className="space-y-0.5">
                    <Label htmlFor="edit-grand-prix">Grand Prix</Label>
                    <p className="text-xs text-muted-foreground">Puntos de ranking ×2 (solo si es puntuable)</p>
                  </div>
                  <Switch
                    id="edit-grand-prix"
                    checked={isGrandPrix}
                    onCheckedChange={setIsGrandPrix}
                    disabled={!isPuntuable}
                  />
                </div>
              </>
            )}
            <div className="flex items-center justify-between space-x-2 py-2">
              <div className="space-y-0.5">
                <Label htmlFor="edit-suma-13">Suma 13 damas</Label>
                <p className="text-xs text-muted-foreground">Ambas mujeres; categorías damas suman ≥ 13</p>
              </div>
              <Switch
                id="edit-suma-13"
                checked={isSuma13Damas}
                onCheckedChange={(checked) => {
                  setIsSuma13Damas(checked);
                  if (checked) setCategoryId(suma13Category?.id ?? null);
                  else if (!isCategorySpecific) setCategoryId(null);
                }}
              />
            </div>
            <div className="flex items-center justify-between space-x-2 py-2">
              <div className="space-y-0.5">
                <Label htmlFor="edit-category-specific">De categoría específica</Label>
                <p className="text-xs text-muted-foreground">Restringir a una categoría libre o damas</p>
              </div>
              <Switch
                id="edit-category-specific"
                checked={isCategorySpecific}
                onCheckedChange={(checked) => {
                  setIsCategorySpecific(checked);
                  if (!checked && !isSuma13Damas) setCategoryId(null);
                }}
                disabled={isSuma13Damas}
              />
            </div>
            {isSuma13Damas && (
              <p className="text-sm text-muted-foreground">Categoría del torneo: Suma 13 damas (para ranking)</p>
            )}
            {isCategorySpecific && !isSuma13Damas && (
              <div className="space-y-1">
                <Label>Categoría</Label>
                <Select value={categoryId != null ? String(categoryId) : "_"} onValueChange={(v) => setCategoryId(v === "_" ? null : Number(v))}>
                  <SelectTrigger>
                    <SelectValue placeholder="Seleccionar categoría" />
                  </SelectTrigger>
                  <SelectContent>
                    {selectableCategories.map((c) => (
                      <SelectItem key={c.id} value={String(c.id)}>
                        {c.name}
                        {c.type === "libre" ? " (Libre)" : " (Damas)"}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
            <div className="space-y-1">
              <Label>Fase de grupos (minutos)</Label>
              <Input
                type="number"
                min="30"
                step="15"
                value={matchDuration}
                onChange={(e) => setMatchDuration(Number(e.target.value) || 90)}
                placeholder="60"
              />
            </div>
            <div className="space-y-1">
              <Label>Playoffs —todas las rondas— (minutos)</Label>
              <Input
                type="number"
                min="30"
                step="15"
                value={matchDurationQuarters}
                onChange={(e) => setMatchDurationQuarters(Number(e.target.value) || 90)}
                placeholder="60"
              />
              <p className="text-xs text-muted-foreground">
                Primera: grupos. Segunda: todos los partidos de playoffs (16avos, octavos, cuartos, etc.).
              </p>
            </div>
            <div className="space-y-1">
              <Label>Cuota de inscripción</Label>
              <Input
                type="number"
                min="0"
                step="1"
                value={registrationFee}
                onChange={(e) => setRegistrationFee(Math.max(0, Number(e.target.value) || 0))}
                placeholder="0"
              />
              <p className="text-xs text-muted-foreground">
                Monto en la moneda que uses (0 = sin cuota)
              </p>
            </div>
            {!isMinitorneoFormat(format) ? (
            <div className="flex items-center justify-between space-x-2 py-2">
              <div className="space-y-0.5">
                <Label htmlFor="edit-super-tiebreak">Super Tie-Break en 3er set</Label>
                <p className="text-xs text-muted-foreground">
                  Se aplicará a todos los matches excepto cuartos, semifinal y final
                </p>
              </div>
              <Switch
                id="edit-super-tiebreak"
                checked={hasSuperTiebreak}
                onCheckedChange={setHasSuperTiebreak}
              />
            </div>
            ) : null}
          </div>
          <DialogFooter>
            <Button
              onClick={handleUpdate}
              disabled={updating || !name.trim()}
            >
              {updating && (
                <Loader2Icon className="mr-2 h-4 w-4 animate-spin" />
              )}
              Guardar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={tournamentToCancel != null}
        onOpenChange={(open) => {
          if (!open && deletingId == null) setTournamentToCancel(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Confirmar cancelación</DialogTitle>
            <DialogDescription>
              El torneo {tournamentToCancel?.name} pasa a cancelado. Se conservan las inscripciones, los partidos y los resultados.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setTournamentToCancel(null)}
              disabled={deletingId != null}
            >
              Cancelar
            </Button>
            <Button
              variant="destructive"
              disabled={deletingId != null}
              onClick={() => {
                if (!tournamentToCancel) return;
                const target = tournamentToCancel;
                setDeletingId(target.id);
                void tournamentsService.cancel(target.id).then(() => {
                  setTournaments((current) =>
                    statusFilter === "all" || statusFilter === "cancelled"
                      ? current.map((item) => item.id === target.id ? { ...item, status: "cancelled" } : item)
                      : current.filter((item) => item.id !== target.id)
                  );
                  setTournamentToCancel(null);
                  toast.success("Torneo cancelado.");
                }).catch((error) => {
                  toast.error(error instanceof Error ? error.message : "No se pudo cancelar el torneo.");
                }).finally(() => setDeletingId(null));
              }}
            >
              {deletingId != null ? (
                <>
                  <Loader2Icon className="mr-2 h-4 w-4 animate-spin" />
                  Cancelando...
                </>
              ) : (
                "Confirmar"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}

type StatusFilterOption = "active" | "all" | TournamentStatus;

const ACTIVE_STATUSES: TournamentStatus[] = [
  "draft",
  "schedule_review",
  "in_progress",
  "playoffs_ready",
];

const statusFilterOptions: Array<{
  value: StatusFilterOption;
  label: string;
}> = [
  { value: "active", label: "Activos" },
  { value: "all", label: "Todos" },
  { value: "draft", label: "Inscripción" },
  { value: "schedule_review", label: "Revisión de horarios" },
  { value: "in_progress", label: "En progreso" },
  { value: "playoffs_ready", label: "Listo para playoffs" },
  { value: "finished", label: "Finalizado" },
  { value: "cancelled", label: "Cancelado" },
];

const getStatusesForFilter = (
  option: StatusFilterOption
): TournamentStatus[] | undefined => {
  if (option === "all") {
    return undefined;
  }
  if (option === "active") {
    return ACTIVE_STATUSES;
  }
  return [option];
};
