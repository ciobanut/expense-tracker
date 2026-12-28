export { cn } from "cn"

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

// Display only: amounts stay decimal strings everywhere else.
export const formatUsd = (amount: string) => usd.format(Number(amount));
