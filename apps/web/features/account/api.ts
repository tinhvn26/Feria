import "server-only";
import type { AuthSession } from "@feria/contracts";
import { api, type ApiResult } from "@/shared/api/client";

/** Active sessions of the signed-in user (GET /auth/sessions). */
export function listMySessions(): Promise<ApiResult<AuthSession[]>> {
  return api<AuthSession[]>("/auth/sessions");
}
