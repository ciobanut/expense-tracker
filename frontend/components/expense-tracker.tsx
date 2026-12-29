"use client";

import { useEffect, useRef, useState } from "react";
import { PencilIcon, Trash2Icon } from "lucide-react";
import { DeleteExpenseDialog } from "@/components/delete-expense-dialog";
import { ExpenseForm } from "@/components/expense-form";
import { Alert, AlertAction, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatUsd } from "@/lib/utils";
import { type Account, type Expense, api, errorMessage } from "@/lib/api";

type ExpensesResult = { accountId: number; version: number; data?: Expense[]; error?: string };

export function ExpenseTracker() {
  const [accountsResult, setAccountsResult] = useState<{ data?: Account[]; error?: string }>({});
  const [accountsAttempt, setAccountsAttempt] = useState(0);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  // Bumped after every add/delete to re-fetch the list.
  const [version, setVersion] = useState(0);
  const [expensesResult, setExpensesResult] = useState<ExpensesResult | null>(null);
  const [toDelete, setToDelete] = useState<Expense | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [editing, setEditing] = useState<Expense | null>(null);
  const formCardRef = useRef<HTMLDivElement>(null);

  const accounts = accountsResult.data;
  const accountId = selectedId ?? accounts?.[0]?.id ?? null;

  useEffect(() => {
    const controller = new AbortController();
    api
      .listAccounts(controller.signal)
      .then((data) => setAccountsResult({ data }))
      .catch((error) => {
        if (!controller.signal.aborted) setAccountsResult({ error: errorMessage(error) });
      });
    return () => controller.abort();
  }, [accountsAttempt]);

  useEffect(() => {
    if (accountId === null) return;
    // Aborting on cleanup drops stale responses when the user switches accounts quickly.
    const controller = new AbortController();
    api
      .listExpenses(accountId, controller.signal)
      .then((data) => setExpensesResult({ accountId, version, data }))
      .catch((error) => {
        if (!controller.signal.aborted)
          setExpensesResult({ accountId, version, error: errorMessage(error) });
      });
    return () => controller.abort();
  }, [accountId, version]);

  // Results for another account are never shown: switching accounts shows the skeleton.
  const current = expensesResult?.accountId === accountId ? expensesResult : null;
  const refreshing = current !== null && current.version !== version;

  function retryExpenses() {
    setExpensesResult(null);
    setVersion((v) => v + 1);
  }

  function retryAccounts() {
    setAccountsResult({});
    setAccountsAttempt((n) => n + 1);
  }

  if (accountsResult.error) {
    return (
      <ErrorAlert title="Could not load accounts" message={accountsResult.error} onRetry={retryAccounts} />
    );
  }

  return (
    <div className="grid gap-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold tracking-tight">Expenses</h1>
        {accounts ? (
          <Select
            items={accounts.map((a) => ({ value: a.id, label: a.name }))}
            value={accountId}
            onValueChange={(value) => {
              if (value === null) return;
              setSelectedId(value);
              setEditing(null); // never edit one account's expense while viewing another
            }}
          >
            <SelectTrigger aria-label="Account" className="w-60">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {accounts.map((a) => (
                <SelectItem key={a.id} value={a.id}>
                  {a.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : (
          <Skeleton className="h-8 w-60" />
        )}
      </header>

      {accounts?.length === 0 && <p className="text-muted-foreground">No accounts found.</p>}

      {accountId !== null && (
        <>
          <Card ref={formCardRef} className="scroll-mt-4">
            <CardHeader>
              <CardTitle>{editing ? "Edit expense" : "Add expense"}</CardTitle>
            </CardHeader>
            <CardContent>
              {/* key resets the form when switching accounts or between add/edit */}
              <ExpenseForm
                key={`${accountId}-${editing?.id ?? "new"}`}
                accountId={accountId}
                expense={editing ?? undefined}
                onSaved={() => {
                  setEditing(null);
                  setVersion((v) => v + 1);
                }}
                onCancel={editing ? () => setEditing(null) : undefined}
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>History</CardTitle>
              <CardDescription aria-live="polite">
                {refreshing ? "Refreshing…" : "Newest first"}
              </CardDescription>
            </CardHeader>
            <CardContent>
              {current?.error ? (
                <ErrorAlert title="Could not load expenses" message={current.error} onRetry={retryExpenses} />
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-32">Date</TableHead>
                      <TableHead>Vendor</TableHead>
                      <TableHead className="text-right">Amount</TableHead>
                      <TableHead>Note</TableHead>
                      <TableHead className="w-20">
                        <span className="sr-only">Actions</span>
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {!current?.data ? (
                      <SkeletonRows />
                    ) : current.data.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={5} className="py-10 text-center text-muted-foreground">
                          No expenses yet. Add the first one above.
                        </TableCell>
                      </TableRow>
                    ) : (
                      current.data.map((expense) => (
                        <TableRow key={expense.id}>
                          <TableCell className="tabular-nums">{expense.date}</TableCell>
                          {/* Wrap long vendor names so Amount and Delete stay in view. */}
                          <TableCell className="font-medium whitespace-normal wrap-anywhere">{expense.vendor}</TableCell>
                          <TableCell className="text-right tabular-nums">
                            {formatUsd(expense.amount)}
                          </TableCell>
                          <TableCell className="max-w-64 truncate text-muted-foreground">
                            {expense.note ?? "—"}
                          </TableCell>
                          <TableCell className="text-right">
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              aria-label={`Edit ${expense.vendor} expense from ${expense.date}`}
                              aria-pressed={editing?.id === expense.id}
                              onClick={() => {
                                setEditing(expense);
                                formCardRef.current?.scrollIntoView({ behavior: "smooth" });
                                // Focus after the remounted form renders.
                                setTimeout(() => document.getElementById("vendor")?.focus());
                              }}
                            >
                              <PencilIcon />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              aria-label={`Delete ${expense.vendor} expense from ${expense.date}`}
                              onClick={() => {
                                setToDelete(expense);
                                setConfirmOpen(true);
                              }}
                            >
                              <Trash2Icon />
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>

          <DeleteExpenseDialog
            accountId={accountId}
            expense={toDelete}
            open={confirmOpen}
            onOpenChange={setConfirmOpen}
            onDeleted={() => {
              if (editing?.id === toDelete?.id) setEditing(null);
              setVersion((v) => v + 1);
            }}
          />
        </>
      )}
    </div>
  );
}

function SkeletonRows() {
  return Array.from({ length: 3 }, (_, i) => (
    <TableRow key={i}>
      <TableCell colSpan={5}>
        <Skeleton className="h-6 w-full" />
      </TableCell>
    </TableRow>
  ));
}

function ErrorAlert({ title, message, onRetry }: { title: string; message: string; onRetry: () => void }) {
  return (
    <Alert variant="destructive">
      <AlertTitle>{title}</AlertTitle>
      <AlertDescription>{message}</AlertDescription>
      <AlertAction>
        <Button variant="outline" size="sm" onClick={onRetry}>
          Retry
        </Button>
      </AlertAction>
    </Alert>
  );
}
