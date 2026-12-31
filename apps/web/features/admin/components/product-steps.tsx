"use client";

import { useActionState } from "react";
import type { ProductStatus } from "@feria/contracts";
import { FormMessage } from "@/shared/ui/form";
import { changeProduct } from "../actions";
import { PRODUCT_STEPS, productSteps } from "../products";
import { Pending } from "./people-forms";

export function ProductSteps({ id, name, version, status }: { id: string; name: string; version: number; status: ProductStatus }) {
  const [state, action] = useActionState(changeProduct, {});
  return (
    <form action={action} className="space-y-2">
      <FormMessage state={state} />
      <input type="hidden" name="productId" value={id} />
      <input type="hidden" name="version" value={version} />
      <div className="flex flex-wrap gap-2">
        {productSteps(status).map((step) => {
          const { label, question } = PRODUCT_STEPS[step];
          return (
            <Pending key={step} name="step" value={step} question={question && `“${name}” ${question}`}>
              {label}
            </Pending>
          );
        })}
      </div>
    </form>
  );
}
