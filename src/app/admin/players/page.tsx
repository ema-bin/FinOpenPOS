"use client";

import React, { useState, useEffect, useCallback, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useDebounce } from "@/hooks/useDebounce";
import { usePermissions } from "@/components/permissions-provider";
import {
  Card,
  CardContent,
  CardHeader,
  CardFooter,
} from "@/components/ui/card";
import {
  Loader2Icon,
  PlusCircle,
  Trash2,
  SearchIcon,
  FilterIcon,
  FilePenIcon,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuCheckboxItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
} from "@/components/ui/dropdown-menu";
import type { PlayerDTO } from "@/models/dto/player";
import type { PlayerStatus } from "@/models/db/player";
import type { Category } from "@/models/db/category";
import { playersService } from "@/services/players.service";
import type { PlayersTableCategoryFilter } from "@/lib/player-category-filter";
import { PlayerDuplicateSuggestions } from "@/components/player-duplicate-suggestions";
import {
  PlayerAccountBadge,
  PlayerAccountsAdmin,
  PlayerLinkRequestsInbox,
  PlayerAccountAuditLog,
  usePlayerAccountOverview,
} from "@/components/player-accounts/PlayerAccountsAdmin";

type Player = PlayerDTO;

export default function PlayersPage() {
  const { can, loading: permsLoading } = usePermissions();
  const canManagePlayers = !permsLoading && can("players.manage");
  const [players, setPlayers] = useState<Player[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [showNewPlayerDialog, setShowNewPlayerDialog] = useState(false);
  const [newPlayerFirstName, setNewPlayerFirstName] = useState("");
  const [newPlayerLastName, setNewPlayerLastName] = useState("");
  const [newPlayerPhone, setNewPlayerPhone] = useState("");
  const [newPlayerCity, setNewPlayerCity] = useState("");
  const [newPlayerStatus, setNewPlayerStatus] =
    useState<PlayerStatus>("active");
  const [newPlayerCategoryId, setNewPlayerCategoryId] = useState<number | null>(null);
  const [newPlayerGender, setNewPlayerGender] = useState<string>("");
  const [newPlayerFemaleCategoryId, setNewPlayerFemaleCategoryId] = useState<number | null>(null);
  const [isEditPlayerDialogOpen, setIsEditPlayerDialogOpen] =
    useState(false);
  const [isDeleteConfirmationOpen, setIsDeleteConfirmationOpen] =
    useState(false);
  const [playerToDelete, setPlayerToDelete] = useState<Player | null>(
    null
  );
  const [searchTerm, setSearchTerm] = useState("");
  const [categoryFilter, setCategoryFilter] =
    useState<PlayersTableCategoryFilter>("all");
  const [filters, setFilters] = useState({
    status: "active" as "all" | PlayerStatus,
  });
  const [accountFilter, setAccountFilter] = useState("all");
  const [page, setPage] = useState(1);
  const pageSize = 25;
  const { overview, reload: reloadAccounts } = usePlayerAccountOverview();
  const [selectedPlayerId, setSelectedPlayerId] = useState<number | null>(
    null
  );

  const queryClient = useQueryClient();

  const { data: categoriesLibre = [] } = useQuery<Category[]>({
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

  const categoriesForListFilter = useMemo(
    () => [...categoriesLibre, ...categoriesDamas],
    [categoriesLibre, categoriesDamas]
  );

  // Debounce search term para evitar consultas en cada keystroke
  const debouncedSearchTerm = useDebounce(searchTerm, 300);

  // Volver a página 1 al cambiar cualquier filtro o búsqueda
  useEffect(() => {
    setPage(1);
  }, [filters.status, debouncedSearchTerm, categoryFilter, accountFilter]);

  const {
    data: playersPage,
    isLoading: loadingPlayers,
    isFetching: fetchingPlayers,
  } = useQuery({
    queryKey: [
      "players",
      "paginated",
      filters.status,
      debouncedSearchTerm,
      categoryFilter,
      accountFilter,
      page,
      pageSize,
    ],
    queryFn: () =>
      playersService.getPage({
        status: filters.status,
        q: debouncedSearchTerm,
        category: categoryFilter,
        account: accountFilter,
        page,
        limit: pageSize,
      }),
    placeholderData: (previousData) => previousData,
    staleTime: 1000 * 60 * 2,
  });

  useEffect(() => {
    setPlayers(playersPage?.players ?? []);
  }, [playersPage]);

  const loading = loadingPlayers && !playersPage;
  const filteredPlayers = players;
  const totalPlayers = playersPage?.total ?? 0;
  const totalPages = playersPage?.totalPages ?? 0;
  const rangeStart = totalPlayers === 0 ? 0 : (page - 1) * pageSize + 1;
  const rangeEnd = Math.min(page * pageSize, totalPlayers);

  const resetSelectedPlayer = () => {
    setSelectedPlayerId(null);
    setNewPlayerFirstName("");
    setNewPlayerLastName("");
    setNewPlayerPhone("");
    setNewPlayerCity("");
    setNewPlayerStatus("active");
    setNewPlayerCategoryId(null);
    setNewPlayerGender("");
    setNewPlayerFemaleCategoryId(null);
  };

  const handleUseExistingPlayer = useCallback(
    async (playerId: number) => {
      const existing =
        players.find((player) => player.id === playerId) ??
        (await playersService.getById(playerId).catch(() => null));
      if (!existing) return;
      setShowNewPlayerDialog(false);
      setSelectedPlayerId(existing.id);
      setNewPlayerFirstName(existing.first_name);
      setNewPlayerLastName(existing.last_name ?? "");
      setNewPlayerPhone(existing.phone ?? "");
      setNewPlayerCity(existing.city ?? "");
      setNewPlayerStatus(existing.status);
      setNewPlayerCategoryId(existing.category_id ?? null);
      setNewPlayerGender(existing.gender ?? "");
      setNewPlayerFemaleCategoryId(existing.female_category_id ?? null);
      setIsEditPlayerDialogOpen(true);
    },
    [players]
  );

  const handleAddPlayer = useCallback(async () => {
    try {
      await playersService.create({
        first_name: newPlayerFirstName,
        last_name: newPlayerLastName,
        phone: newPlayerPhone,
        status: newPlayerStatus,
        city: newPlayerCity.trim() || null,
        category_id: newPlayerCategoryId,
        female_category_id: newPlayerGender === "female" ? newPlayerFemaleCategoryId : null,
        gender: newPlayerGender || null,
      });
      queryClient.invalidateQueries({ queryKey: ["players"] });
      setShowNewPlayerDialog(false);
      resetSelectedPlayer();
    } catch (error) {
      console.error(error);
      // acá podrías setear un toast/error UI si querés
    }
  }, [newPlayerFirstName, newPlayerLastName, newPlayerPhone, newPlayerCity, newPlayerStatus, newPlayerCategoryId, newPlayerGender, newPlayerFemaleCategoryId, queryClient]);

  const handleEditPlayer = useCallback(async () => {
    if (!selectedPlayerId) return;
    try {
      await playersService.update(selectedPlayerId, {
        first_name: newPlayerFirstName,
        last_name: newPlayerLastName,
        phone: newPlayerPhone,
        status: newPlayerStatus,
        city: newPlayerCity.trim() || null,
        category_id: newPlayerCategoryId,
        female_category_id: newPlayerGender === "female" ? newPlayerFemaleCategoryId : null,
        gender: newPlayerGender || null,
      });
      // Invalidar cache para refrescar players
      queryClient.invalidateQueries({ queryKey: ["players"] });
      setIsEditPlayerDialogOpen(false);
      resetSelectedPlayer();
    } catch (error) {
      console.error(error);
    }
  }, [
    selectedPlayerId,
    newPlayerFirstName,
    newPlayerLastName,
    newPlayerPhone,
    newPlayerCity,
    newPlayerStatus,
    newPlayerCategoryId,
    newPlayerGender,
    newPlayerFemaleCategoryId,
    queryClient,
  ]);

  const handleDeletePlayer = useCallback(async () => {
    if (!playerToDelete) return;
    try {
      await playersService.delete(playerToDelete.id);
      queryClient.invalidateQueries({ queryKey: ["players"] });
      setIsDeleteConfirmationOpen(false);
      setPlayerToDelete(null);
    } catch (error) {
      console.error(error);
    }
  }, [playerToDelete, queryClient]);

  const handleSearch = (e: React.ChangeEvent<HTMLInputElement>) => {
    setSearchTerm(e.target.value);
  };

  const handleFilterChange = (value: "all" | PlayerStatus) => {
    setFilters((prevFilters) => ({
      ...prevFilters,
      status: value,
    }));
  };

  if (loading) {
    return (
      <div className="h-[80vh] flex items-center justify-center">
        <Loader2Icon className="mx-auto h-12 w-12 animate-spin" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="container mx-auto p-4">
        <h1 className="text-2xl font-bold mb-4">Players</h1>
        <Card>
          <CardContent>
            <p className="text-red-500">{error}</p>
          </CardContent>
        </Card>
      </div>
    );
  }

  function openPlayerFicha(player: Player) {
    setSelectedPlayerId(player.id);
    setNewPlayerFirstName(player.first_name);
    setNewPlayerLastName(player.last_name ?? "");
    setNewPlayerPhone(player.phone ?? "");
    setNewPlayerCity(player.city ?? "");
    setNewPlayerStatus(player.status);
    setNewPlayerCategoryId(player.category_id ?? null);
    setNewPlayerGender(player.gender ?? "");
    setNewPlayerFemaleCategoryId(player.female_category_id ?? null);
    setIsEditPlayerDialogOpen(true);
  }

  return (
    <Card className="flex flex-col gap-6 p-6 max-md:gap-4 max-md:p-3">
      <CardHeader className="p-0">
        <div className="flex items-center justify-between max-md:flex-col max-md:items-stretch max-md:gap-3">
          <div className="flex flex-wrap items-center gap-4 max-md:w-full max-md:flex-col max-md:items-stretch">
            <div className="relative max-md:w-full">
              <Input
                type="text"
                placeholder="Buscar Clientes..."
                value={searchTerm}
                onChange={handleSearch}
                className="pr-8 max-md:w-full"
              />
              <SearchIcon className="absolute right-2 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            </div>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="sm" className="gap-1">
                  <FilterIcon className="w-4 h-4" />
                  <span>Filtros</span>
                  {categoryFilter !== "all" && (
                    <span
                      className="ml-0.5 h-1.5 w-1.5 rounded-full bg-primary"
                      aria-hidden
                    />
                  )}
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align="end"
                className="w-56 max-h-[min(70vh,28rem)] overflow-y-auto"
              >
                <DropdownMenuLabel>Estado</DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuCheckboxItem
                  checked={filters.status === "all"}
                  onCheckedChange={() => handleFilterChange("all")}
                >
                  Todos
                </DropdownMenuCheckboxItem>
                <DropdownMenuCheckboxItem
                  checked={filters.status === "active"}
                  onCheckedChange={() => handleFilterChange("active")}
                >
                  Activos
                </DropdownMenuCheckboxItem>
                <DropdownMenuCheckboxItem
                  checked={filters.status === "inactive"}
                  onCheckedChange={() => handleFilterChange("inactive")}
                >
                  Inactivos
                </DropdownMenuCheckboxItem>
                <DropdownMenuSeparator />
                <DropdownMenuLabel>Categoría</DropdownMenuLabel>
                <DropdownMenuRadioGroup
                  value={
                    categoryFilter === "all"
                      ? "all"
                      : categoryFilter === "none"
                        ? "none"
                        : String(categoryFilter)
                  }
                  onValueChange={(v) => {
                    if (v === "all") setCategoryFilter("all");
                    else if (v === "none") setCategoryFilter("none");
                    else setCategoryFilter(Number(v));
                  }}
                >
                  <DropdownMenuRadioItem value="all">
                    Todas las categorías
                  </DropdownMenuRadioItem>
                  <DropdownMenuRadioItem value="none">
                    Sin categoría
                  </DropdownMenuRadioItem>
                  {categoriesForListFilter.map((c) => (
                    <DropdownMenuRadioItem
                      key={c.id}
                      value={String(c.id)}
                    >
                      {c.name}
                      {c.type === "libre" ? " (Libre)" : " (Damas)"}
                    </DropdownMenuRadioItem>
                  ))}
                </DropdownMenuRadioGroup>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
          {canManagePlayers && (
            <Button size="sm" className="max-md:w-full" onClick={() => setShowNewPlayerDialog(true)}>
              <PlusCircle className="w-4 h-4 mr-2" />
              Nuevo Cliente
            </Button>
          )}
        </div>
        {overview?.enabled ? (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Select value={accountFilter} onValueChange={setAccountFilter}>
              <SelectTrigger className="w-52">
                <SelectValue placeholder="Cuenta" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todas las cuentas</SelectItem>
                <SelectItem value="unlinked">Sin vincular</SelectItem>
                <SelectItem value="invited">Invitación generada</SelectItem>
                <SelectItem value="pending">Solicitud pendiente</SelectItem>
                <SelectItem value="linked">Vinculada</SelectItem>
                <SelectItem value="suspended">Suspendida</SelectItem>
              </SelectContent>
            </Select>
            <PlayerLinkRequestsInbox onChanged={reloadAccounts} />
          </div>
        ) : null}
      </CardHeader>

      <CardContent className="p-0">
        <div className="space-y-2 md:hidden">
          {filteredPlayers.map((player) => (
            <div key={player.id} className="rounded-lg border p-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  {canManagePlayers ? (
                    <button
                      type="button"
                      className="truncate text-left font-medium hover:underline"
                      onClick={() => openPlayerFicha(player)}
                    >
                      {player.first_name} {player.last_name}
                    </button>
                  ) : (
                    <div className="truncate font-medium">
                      {player.first_name} {player.last_name}
                    </div>
                  )}
                  <div className="text-sm">{player.phone}</div>
                  <div className="text-xs text-muted-foreground">
                    {player.city ?? "Sin ciudad"} · {[player.category, player.female_category].filter(Boolean).join(" · ") || "Sin categoría"}
                  </div>
                  <div className="text-xs capitalize text-muted-foreground">{player.status}</div>
                  {overview?.enabled ? (
                    <div className="mt-1">
                      <PlayerAccountBadge badge={overview.players?.[String(player.id)]?.badge} />
                    </div>
                  ) : null}
                </div>
                {canManagePlayers && (
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    <PlayerAccountsAdmin
                      playerId={player.id}
                      playerName={`${player.first_name} ${player.last_name ?? ""}`.trim()}
                      playerPhone={player.phone}
                      overview={overview}
                      onChanged={reloadAccounts}
                    />
                    <div className="flex">
                    <Button
                      size="icon"
                      variant="ghost"
                      onClick={() => {
                        setSelectedPlayerId(player.id);
                        setNewPlayerFirstName(player.first_name);
                        setNewPlayerLastName(player.last_name ?? "");
                        setNewPlayerPhone(player.phone ?? "");
                        setNewPlayerCity(player.city ?? "");
                        setNewPlayerStatus(player.status);
                        setNewPlayerCategoryId(player.category_id ?? null);
                        setNewPlayerGender(player.gender ?? "");
                        setNewPlayerFemaleCategoryId(player.female_category_id ?? null);
                        setIsEditPlayerDialogOpen(true);
                      }}
                    >
                      <FilePenIcon className="h-4 w-4" />
                      <span className="sr-only">Edit</span>
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      onClick={() => {
                        setPlayerToDelete(player);
                        setIsDeleteConfirmationOpen(true);
                      }}
                    >
                      <Trash2 className="h-4 w-4" />
                      <span className="sr-only">Delete</span>
                    </Button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          ))}
          {filteredPlayers.length === 0 && (
            <p className="py-6 text-center text-sm text-muted-foreground">
              No se encontraron clientes.
            </p>
          )}
        </div>
        <div className="hidden overflow-x-auto md:block">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Nombre</TableHead>
                <TableHead>Apellido</TableHead>
                <TableHead>Teléfono</TableHead>
                <TableHead>Ciudad</TableHead>
                <TableHead>Categoría</TableHead>
                <TableHead>Estado</TableHead>
                {overview?.enabled ? <TableHead>Cuenta</TableHead> : null}
                {canManagePlayers && <TableHead>Acciones</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredPlayers.map((player) => (
                <TableRow key={player.id}>
                  <TableCell>
                    {canManagePlayers ? (
                      <button
                        type="button"
                        className="text-left font-medium hover:underline"
                        onClick={() => openPlayerFicha(player)}
                      >
                        {player.first_name}
                      </button>
                    ) : (
                      player.first_name
                    )}
                  </TableCell>
                  <TableCell>
                    {canManagePlayers ? (
                      <button
                        type="button"
                        className="text-left hover:underline"
                        onClick={() => openPlayerFicha(player)}
                      >
                        {player.last_name}
                      </button>
                    ) : (
                      player.last_name
                    )}
                  </TableCell>
                  <TableCell>{player.phone}</TableCell>
                  <TableCell className="text-muted-foreground text-sm">{player.city ?? "—"}</TableCell>
                  <TableCell className="text-muted-foreground text-sm">
                    {[player.category, player.female_category].filter(Boolean).join(" · ") || "—"}
                  </TableCell>
                  <TableCell className="capitalize">
                    {player.status}
                  </TableCell>
                  {overview?.enabled ? (
                    <TableCell>
                      <PlayerAccountBadge badge={overview.players?.[String(player.id)]?.badge} />
                    </TableCell>
                  ) : null}
                  {canManagePlayers && (
                  <TableCell>
                    <div className="flex flex-col items-start gap-2">
                      <PlayerAccountsAdmin
                        playerId={player.id}
                        playerName={`${player.first_name} ${player.last_name ?? ""}`.trim()}
                        playerPhone={player.phone}
                        overview={overview}
                        onChanged={reloadAccounts}
                      />
                    <div className="flex items-center gap-2">
                      <Button
                        size="icon"
                        variant="ghost"
                        onClick={() => {
                          setSelectedPlayerId(player.id);
                          setNewPlayerFirstName(player.first_name);
                          setNewPlayerLastName(player.last_name ?? "");
                          setNewPlayerPhone(player.phone ?? "");
                          setNewPlayerCity(player.city ?? "");
                          setNewPlayerStatus(player.status);
                          setNewPlayerCategoryId(player.category_id ?? null);
                          setNewPlayerGender(player.gender ?? "");
                          setNewPlayerFemaleCategoryId(player.female_category_id ?? null);
                          setIsEditPlayerDialogOpen(true);
                        }}
                      >
                        <FilePenIcon className="w-4 h-4" />
                        <span className="sr-only">Edit</span>
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        onClick={() => {
                          setPlayerToDelete(player);
                          setIsDeleteConfirmationOpen(true);
                        }}
                      >
                        <Trash2 className="w-4 h-4" />
                        <span className="sr-only">Delete</span>
                      </Button>
                    </div>
                    </div>
                  </TableCell>
                  )}
                </TableRow>
              ))}
              {filteredPlayers.length === 0 && (
                <TableRow>
                  <TableCell colSpan={(canManagePlayers ? 7 : 6) + (overview?.enabled ? 1 : 0)} className="text-center py-6">
                    No se encontraron clientes.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      </CardContent>

      <CardFooter className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-muted-foreground">
          {totalPlayers === 0
            ? "0 clientes"
            : `Mostrando ${rangeStart}–${rangeEnd} de ${totalPlayers} clientes`}
          {fetchingPlayers ? " · Actualizando…" : ""}
        </p>
        {totalPages > 1 ? (
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={page <= 1 || fetchingPlayers}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              <ChevronLeft className="h-4 w-4 mr-1" />
              Anterior
            </Button>
            <span className="text-sm text-muted-foreground px-2">
              Página {page} de {totalPages}
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={page >= totalPages || fetchingPlayers}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              Siguiente
              <ChevronRight className="h-4 w-4 ml-1" />
            </Button>
          </div>
        ) : null}
      </CardFooter>

      {/* Create / Edit dialog */}
      <Dialog
        open={showNewPlayerDialog || isEditPlayerDialogOpen}
        onOpenChange={(open) => {
          if (!open) {
            setShowNewPlayerDialog(false);
            setIsEditPlayerDialogOpen(false);
            resetSelectedPlayer();
          }
        }}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {showNewPlayerDialog ? "Crear Nuevo Cliente" : "Ficha del Cliente"}
            </DialogTitle>
          </DialogHeader>
          <div className="flex flex-col gap-4 py-4">
            <div className="grid grid-cols-4 items-center gap-4 max-md:grid-cols-1 max-md:items-stretch max-md:gap-2">
              <Label htmlFor="name">Nombre</Label>
              <Input
                id="firstName"
                value={newPlayerFirstName}
                onChange={(e) => setNewPlayerFirstName(e.target.value)}
                className="col-span-3 max-md:col-span-1"
              />
            </div>
            <div className="grid grid-cols-4 items-center gap-4 max-md:grid-cols-1 max-md:items-stretch max-md:gap-2">
              <Label htmlFor="lastName">Apellido</Label>
              <Input
                id="lastName"
                value={newPlayerLastName}
                onChange={(e) => setNewPlayerLastName(e.target.value)}
                className="col-span-3 max-md:col-span-1"
              />
            </div>
            <div className="grid grid-cols-4 items-center gap-4 max-md:grid-cols-1 max-md:items-stretch max-md:gap-2">
              <Label htmlFor="phone">Teléfono</Label>
              <Input
                id="phone"
                value={newPlayerPhone}
                onChange={(e) => setNewPlayerPhone(e.target.value)}
                className="col-span-3 max-md:col-span-1"
              />
            </div>
            {showNewPlayerDialog ? (
              <PlayerDuplicateSuggestions
                firstName={newPlayerFirstName}
                lastName={newPlayerLastName}
                phone={newPlayerPhone}
                onSelectExisting={handleUseExistingPlayer}
                className="w-full"
              />
            ) : null}
            <div className="grid grid-cols-4 items-center gap-4 max-md:grid-cols-1 max-md:items-stretch max-md:gap-2">
              <Label htmlFor="city">Ciudad</Label>
              <Input
                id="city"
                value={newPlayerCity}
                onChange={(e) => setNewPlayerCity(e.target.value)}
                placeholder="Opcional"
                className="col-span-3 max-md:col-span-1"
              />
            </div>
            <div className="grid grid-cols-4 items-center gap-4 max-md:grid-cols-1 max-md:items-stretch max-md:gap-2">
              <Label>Categoría (libre)</Label>
              <Select value={newPlayerCategoryId != null ? String(newPlayerCategoryId) : "_"} onValueChange={(v) => setNewPlayerCategoryId(v === "_" ? null : Number(v))}>
                <SelectTrigger className="col-span-3 max-md:col-span-1">
                  <SelectValue placeholder="Sin categoría" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="_">Sin categoría</SelectItem>
                  {categoriesLibre.map((c) => (
                    <SelectItem key={c.id} value={String(c.id)}>{c.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-4 items-center gap-4 max-md:grid-cols-1 max-md:items-stretch max-md:gap-2">
              <Label>Género</Label>
              <Select value={newPlayerGender || "_"} onValueChange={(v) => { setNewPlayerGender(v === "_" ? "" : v); if (v !== "female") setNewPlayerFemaleCategoryId(null); }}>
                <SelectTrigger className="col-span-3 max-md:col-span-1">
                  <SelectValue placeholder="No especificado" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="_">No especificado</SelectItem>
                  <SelectItem value="male">Masculino</SelectItem>
                  <SelectItem value="female">Femenino (damas)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {newPlayerGender === "female" && (
              <div className="grid grid-cols-4 items-center gap-4 max-md:grid-cols-1 max-md:items-stretch max-md:gap-2">
                <Label>Categoría damas</Label>
                <Select value={newPlayerFemaleCategoryId != null ? String(newPlayerFemaleCategoryId) : "_"} onValueChange={(v) => setNewPlayerFemaleCategoryId(v === "_" ? null : Number(v))}>
                  <SelectTrigger className="col-span-3 max-md:col-span-1">
                    <SelectValue placeholder="Sin categoría damas" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="_">Sin categoría damas</SelectItem>
                    {categoriesDamas.map((c) => (
                      <SelectItem key={c.id} value={String(c.id)}>{c.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
            <div className="grid grid-cols-4 items-center gap-4 max-md:grid-cols-1 max-md:items-stretch max-md:gap-2">
              <Label htmlFor="status">Estado</Label>
              <Select
                value={newPlayerStatus}
                onValueChange={(value: PlayerStatus) =>
                  setNewPlayerStatus(value)
                }
              >
                <SelectTrigger id="status" className="col-span-3 max-md:col-span-1">
                  <SelectValue placeholder="Select status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="active">Activo</SelectItem>
                  <SelectItem value="inactive">Inactivo</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          {isEditPlayerDialogOpen && selectedPlayerId != null && overview?.enabled ? (
            <PlayerAccountAuditLog playerId={selectedPlayerId} />
          ) : null}
          <DialogFooter>
            <Button
              variant="secondary"
              onClick={() => {
                setShowNewPlayerDialog(false);
                setIsEditPlayerDialogOpen(false);
                resetSelectedPlayer();
              }}
            >
              Cancel
            </Button>
            <Button
              onClick={
                showNewPlayerDialog ? handleAddPlayer : handleEditPlayer
              }
            >
              {showNewPlayerDialog ? "Crear Cliente" : "Editar Cliente"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete dialog */}
      <Dialog
        open={isDeleteConfirmationOpen}
        onOpenChange={setIsDeleteConfirmationOpen}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Confirm Deletion</DialogTitle>
          </DialogHeader>
          <p>
            Are you sure you want to delete this player? This will mark them
            as inactive.
          </p>
          <DialogFooter>
            <Button
              variant="secondary"
              onClick={() => setIsDeleteConfirmationOpen(false)}
            >
              Cancel
            </Button>
            <Button variant="destructive" onClick={handleDeletePlayer}>
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
