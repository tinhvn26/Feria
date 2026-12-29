"use client";

import { Fragment, useLayoutEffect, useState, type ReactNode } from "react";

/**
 * Forgets what its children hold (a password, codes) once the user opens another page.
 * Next.js keeps the last pages mounted but hidden, so their state would otherwise outlive even a sign-out.
 */
export function ForgetOnLeave({ children }: { children: ReactNode }) {
  const [visit, setVisit] = useState(0);
  useLayoutEffect(() => () => setVisit((current) => current + 1), []);
  return <Fragment key={visit}>{children}</Fragment>;
}
