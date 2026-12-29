"use client";

import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { ExpenseCategory } from "@/lib/finance/settlement-match";

export type PaymentMethodOption = { id: number; name: string };

export type MpExpenseRow = {
  id: number;
  sourceId: string | null;
  at: string | null;
  amountCents: number;
  paymentMethodName: string;
  description?: string | null;
  expenseCategory?: ExpenseCategory;
  linkedPaymentMethodId?: number | null;
};

export type ManualExpenseRow = {
  id: number;
  expenseDate: string;
  paymentMethodId: number;
  paymentMethodName: string;
  category: ExpenseCategory;
  amountCents: number;
  description: string | null;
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

function formatDate(ymd: string) {
  const [y, m, d] = ymd.split("-");
  return y && m && d ? `${d}/${m}/${y}` : ymd;
}

const SELECT_CLASS = "h-8 rounded-md border border-input bg-transparent px-2 text-xs";

function MpExpenseControls({
  row,
  paymentMethods,
  canWrite,
  invalidateKey,
}: {
  row: MpExpenseRow;
  paymentMethods: PaymentMethodOption[];
  canWrite: boolean;
  invalidateKey: unknown[];
}) {
  const queryClient = useQueryClient();
  const savedDesc = row.description ?? "";
  const savedCat: ExpenseCategory = row.expenseCategory === "withdrawal" ? "withdrawal" : "expense";
  const savedPm = row.linkedPaymentMethodId == null ? "" : String(row.linkedPaymentMethodId);

  const [description, setDescription] = useState(savedDesc);
  const [category, setCategory] = useState<ExpenseCategory>(savedCat);
  const [linkedPm, setLinkedPm] = useState(savedPm);

  useEffect(() => {
    setDescription(savedDesc);
    setCategory(savedCat);
    setLinkedPm(savedPm);
  }, [savedDesc, savedCat, savedPm]);

  const mutation = useMutation({
    mutationFn: async () => {
      const response = await fetch("/api/court-balance/expense-note", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          rowId: row.id,
          description: description.trim(),
          expenseCategory: category,
          linkedPaymentMethodId: linkedPm ? Number(linkedPm) : null,
        }),
      });
      const body = await response.json().catch(() => null);
      if (!response.ok) throw new Error(body?.error ?? "No se pudo guardar.");
      return body;
    },
    onSuccess: async () => {
      toast.success("Guardado");
      await queryClient.invalidateQueries({ queryKey: invalidateKey });
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "No se pudo guardar."),
  });

  const pmName = paymentMethods.find((m) => String(m.id) === savedPm)?.name ?? "—";

  if (!canWrite) {
    return (
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        <span>{savedCat === "withdrawal" ? "Retiro" : "Gasto"}</span>
        {savedPm ? <span>· {pmName}</span> : null}
        {savedDesc ? <span>· {savedDesc}</span> : null}
      </div>
    );
  }

  const dirty = description.trim() !== savedDesc.trim() || category !== savedCat || linkedPm !== savedPm;

  return (
    <form
      className="flex flex-wrap items-center gap-1.5"
      onSubmit={(event) => {
        event.preventDefault();
        if (dirty) mutation.mutate();
      }}
    >
      <select
        aria-label="Tipo"
        className={SELECT_CLASS}
        value={category}
        disabled={mutation.isPending}
        onChange={(event) => setCategory(event.target.value === "withdrawal" ? "withdrawal" : "expense")}
      >
        <option value="expense">Gasto</option>
        <option value="withdrawal">Retiro</option>
      </select>
      <select
        aria-label="Medio de pago vinculado"
        className={SELECT_CLASS}
        value={linkedPm}
        disabled={mutation.isPending}
        onChange={(event) => setLinkedPm(event.target.value)}
      >
        <option value="">Sin vincular</option>
        {paymentMethods.map((pm) => (
          <option key={pm.id} value={String(pm.id)}>{pm.name}</option>
        ))}
      </select>
      <Input
        value={description}
        onChange={(event) => setDescription(event.target.value)}
        placeholder="Descripción…"
        maxLength={300}
        className="h-8 min-w-36 flex-1 text-xs"
        disabled={mutation.isPending}
      />
      <Button type="submit" size="sm" variant="outline" className="h-8 px-2.5 text-xs" disabled={!dirty || mutation.isPending}>
        Guardar
      </Button>
    </form>
  );
}

function ManualExpenseRowEditor({
  row,
  paymentMethods,
  canWrite,
  invalidateKey,
  mobile = false,
}: {
  row: ManualExpenseRow;
  paymentMethods: PaymentMethodOption[];
  canWrite: boolean;
  invalidateKey: unknown[];
  mobile?: boolean;
}) {
  const queryClient = useQueryClient();
  const savedDate = row.expenseDate;
  const savedPm = String(row.paymentMethodId);
  const savedCat: ExpenseCategory = row.category === "withdrawal" ? "withdrawal" : "expense";
  const savedDesc = row.description ?? "";

  const [expenseDate, setExpenseDate] = useState(savedDate);
  const [paymentMethodId, setPaymentMethodId] = useState(savedPm);
  const [category, setCategory] = useState<ExpenseCategory>(savedCat);
  const [description, setDescription] = useState(savedDesc);

  useEffect(() => {
    setExpenseDate(savedDate);
    setPaymentMethodId(savedPm);
    setCategory(savedCat);
    setDescription(savedDesc);
  }, [savedDate, savedPm, savedCat, savedDesc]);

  const update = useMutation({
    mutationFn: async () => {
      const response = await fetch("/api/court-balance/manual-expenses", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: row.id,
          expenseDate,
          paymentMethodId: Number(paymentMethodId),
          category,
          description: description.trim(),
        }),
      });
      const body = await response.json().catch(() => null);
      if (!response.ok) throw new Error(body?.error ?? "No se pudo guardar el gasto.");
      return body;
    },
    onSuccess: async () => {
      toast.success("Gasto actualizado");
      await queryClient.invalidateQueries({ queryKey: invalidateKey });
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "No se pudo guardar el gasto."),
  });

  const remove = useMutation({
    mutationFn: async () => {
      const response = await fetch(`/api/court-balance/manual-expenses?id=${row.id}`, { method: "DELETE" });
      const body = await response.json().catch(() => null);
      if (!response.ok) throw new Error(body?.error ?? "No se pudo eliminar el gasto.");
      return body;
    },
    onSuccess: async () => {
      toast.success("Gasto eliminado");
      await queryClient.invalidateQueries({ queryKey: invalidateKey });
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "No se pudo eliminar el gasto."),
  });

  const dirty =
    expenseDate !== savedDate ||
    paymentMethodId !== savedPm ||
    category !== savedCat ||
    description.trim() !== savedDesc.trim();
  const busy = update.isPending || remove.isPending;

  if (mobile) {
    return (
      <div className="space-y-1.5 rounded-lg border p-3">
        <div className="flex items-start justify-between gap-2">
          {canWrite ? (
            <Input
              type="date"
              value={expenseDate}
              onChange={(event) => setExpenseDate(event.target.value)}
              className="h-8 w-36 text-xs"
              disabled={busy}
            />
          ) : (
            <p className="text-sm">{formatDate(row.expenseDate)}</p>
          )}
          <p className="text-sm font-semibold">{pesos(row.amountCents)}</p>
        </div>
        <p className="text-xs text-muted-foreground">Manual</p>
        {canWrite ? (
          <form
            className="flex flex-wrap items-center gap-1.5"
            onSubmit={(event) => {
              event.preventDefault();
              if (dirty) update.mutate();
            }}
          >
            <select
              aria-label="Tipo"
              className={SELECT_CLASS}
              value={category}
              disabled={busy}
              onChange={(event) => setCategory(event.target.value === "withdrawal" ? "withdrawal" : "expense")}
            >
              <option value="expense">Gasto</option>
              <option value="withdrawal">Retiro</option>
            </select>
            <select
              aria-label="Medio de pago"
              className={SELECT_CLASS}
              value={paymentMethodId}
              disabled={busy}
              onChange={(event) => setPaymentMethodId(event.target.value)}
            >
              {paymentMethods.map((pm) => (
                <option key={pm.id} value={String(pm.id)}>{pm.name}</option>
              ))}
            </select>
            <Input
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="Descripción…"
              maxLength={300}
              className="h-8 min-w-36 flex-1 text-xs"
              disabled={busy}
            />
            <Button type="submit" size="sm" variant="outline" className="h-8 px-2.5 text-xs" disabled={!dirty || busy}>
              Guardar
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="h-8 px-2 text-xs text-destructive"
              disabled={busy}
              onClick={() => remove.mutate()}
            >
              Borrar
            </Button>
          </form>
        ) : (
          <p className="text-xs text-muted-foreground">
            {savedCat === "withdrawal" ? "Retiro" : "Gasto"} · {row.paymentMethodName}{savedDesc ? ` · ${savedDesc}` : ""}
          </p>
        )}
      </div>
    );
  }

  return (
    <TableRow>
      <TableCell className="whitespace-nowrap">
        {canWrite ? (
          <Input
            type="date"
            value={expenseDate}
            onChange={(event) => setExpenseDate(event.target.value)}
            className="h-8 w-36 text-xs"
            disabled={busy}
          />
        ) : (
          formatDate(row.expenseDate)
        )}
      </TableCell>
      <TableCell className="text-xs text-muted-foreground">Manual</TableCell>
      <TableCell>
        {canWrite ? (
          <select
            aria-label="Medio de pago"
            className={SELECT_CLASS}
            value={paymentMethodId}
            disabled={busy}
            onChange={(event) => setPaymentMethodId(event.target.value)}
          >
            {paymentMethods.map((pm) => (
              <option key={pm.id} value={String(pm.id)}>{pm.name}</option>
            ))}
          </select>
        ) : (
          row.paymentMethodName
        )}
      </TableCell>
      <TableCell>
        {canWrite ? (
          <form
            className="flex flex-wrap items-center gap-1.5"
            onSubmit={(event) => {
              event.preventDefault();
              if (dirty) update.mutate();
            }}
          >
            <select
              aria-label="Tipo"
              className={SELECT_CLASS}
              value={category}
              disabled={busy}
              onChange={(event) => setCategory(event.target.value === "withdrawal" ? "withdrawal" : "expense")}
            >
              <option value="expense">Gasto</option>
              <option value="withdrawal">Retiro</option>
            </select>
            <Input
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="Descripción…"
              maxLength={300}
              className="h-8 min-w-36 flex-1 text-xs"
              disabled={busy}
            />
            <Button type="submit" size="sm" variant="outline" className="h-8 px-2.5 text-xs" disabled={!dirty || busy}>
              Guardar
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="h-8 px-2 text-xs text-destructive"
              disabled={busy}
              onClick={() => remove.mutate()}
            >
              Borrar
            </Button>
          </form>
        ) : (
          <span className="text-xs text-muted-foreground">
            {savedCat === "withdrawal" ? "Retiro" : "Gasto"}{savedDesc ? ` · ${savedDesc}` : ""}
          </span>
        )}
      </TableCell>
      <TableCell className="text-right whitespace-nowrap">{pesos(row.amountCents)}</TableCell>
    </TableRow>
  );
}

function AddManualExpenseForm({
  defaultDate,
  paymentMethods,
  invalidateKey,
}: {
  defaultDate: string;
  paymentMethods: PaymentMethodOption[];
  invalidateKey: unknown[];
}) {
  const queryClient = useQueryClient();
  const [expenseDate, setExpenseDate] = useState(defaultDate);
  const [category, setCategory] = useState<ExpenseCategory>("expense");
  const [paymentMethodId, setPaymentMethodId] = useState(paymentMethods[0] ? String(paymentMethods[0].id) : "");
  const [amountPesos, setAmountPesos] = useState("");
  const [description, setDescription] = useState("");

  useEffect(() => {
    setExpenseDate(defaultDate);
  }, [defaultDate]);

  useEffect(() => {
    if (!paymentMethodId && paymentMethods[0]) {
      setPaymentMethodId(String(paymentMethods[0].id));
    }
  }, [paymentMethodId, paymentMethods]);

  const create = useMutation({
    mutationFn: async () => {
      const response = await fetch("/api/court-balance/manual-expenses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          expenseDate,
          paymentMethodId: Number(paymentMethodId),
          category,
          amountPesos,
          description: description.trim(),
        }),
      });
      const body = await response.json().catch(() => null);
      if (!response.ok) throw new Error(body?.error ?? "No se pudo agregar el gasto.");
      return body;
    },
    onSuccess: async () => {
      toast.success(category === "withdrawal" ? "Retiro agregado" : "Gasto agregado");
      setAmountPesos("");
      setDescription("");
      await queryClient.invalidateQueries({ queryKey: invalidateKey });
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "No se pudo agregar el gasto."),
  });

  if (paymentMethods.length === 0) return null;

  return (
    <form
      className="flex flex-wrap items-end gap-2 rounded-lg border p-3"
      onSubmit={(event) => {
        event.preventDefault();
        create.mutate();
      }}
    >
      <div className="space-y-1">
        <label className="block text-xs text-muted-foreground">Fecha</label>
        <Input
          type="date"
          value={expenseDate}
          onChange={(event) => setExpenseDate(event.target.value)}
          className="h-8 w-36 text-xs"
          disabled={create.isPending}
          required
        />
      </div>
      <div className="space-y-1">
        <label className="block text-xs text-muted-foreground">Tipo</label>
        <select
          className={SELECT_CLASS}
          value={category}
          disabled={create.isPending}
          onChange={(event) => setCategory(event.target.value === "withdrawal" ? "withdrawal" : "expense")}
        >
          <option value="expense">Gasto</option>
          <option value="withdrawal">Retiro</option>
        </select>
      </div>
      <div className="space-y-1">
        <label className="block text-xs text-muted-foreground">Medio de pago</label>
        <select
          className={SELECT_CLASS}
          value={paymentMethodId}
          disabled={create.isPending}
          onChange={(event) => setPaymentMethodId(event.target.value)}
          required
        >
          {paymentMethods.map((pm) => (
            <option key={pm.id} value={String(pm.id)}>{pm.name}</option>
          ))}
        </select>
      </div>
      <div className="space-y-1">
        <label className="block text-xs text-muted-foreground">Monto ($)</label>
        <Input
          type="number"
          step="0.01"
          min="0.01"
          value={amountPesos}
          onChange={(event) => setAmountPesos(event.target.value)}
          placeholder="0"
          className="h-8 w-28 text-xs"
          disabled={create.isPending}
          required
        />
      </div>
      <div className="min-w-44 flex-1 space-y-1">
        <label className="block text-xs text-muted-foreground">Descripción</label>
        <Input
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          placeholder="Ej: Luz, pelotas, limpieza…"
          maxLength={300}
          className="h-8 text-xs"
          disabled={create.isPending}
        />
      </div>
      <Button type="submit" size="sm" className="h-8 px-3 text-xs" disabled={create.isPending || !amountPesos}>
        Agregar
      </Button>
    </form>
  );
}

export function ExpensesSection({
  mpExpenses,
  manualExpenses = [],
  paymentMethods = [],
  timeZone,
  canWrite,
  invalidateKey,
  note,
  emptyText,
  allowManualExpenses = false,
  defaultDate = "",
}: {
  mpExpenses: MpExpenseRow[];
  manualExpenses?: ManualExpenseRow[];
  paymentMethods?: PaymentMethodOption[];
  timeZone: string;
  canWrite: boolean;
  invalidateKey: unknown[];
  note: string;
  emptyText: string;
  allowManualExpenses?: boolean;
  defaultDate?: string;
}) {
  const expenseTotalCents =
    mpExpenses
      .filter((row) => (row.expenseCategory ?? "expense") === "expense")
      .reduce((total, row) => total + row.amountCents, 0) +
    manualExpenses
      .filter((row) => row.category === "expense")
      .reduce((total, row) => total + row.amountCents, 0);

  const withdrawalTotalCents =
    mpExpenses
      .filter((row) => row.expenseCategory === "withdrawal")
      .reduce((total, row) => total + row.amountCents, 0) +
    manualExpenses
      .filter((row) => row.category === "withdrawal")
      .reduce((total, row) => total + row.amountCents, 0);

  const totalRows = mpExpenses.length + manualExpenses.length;

  return (
    <section className="space-y-2">
      <h2 className="text-sm font-semibold">Gastos y retiros</h2>
      <p className="text-xs text-muted-foreground">{note}</p>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-lg border p-3">
          <p className="text-xs text-muted-foreground">Total gastos</p>
          <p className="text-lg font-semibold">{pesos(expenseTotalCents)}</p>
        </div>
        <div className="rounded-lg border p-3">
          <p className="text-xs text-muted-foreground">Total retiros</p>
          <p className="text-lg font-semibold">{pesos(withdrawalTotalCents)}</p>
        </div>
      </div>

      {canWrite && allowManualExpenses && defaultDate ? (
        <AddManualExpenseForm
          defaultDate={defaultDate}
          paymentMethods={paymentMethods}
          invalidateKey={invalidateKey}
        />
      ) : null}

      {totalRows === 0 ? (
        <p className="text-sm text-muted-foreground">{emptyText}</p>
      ) : (
        <>
          <div className="space-y-2 md:hidden">
            {mpExpenses.map((expense) => (
              <div key={`mp-${expense.id}`} className="space-y-1.5 rounded-lg border p-3">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm whitespace-nowrap">{whenOf(expense.at, timeZone)}</p>
                  <p className="text-sm font-semibold">{pesos(expense.amountCents)}</p>
                </div>
                <p className="text-sm">{expense.paymentMethodName}</p>
                <p className="text-xs text-muted-foreground">{expense.sourceId ?? "Sin operación"}</p>
                <MpExpenseControls
                  row={expense}
                  paymentMethods={paymentMethods}
                  canWrite={canWrite}
                  invalidateKey={invalidateKey}
                />
              </div>
            ))}
            {manualExpenses.map((expense) => (
              <ManualExpenseRowEditor
                key={`manual-${expense.id}`}
                row={expense}
                paymentMethods={paymentMethods}
                canWrite={canWrite}
                invalidateKey={invalidateKey}
                mobile
              />
            ))}
          </div>

          <div className="hidden rounded-lg border md:block">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Fecha</TableHead>
                  <TableHead>Operación</TableHead>
                  <TableHead>Medio</TableHead>
                  <TableHead>Tipo, medio vinculado y descripción</TableHead>
                  <TableHead className="text-right">Monto</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {mpExpenses.map((expense) => (
                  <TableRow key={`mp-${expense.id}`}>
                    <TableCell className="whitespace-nowrap">{whenOf(expense.at, timeZone)}</TableCell>
                    <TableCell>{expense.sourceId ?? "Sin operación"}</TableCell>
                    <TableCell>{expense.paymentMethodName}</TableCell>
                    <TableCell>
                      <MpExpenseControls
                        row={expense}
                        paymentMethods={paymentMethods}
                        canWrite={canWrite}
                        invalidateKey={invalidateKey}
                      />
                    </TableCell>
                    <TableCell className="text-right whitespace-nowrap">{pesos(expense.amountCents)}</TableCell>
                  </TableRow>
                ))}
                {manualExpenses.map((expense) => (
                  <ManualExpenseRowEditor
                    key={`manual-${expense.id}`}
                    row={expense}
                    paymentMethods={paymentMethods}
                    canWrite={canWrite}
                    invalidateKey={invalidateKey}
                  />
                ))}
              </TableBody>
            </Table>
          </div>
        </>
      )}
    </section>
  );
}
