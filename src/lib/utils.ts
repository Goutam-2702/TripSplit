import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export const CURRENCY_CONFIG: Record<
  string,
  { symbol: string; decimals: number; locale: string; label: string }
> = {
  INR: { symbol: "₹", decimals: 2, locale: "en-IN", label: "Indian Rupee (₹)" },
  USD: { symbol: "$", decimals: 2, locale: "en-US", label: "US Dollar ($)" },
  EUR: { symbol: "€", decimals: 2, locale: "en-IE", label: "Euro (€)" },
  GBP: { symbol: "£", decimals: 2, locale: "en-GB", label: "British Pound (£)" },
  JPY: { symbol: "¥", decimals: 0, locale: "ja-JP", label: "Japanese Yen (¥)" },
  AUD: { symbol: "A$", decimals: 2, locale: "en-AU", label: "Australian Dollar (A$)" },
  SGD: { symbol: "S$", decimals: 2, locale: "en-SG", label: "Singapore Dollar (S$)" },
  THB: { symbol: "฿", decimals: 2, locale: "th-TH", label: "Thai Baht (฿)" },
  AED: { symbol: "د.إ", decimals: 2, locale: "en-AE", label: "UAE Dirham (AED)" },
};

export function getCurrencyMeta(currency: string) {
  return CURRENCY_CONFIG[currency.toUpperCase()] ?? {
    symbol: currency.toUpperCase() + " ",
    decimals: 2,
    locale: "en-US",
    label: currency.toUpperCase(),
  };
}

/**
 * Convert major amount (e.g. 123.45 or 9000) to integer minor units (paise/cents).
 */
export function toMinorUnits(majorAmount: number, currency = "INR"): number {
  const { decimals } = getCurrencyMeta(currency);
  const factor = Math.pow(10, decimals);
  return Math.round(majorAmount * factor);
}

/**
 * Convert integer minor units back to major decimal value.
 */
export function toMajorUnits(minorAmount: number, currency = "INR"): number {
  const { decimals } = getCurrencyMeta(currency);
  const factor = Math.pow(10, decimals);
  return minorAmount / factor;
}

/**
 * Format integer minor units into a clean localized currency string.
 */
export function formatMinorCurrency(
  minorAmount: number,
  currency = "INR",
  options?: { showSign?: boolean; compactZeroDecimals?: boolean }
): string {
  const { symbol, decimals, locale } = getCurrencyMeta(currency);
  const factor = Math.pow(10, decimals);
  const absMajor = Math.abs(minorAmount) / factor;
  const isWhole = Math.abs(minorAmount) % factor === 0;
  const minFrac = options?.compactZeroDecimals && isWhole ? 0 : isWhole ? 0 : decimals;
  const maxFrac = decimals;

  const formattedNumber = new Intl.NumberFormat(locale, {
    minimumFractionDigits: minFrac,
    maximumFractionDigits: maxFrac,
  }).format(absMajor);

  if (minorAmount < 0) {
    return `-${symbol}${formattedNumber}`;
  }
  if (options?.showSign && minorAmount > 0) {
    return `+${symbol}${formattedNumber}`;
  }
  return `${symbol}${formattedNumber}`;
}

export function generateInviteCode(prefix = "TRIP"): string {
  const cleanPrefix = prefix
    .replace(/[^a-zA-Z0-9]/g, "")
    .toUpperCase()
    .slice(0, 4) || "TRIP";
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let suffix = "";
  for (let i = 0; i < 5; i++) {
    suffix += chars[Math.floor(Math.random() * chars.length)];
  }
  return `${cleanPrefix}-${suffix}`;
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function formatDateTimeShort(dateInput: Date | string): string {
  const date = typeof dateInput === "string" ? new Date(dateInput) : dateInput;
  if (Number.isNaN(date.getTime())) return "Invalid date";
  return date.toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatDateShort(dateInput: Date | string): string {
  const date = typeof dateInput === "string" ? new Date(dateInput) : dateInput;
  if (Number.isNaN(date.getTime())) return "Invalid date";
  return date.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function formatDuration(minutes?: number | null): string {
  if (!minutes || minutes <= 0) return "—";
  const hrs = Math.floor(minutes / 60);
  const mins = minutes % 60;
  if (hrs === 0) return `${mins}m`;
  if (mins === 0) return `${hrs}h`;
  return `${hrs}h ${mins}m`;
}
