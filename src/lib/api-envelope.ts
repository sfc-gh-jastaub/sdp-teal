import { NextResponse } from "next/server";

export function ok<T>(data: T, meta?: Record<string, unknown>) {
  return NextResponse.json({ status: "ok", data, ...meta });
}

export function err(
  code: string,
  message: string,
  httpStatus: number = 400,
  details?: unknown
) {
  return NextResponse.json(
    { status: "error", error: { code, message, details } },
    { status: httpStatus }
  );
}

export function serverErr(e: unknown) {
  const message =
    e instanceof Error ? e.message : "Internal server error";
  console.error("[API]", message, e);
  return NextResponse.json(
    { status: "error", error: { code: "INTERNAL_ERROR", message } },
    { status: 500 }
  );
}
