"use client";

import { useState } from "react";
import { toast } from "sonner";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { formatUsd } from "@/lib/utils";
import { ApiError, type Expense, api, errorMessage } from "@/lib/api";

type Props = {
  accountId: number;
  expense: Expense | null; // kept while closing so the text doesn't blank during the exit animation
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDeleted: () => void;
};

export function DeleteExpenseDialog({ accountId, expense, open, onOpenChange, onDeleted }: Props) {
  const [deleting, setDeleting] = useState(false);

  async function handleConfirm() {
    if (!expense) return;
    setDeleting(true);
    try {
      await api.deleteExpense(accountId, expense.id);
      toast.success("Expense deleted");
      onDeleted();
    } catch (error) {
      toast.error(errorMessage(error));
      // Already gone (e.g. deleted in another tab): refresh so the stale row disappears.
      if (error instanceof ApiError && error.status === 404) onDeleted();
    } finally {
      setDeleting(false);
      onOpenChange(false);
    }
  }

  return (
    // Ignore close requests (Esc, Cancel) while the request is in flight.
    <AlertDialog open={open} onOpenChange={(next) => deleting || onOpenChange(next)}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete this expense?</AlertDialogTitle>
          <AlertDialogDescription>
            {expense &&
              `${expense.vendor}, ${formatUsd(expense.amount)} on ${expense.date}. This cannot be undone.`}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
          <AlertDialogAction variant="destructive" disabled={deleting} onClick={handleConfirm}>
            {deleting ? "Deleting…" : "Delete"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
