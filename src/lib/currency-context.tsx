"use client";
import { createContext, useContext, useState, useEffect, ReactNode, useCallback } from "react";

export interface CurrencyContextType {
  selectedCurrency: string;
  setSelectedCurrency: (c: string) => void;
  availableCurrencies: string[];
  isLocalCurrency: boolean;
  functionalCurrency: string;
}

const LOCAL_MIXED = "__LOCAL_MIXED__";

const CurrencyContext = createContext<CurrencyContextType>({
  selectedCurrency: LOCAL_MIXED,
  setSelectedCurrency: () => {},
  availableCurrencies: [],
  isLocalCurrency: true,
  functionalCurrency: "USD",
});

export { LOCAL_MIXED };

export function useCurrency() {
  return useContext(CurrencyContext);
}

interface CurrencyProviderProps {
  children: ReactNode;
  reportingCurrencies: string[];
  functionalCurrency: string;
  defaultReportingCurrency: string;
}

export function CurrencyProvider({
  children,
  reportingCurrencies,
  functionalCurrency,
  defaultReportingCurrency,
}: CurrencyProviderProps) {
  const [selectedCurrency, setSelectedCurrencyState] = useState<string>(LOCAL_MIXED);

  useEffect(() => {
    try {
      const saved = localStorage.getItem("sdp-currency");
      if (saved && (saved === LOCAL_MIXED || reportingCurrencies.includes(saved))) {
        setSelectedCurrencyState(saved);
      }
    } catch {}
  }, [reportingCurrencies]);

  const setSelectedCurrency = useCallback((c: string) => {
    setSelectedCurrencyState(c);
    try { localStorage.setItem("sdp-currency", c); } catch {}
  }, []);

  const isLocalCurrency = selectedCurrency === LOCAL_MIXED;

  return (
    <CurrencyContext.Provider
      value={{
        selectedCurrency,
        setSelectedCurrency,
        availableCurrencies: reportingCurrencies,
        isLocalCurrency,
        functionalCurrency,
      }}
    >
      {children}
    </CurrencyContext.Provider>
  );
}
