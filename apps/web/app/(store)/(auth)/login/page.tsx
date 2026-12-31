import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ForgetOnLeave } from "@/shared/ui/forget-on-leave";
import { Alert, Card } from "@/shared/ui/ui";
import { safeNext } from "@/shared/lib/safe-next";
import { LoginForm } from "@/features/auth/components/login-form";

export const metadata: Metadata = { title: "Đăng nhập" };

const notices: Record<string, string> = {
  reset: "Đã đặt lại mật khẩu. Hãy đăng nhập bằng mật khẩu mới.",
  password: "Đã đổi mật khẩu. Vì an toàn, mọi thiết bị đã được đăng xuất.",
  registered: "Tài khoản đã được tạo. Hãy đăng nhập để tiếp tục.",
  expired: "Phiên đăng nhập đã kết thúc. Vui lòng đăng nhập lại.",
};

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <Card title="Đăng nhập" description="Chào mừng bạn quay lại Feria.">
      <Suspense fallback={<div className="h-64" aria-busy="true" />}>
        <LoginContent searchParams={searchParams} />
      </Suspense>
    </Card>
  );
}

async function LoginContent({ searchParams }: { searchParams: PageProps<"/login">["searchParams"] }) {
  const params = await searchParams;
  const notice = Object.keys(notices).find((key) => params[key] === "1");
  const next = safeNext(params.next);
  return (
    <div className="space-y-4">
      {notice && <Alert tone="success">{notices[notice]}</Alert>}
      <ForgetOnLeave>
        <LoginForm next={next} />
      </ForgetOnLeave>
      <div className="flex justify-between text-sm">
        <Link href="/forgot-password" className="text-brand hover:underline">
          Quên mật khẩu?
        </Link>
        <span className="text-zinc-600">
          Chưa có tài khoản?{" "}
          <Link href="/register" className="font-medium text-brand hover:underline">
            Đăng ký
          </Link>
        </span>
      </div>
    </div>
  );
}
