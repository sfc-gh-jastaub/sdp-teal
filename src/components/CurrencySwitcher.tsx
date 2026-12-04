"use client";
import { useCurrency, LOCAL_MIXED } from "@/lib/currency-context";
import { getCurrencySymbol } from "@/lib/currency/fx-formatter";

export function CurrencySwitcher() {
  const { selectedCurrency, setSelectedCurrency, availableCurrencies, isLocalCurrency } = useCurrency();

  if (availableCurrencies.length === 0) return null;

  return (
    <div className="relative inline-block">
      <select
        value={selectedCurrency}
        onChange={(e) => setSelectedCurrency(e.target.value)}
        className="h-8 rounded-md border border-slate-200 bg-white px-2.5 pr-7 text-xs font-medium text-slate-700 shadow-sm transition-colors hover:border-[#1E5FA0] focus:border-[#1E5FA0] focus:outline-none focus:ring-1 focus:ring-[#1E5FA0]/30 appearance-none cursor-pointer"
        title="Reporting Currency"
      >
        <option value={LOCAL_MIXED}>
          Local Currency (Mixed)
        </option>
        {availableCurrencies.map((cur) => (
          <option key={cur} value={cur}>
            {getCurrencySymbol(cur)} {cur}
          </option>
        ))}
      </select>
      <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center pr-1.5">
        <svg className="h-3.5 w-3.5 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </div>
      {!isLocalCurrency && (
        <div className="absolute -top-1 -right-1 h-2 w-2 rounded-full bg-[#1E5FA0]" title="Reporting currency active" />
      )}
    </div>
  );
}
