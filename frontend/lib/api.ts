// Thin client for the FastAPI backend. Requests go to same-origin /api/*,
// which next.config.ts rewrites to the backend (no CORS needed).

export type Account = { id: number; name: string };

export type Expense = {
  id: number;
  date: string; // YYYY-MM-DD
  vendor: string;
  amount: string; // decimal string, e.g. "1250.00" (never a float)
  note: string | null;
};

export type ExpenseInput = Omit<Expense, "id">;

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly fieldErrors: Record<string, string> = {},
  ) {
    super(message);
  }
}

type ValidationIssue = { loc: (string | number)[]; msg: string };

async function toApiError(response: Response): Promise<ApiError> {
  const body = await response.json().catch(() => null);
  const detail: unknown = body?.detail;
  if (typeof detail === "string") return new ApiError(detail, response.status);
  if (Array.isArray(detail)) {
    // FastAPI 422: [{ loc: ["body", "amount"], msg: "..." }, ...]
    const fieldErrors = Object.fromEntries(
      (detail as ValidationIssue[]).map((issue) => [String(issue.loc.at(-1)), issue.msg]),
    );
    return new ApiError("Please fix the highlighted fields.", response.status, fieldErrors);
  }
  const message =
    response.status >= 500
      ? "The server is unavailable right now. Please try again."
      : `Request failed (${response.status})`;
  return new ApiError(message, response.status);
}

async function request<T>(path: string, accountId?: number, init: RequestInit = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      ...init,
      headers: {
        "Content-Type": "application/json",
        ...(accountId !== undefined && { "X-Account-Id": String(accountId) }),
      },
    });
  } catch (error) {
    if (init.signal?.aborted) throw error;
    throw new ApiError("Cannot reach the server. Check your connection and try again.", 0);
  }
  if (!response.ok) throw await toApiError(response);
  return (response.status === 204 ? undefined : await response.json()) as T;
}

export const api = {
  listAccounts: (signal?: AbortSignal) => request<Account[]>("/accounts", undefined, { signal }),
  listExpenses: (accountId: number, signal?: AbortSignal) =>
    request<Expense[]>("/expenses", accountId, { signal }),
  createExpense: (accountId: number, input: ExpenseInput) =>
    request<Expense>("/expenses", accountId, { method: "POST", body: JSON.stringify(input) }),
  updateExpense: (accountId: number, id: number, input: ExpenseInput) =>
    request<Expense>(`/expenses/${id}`, accountId, { method: "PUT", body: JSON.stringify(input) }),
  deleteExpense:(accountId: number, id: number) =>
    request<void>(`/expenses/${id}`, accountId, { method: "DELETE" }),
};

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Something went wrong.";
}
