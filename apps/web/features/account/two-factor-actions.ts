"use server";

import { refresh } from "next/cache";
import { api } from "@/shared/api/client";
import { errorMessage } from "@/shared/api/errors";
import { field, type FormState } from "@/shared/lib/form-state";
import { qrCode, type QrCode } from "./qr";

export async function setUpTwoFactor(_state: FormState, form: FormData): Promise<FormState & { secret?: string; qr?: QrCode }> {
  const result = await api<{ secret: string; uri: string }>("/auth/two-factor/setup", {
    method: "POST",
    body: { currentPassword: field(form, "currentPassword") },
  });
  if (!result.ok) return { error: errorMessage(result, "currentPassword") };
  return { secret: result.data.secret, qr: qrCode(result.data.uri) };
}

export async function enableTwoFactor(_state: FormState, form: FormData): Promise<FormState & { recoveryCodes?: string[] }> {
  const result = await api<{ recoveryCodes: string[] }>("/auth/two-factor/enable", {
    method: "POST",
    body: { code: field(form, "code").trim() },
  });
  if (!result.ok) return { error: errorMessage(result) };
  refresh();
  return { recoveryCodes: result.data.recoveryCodes };
}

export async function disableTwoFactor(_state: FormState, form: FormData): Promise<FormState> {
  const result = await api("/auth/two-factor/disable", {
    method: "POST",
    body: { currentPassword: field(form, "currentPassword"), code: field(form, "code").trim() },
  });
  if (!result.ok) return { error: errorMessage(result, "currentPassword") };
  refresh();
  return { success: "Đã tắt xác thực hai lớp." };
}
