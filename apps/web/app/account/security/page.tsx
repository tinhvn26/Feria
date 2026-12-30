import type { Metadata } from "next";
import { ForgetOnLeave } from "@/shared/ui/forget-on-leave";
import { Alert, Card } from "@/shared/ui/ui";
import { errorMessage } from "@/shared/api/errors";
import { getTwoFactor, requireMe } from "@/shared/session/session";
import { TwoFactor } from "@/features/account/components/two-factor";
import { ChangeEmailForm, ChangePasswordForm, DeleteAccount } from "@/features/account/components/security-forms";

export const metadata: Metadata = { title: "Bảo mật" };

export default async function SecurityPage() {
  const me = await requireMe("/account/security");
  const twoFactor = await getTwoFactor();
  return (
    <>
      {twoFactor.ok && twoFactor.data.setupRequired && (
        <Alert>Tài khoản quản trị phải bật xác thực hai lớp. Trước khi bật, bạn chỉ dùng được các trang tài khoản này.</Alert>
      )}
      {(me.role === "ADMIN" || (twoFactor.ok && twoFactor.data.enabled)) && (
        <Card title="Xác thực hai lớp" description="Mỗi lần đăng nhập cần thêm một mã trong app trên điện thoại, nên lộ mật khẩu cũng chưa vào được.">
          {twoFactor.ok ? (
            <ForgetOnLeave>
              <TwoFactor {...twoFactor.data} />
            </ForgetOnLeave>
          ) : (
            <Alert tone="error">{errorMessage(twoFactor)}</Alert>
          )}
        </Card>
      )}
      <Card title="Đổi mật khẩu" description="Sau khi đổi, mọi thiết bị sẽ được đăng xuất và bạn cần đăng nhập lại.">
        <ChangePasswordForm />
      </Card>
      <Card
        title="Đổi email"
        description={
          <>
            Email hiện tại: <strong className="text-zinc-900">{me.email}</strong>. Các thiết bị khác sẽ được đăng xuất.
          </>
        }
      >
        <ChangeEmailForm />
      </Card>
      <Card title="Xoá tài khoản" description="Tài khoản sẽ bị vô hiệu hoá và không thể đăng ký lại bằng email này.">
        <DeleteAccount />
      </Card>
    </>
  );
}
