"use client";

import { useActionState, useState } from "react";
import { FormMessage, SubmitButton } from "@/shared/ui/form";
import { Alert, Button, Field, Input } from "@/shared/ui/ui";
import { disableTwoFactor, enableTwoFactor, setUpTwoFactor } from "../two-factor-actions";

export function TwoFactor({ enabled, recoveryCodesLeft }: { enabled: boolean; recoveryCodesLeft: number }) {
  const [setup, setUp] = useActionState(setUpTwoFactor, {});
  const [finished, enable] = useActionState(enableTwoFactor, {});
  const [removal, disable] = useActionState(disableTwoFactor, {});

  // First: the codes are shown only once, even if the page learns meanwhile that the setup is done.
  if (finished.recoveryCodes) return <RecoveryCodes codes={finished.recoveryCodes} />;

  if (enabled) {
    return (
      <form action={disable} className="space-y-4">
        <Alert tone="success">Đang bật. Bạn còn {recoveryCodesLeft} mã dự phòng.</Alert>
        <p className="text-sm text-zinc-600">Đổi điện thoại hoặc cần mã dự phòng mới thì tắt ở đây rồi bật lại.</p>
        <FormMessage state={removal} />
        <PasswordField id="twoFactorPassword" />
        <CodeField hint="Mã 6 số trong app, hoặc một mã dự phòng." />
        <SubmitButton tone="danger" className="w-full sm:w-auto">
          Tắt xác thực hai lớp
        </SubmitButton>
      </form>
    );
  }

  if (setup.secret && setup.qr) {
    return (
      <form action={enable} className="space-y-4">
        <p className="text-sm text-zinc-600">Quét mã này bằng Google Authenticator hoặc app xác thực khác.</p>
        <svg
          viewBox={`0 0 ${setup.qr.size} ${setup.qr.size}`}
          role="img"
          aria-label="Mã QR để thêm tài khoản vào app xác thực"
          shapeRendering="crispEdges"
          className="size-56 rounded-md border border-zinc-200 bg-white"
        >
          <path d={setup.qr.path} fill="#000" />
        </svg>
        <p className="text-sm text-zinc-600">
          Không quét được thì nhập khoá này vào app:{" "}
          <code className="font-mono break-all text-zinc-900 select-all">{setup.secret.match(/.{4}/g)?.join(" ")}</code>
        </p>
        <FormMessage state={finished} />
        <CodeField hint="Nhập mã 6 số app đang hiện để chắc chắn đã quét đúng." />
        <SubmitButton className="w-full sm:w-auto">Bật xác thực hai lớp</SubmitButton>
      </form>
    );
  }

  return (
    <form action={setUp} className="space-y-4">
      {removal.success ? <FormMessage state={removal} /> : null}
      <FormMessage state={setup} />
      <PasswordField id="twoFactorPassword" />
      <SubmitButton className="w-full sm:w-auto">Bắt đầu cài đặt</SubmitButton>
    </form>
  );
}

function RecoveryCodes({ codes }: { codes: string[] }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="space-y-4">
      <Alert tone="success">Đã bật xác thực hai lớp. Các thiết bị khác đã được đăng xuất.</Alert>
      <p className="text-sm text-zinc-600">
        Cất các mã dự phòng này ở nơi an toàn, đừng để trong điện thoại đó. Mỗi mã đăng nhập được một lần khi bạn mất điện thoại.{" "}
        <strong className="text-zinc-900">Mã chỉ hiện lần này.</strong>
      </p>
      <ul className="grid gap-x-6 gap-y-2 rounded-md border border-zinc-200 p-4 font-mono text-sm sm:grid-cols-2">
        {codes.map((code) => (
          <li key={code}>{code}</li>
        ))}
      </ul>
      <div className="flex flex-col gap-2 sm:flex-row">
        <Button
          type="button"
          tone="outline"
          onClick={() => {
            void navigator.clipboard.writeText(codes.join("\n")).then(() => setCopied(true));
          }}
        >
          {copied ? "Đã chép" : "Chép tất cả"}
        </Button>
        <Button type="button" onClick={() => window.location.reload()}>
          Tôi đã lưu mã
        </Button>
      </div>
    </div>
  );
}

function PasswordField({ id }: { id: string }) {
  return (
    <Field label="Mật khẩu hiện tại" htmlFor={id}>
      <Input id={id} name="currentPassword" type="password" autoComplete="current-password" required maxLength={128} />
    </Field>
  );
}

function CodeField({ hint }: { hint: string }) {
  return (
    <Field label="Mã xác thực" htmlFor="twoFactorCode" hint={hint}>
      <Input id="twoFactorCode" name="code" autoComplete="one-time-code" spellCheck={false} required maxLength={40} />
    </Field>
  );
}
