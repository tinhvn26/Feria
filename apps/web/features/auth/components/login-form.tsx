"use client";

import { useActionState, useState } from "react";
import { FormMessage, SubmitButton } from "@/shared/ui/form";
import { Field, Input } from "@/shared/ui/ui";
import { login } from "../actions";

export function LoginForm({ next }: { next: string }) {
  const [state, action] = useActionState(login, {});
  // Kept in the browser for the second step, which signs in with the password and the code together.
  const [password, setPassword] = useState("");

  if (state.step === "code") {
    return (
      <form action={action} className="space-y-4">
        <FormMessage state={state} />
        <input type="hidden" name="next" value={next} />
        <input type="hidden" name="email" value={state.values?.email} />
        <input type="hidden" name="password" value={password} />
        <Field label="Mã xác thực" htmlFor="code" hint="Mã 6 số trong app xác thực, hoặc một mã dự phòng.">
          <Input id="code" name="code" autoComplete="one-time-code" spellCheck={false} autoFocus required maxLength={40} />
        </Field>
        <SubmitButton>Xác nhận</SubmitButton>
      </form>
    );
  }

  return (
    <form action={action} onSubmit={(event) => setPassword(String(new FormData(event.currentTarget).get("password")))} className="space-y-4">
      <FormMessage state={state} />
      <input type="hidden" name="next" value={next} />
      <Field label="Email" htmlFor="email">
        <Input id="email" name="email" type="email" autoComplete="email" required maxLength={254} defaultValue={state.values?.email} />
      </Field>
      <Field label="Mật khẩu" htmlFor="password">
        <Input id="password" name="password" type="password" autoComplete="current-password" required maxLength={128} />
      </Field>
      <SubmitButton>Đăng nhập</SubmitButton>
    </form>
  );
}
