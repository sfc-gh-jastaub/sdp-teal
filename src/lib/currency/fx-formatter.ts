// ═══════════════════════════════════════════════════════════════
// v5.0 W1: Currency-Aware Number Formatting
// Locale-aware formatting with ISO 4217 symbols and precision.
// ═══════════════════════════════════════════════════════════════

const CURRENCY_META: Record<string, { symbol: string; locale: string; decimals: number }> = {
  USD: { symbol: "$", locale: "en-US", decimals: 2 },
  EUR: { symbol: "€", locale: "de-DE", decimals: 2 },
  GBP: { symbol: "£", locale: "en-GB", decimals: 2 },
  CHF: { symbol: "CHF", locale: "de-CH", decimals: 2 },
  JPY: { symbol: "¥", locale: "ja-JP", decimals: 0 },
  CNY: { symbol: "¥", locale: "zh-CN", decimals: 2 },
  AUD: { symbol: "A$", locale: "en-AU", decimals: 2 },
  CAD: { symbol: "C$", locale: "en-CA", decimals: 2 },
  SEK: { symbol: "kr", locale: "sv-SE", decimals: 2 },
  NOK: { symbol: "kr", locale: "nb-NO", decimals: 2 },
  DKK: { symbol: "kr", locale: "da-DK", decimals: 2 },
  SGD: { symbol: "S$", locale: "en-SG", decimals: 2 },
  HKD: { symbol: "HK$", locale: "en-HK", decimals: 2 },
  INR: { symbol: "₹", locale: "en-IN", decimals: 2 },
  BRL: { symbol: "R$", locale: "pt-BR", decimals: 2 },
  ZAR: { symbol: "R", locale: "en-ZA", decimals: 2 },
  MXN: { symbol: "MX$", locale: "es-MX", decimals: 2 },
  KRW: { symbol: "₩", locale: "ko-KR", decimals: 0 },
  PLN: { symbol: "zł", locale: "pl-PL", decimals: 2 },
  TRY: { symbol: "₺", locale: "tr-TR", decimals: 2 },
  AED: { symbol: "د.إ", locale: "ar-AE", decimals: 2 },
  SAR: { symbol: "﷼", locale: "ar-SA", decimals: 2 },
};

export function getCurrencySymbol(code: string): string {
  return CURRENCY_META[code]?.symbol ?? code;
}

export function getCurrencyLocale(code: string): string {
  return CURRENCY_META[code]?.locale ?? "en-US";
}

export function getCurrencyDecimals(code: string): number {
  return CURRENCY_META[code]?.decimals ?? 2;
}

export interface FormatCurrencyOptions {
  compact?: boolean;       // true = "1.2M" style
  showCode?: boolean;      // true = append ISO code: "€1,200 EUR"
  showSign?: boolean;      // true = show +/- prefix
  decimals?: number;       // override default decimals
}

export function formatCurrency(
  amount: number,
  currencyCode: string,
  options: FormatCurrencyOptions = {}
): string {
  const locale = getCurrencyLocale(currencyCode);
  const decimals = options.decimals ?? getCurrencyDecimals(currencyCode);

  const formatOptions: Intl.NumberFormatOptions = {
    style: "currency",
    currency: currencyCode,
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  };

  if (options.compact) {
    formatOptions.notation = "compact";
    formatOptions.compactDisplay = "short";
  }

  if (options.showSign && amount > 0) {
    formatOptions.signDisplay = "always";
  }

  try {
    let formatted = new Intl.NumberFormat(locale, formatOptions).format(amount);
    if (options.showCode) {
      formatted += ` ${currencyCode}`;
    }
    return formatted;
  } catch {
    // Fallback for unsupported currencies
    const symbol = getCurrencySymbol(currencyCode);
    const abs = Math.abs(amount);
    const sign = amount < 0 ? "-" : options.showSign && amount > 0 ? "+" : "";
    if (options.compact && abs >= 1_000_000) {
      return `${sign}${symbol}${(abs / 1_000_000).toFixed(1)}M`;
    }
    if (options.compact && abs >= 1_000) {
      return `${sign}${symbol}${(abs / 1_000).toFixed(1)}K`;
    }
    return `${sign}${symbol}${abs.toFixed(decimals)}`;
  }
}

export function formatFxRate(rate: number, decimals: number = 4): string {
  return rate.toFixed(decimals);
}

export function formatFxPair(from: string, to: string): string {
  return `${from}/${to}`;
}
