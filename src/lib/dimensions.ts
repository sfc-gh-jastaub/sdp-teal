import { CONFIG } from "./industry-config-data";
// Dimension code ↔ name mapping (from DIM_DIMENSION_MEMBER)
// Used to translate between database codes and UI display names

export const DIM_SECONDARY: Record<string, string> = Object.fromEntries(
  CONFIG.dimensions.secondary.values.map((v, i) => [`BU${i + 1}`, v])
);

export const DIM_PRIMARY: Record<string, string> = Object.fromEntries(
  CONFIG.dimensions.primary.values.map((v, i) => [`E${i + 1}`, v])
);

export const DIM_TERTIARY: Record<string, string> = Object.fromEntries(
  CONFIG.dimensions.quaternary.values.map((v, i) => [`C${i + 1}`, v])
);

export const DIM_QUATERNARY: Record<string, string> = Object.fromEntries(
  (CONFIG.dimensions.quinary?.values || []).map((v, i) => [`CH${i + 1}`, v])
);

// Reverse lookups: name → code
export const NAME_TO_CODE_SECONDARY: Record<string, string> = Object.fromEntries(
  Object.entries(DIM_SECONDARY).map(([code, name]) => [name, code])
);

export const NAME_TO_CODE_PRIMARY: Record<string, string> = Object.fromEntries(
  Object.entries(DIM_PRIMARY).map(([code, name]) => [name, code])
);

export const NAME_TO_CODE_TERTIARY: Record<string, string> = Object.fromEntries(
  Object.entries(DIM_TERTIARY).map(([code, name]) => [name, code])
);

export const NAME_TO_CODE_QUATERNARY: Record<string, string> = Object.fromEntries(
  Object.entries(DIM_QUATERNARY).map(([code, name]) => [name, code])
);

// Resolve a dim value: if it's a code, return the name; otherwise return as-is
export function resolveSecondaryName(codeOrName: string): string {
  return DIM_SECONDARY[codeOrName] || codeOrName;
}

export function resolveSecondaryCode(nameOrCode: string): string {
  return NAME_TO_CODE_SECONDARY[nameOrCode] || nameOrCode;
}

export function resolveQuaternaryName(codeOrName: string): string {
  return DIM_QUATERNARY[codeOrName] || codeOrName;
}

export function resolveQuaternaryCode(nameOrCode: string): string {
  return NAME_TO_CODE_QUATERNARY[nameOrCode] || nameOrCode;
}
