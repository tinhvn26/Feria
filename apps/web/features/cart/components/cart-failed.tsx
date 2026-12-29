"use client";

import { Alert, Button } from "@/shared/ui/ui";
import { cartStore } from "../store";

export function CartFailed({ error }: { error: string | null }) {
  return (
    <div className="space-y-3">
      <Alert tone="error">Không tải được giỏ hàng. {error}</Alert>
      <Button type="button" tone="outline" onClick={() => void cartStore.reload()}>
        Thử lại
      </Button>
    </div>
  );
}
