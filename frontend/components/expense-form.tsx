"use client";

import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ApiError, type Expense, api, errorMessage } from "@/lib/api";

const EMPTY = { date: "", vendor: "", amount: "", note: "" };

type Props = {
  accountId: number;
  expense?: Expense; // edit mode when set; the parent remounts the form (key) to switch modes
  onSaved: () => void;
  onCancel?: () => void;
};

export function ExpenseForm({ accountId, expense, onSaved, onCancel }: Props) {
  const [values, setValues] = useState(
    expense
      ? { date: expense.date, vendor: expense.vendor, amount: expense.amount, note: expense.note ?? "" }
      : EMPTY,
  );
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  const field = (name: keyof typeof EMPTY) => ({
    id: name,
    name,
    value: values[name],
    "aria-invalid": Boolean(fieldErrors[name]) || undefined,
    "aria-describedby": fieldErrors[name] ? `${name}-error` : undefined,
    onChange: (e: React.ChangeEvent<HTMLInputElement>) =>
      setValues((v) => ({ ...v, [name]: e.target.value })),
  });

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setFieldErrors({});
    try {
      const input = {
        date: values.date,
        vendor: values.vendor,
        amount: values.amount,
        note: values.note.trim() || null,
      };
      if (expense) {
        await api.updateExpense(accountId, expense.id, input);
        toast.success("Expense updated");
      } else {
        await api.createExpense(accountId, input);
        setValues(EMPTY);
        toast.success("Expense added");
      }
      onSaved();
    } catch (error) {
      if (error instanceof ApiError) setFieldErrors(error.fieldErrors);
      toast.error(errorMessage(error));
      // Deleted meanwhile (e.g. in another tab): leave edit mode and refresh the list.
      if (expense && error instanceof ApiError && error.status === 404) onSaved();
    } finally {
      setSubmitting(false);
    }
  }

  const errorFor = (name: keyof typeof EMPTY) =>
    fieldErrors[name] && (
      <p id={`${name}-error`} className="text-sm text-destructive">
        {fieldErrors[name]}
      </p>
    );

  return (
    <form onSubmit={handleSubmit} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-[10rem_1fr_9rem_1fr_auto] lg:items-start">
      <div className="grid gap-1.5">
        <Label htmlFor="date">Date</Label>
        <Input type="date" required {...field("date")} />
        {errorFor("date")}
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="vendor">Vendor</Label>
        <Input required maxLength={255} placeholder="Acme Plumbing" {...field("vendor")} />
        {errorFor("vendor")}
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="amount">Amount (USD)</Label>
        <Input type="number" inputMode="decimal" required min="0.01" step="0.01" placeholder="0.00" {...field("amount")} />
        {errorFor("amount")}
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="note">Note (optional)</Label>
        <Input maxLength={500} {...field("note")} />
        {errorFor("note")}
      </div>
      <div className="flex gap-2 lg:mt-6">
        <Button type="submit" disabled={submitting}>
          {expense ? (submitting ? "Saving…" : "Save changes") : submitting ? "Adding…" : "Add expense"}
        </Button>
        {onCancel && (
          <Button type="button" variant="outline" disabled={submitting} onClick={onCancel}>
            Cancel
          </Button>
        )}
      </div>
    </form>
  );
}
