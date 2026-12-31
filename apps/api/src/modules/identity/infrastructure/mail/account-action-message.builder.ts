import type {
  AccountActionMessage,
  AccountActionMessageBuilder,
  AccountActionMessageInput,
} from '../../application/ports/account-action-message-builder.js';

export class PlainTextAccountActionMessageBuilder implements AccountActionMessageBuilder {
  constructor(private readonly publicAppUrl?: string) {}

  build({purpose, token, expiresInMinutes}: AccountActionMessageInput): AccountActionMessage {
    const details = {
      VERIFY_EMAIL: {
        subject: 'Xác minh email Feria',
        path: 'verify-email',
        instruction: 'Cảm ơn bạn đã đăng ký Feria. Hãy xác minh địa chỉ email này là của bạn.',
        label: 'Xác minh email',
      },
      RESET_PASSWORD: {
        subject: 'Đặt lại mật khẩu Feria',
        path: 'reset-password',
        instruction: 'Chúng tôi nhận được yêu cầu đặt lại mật khẩu cho tài khoản Feria của bạn.',
        label: '',
      },
      CHANGE_EMAIL: {
        subject: 'Xác nhận email mới cho Feria',
        path: 'change-email',
        instruction: 'Địa chỉ này vừa được chọn làm email mới cho một tài khoản Feria.',
        label: 'Xác nhận email mới',
      },
    }[purpose];
    const destination =
      purpose === 'RESET_PASSWORD'
        ? `OTP: ${token}\nNhập mã gồm 8 ký tự này trong Feria để đặt mật khẩu mới.`
        : this.publicAppUrl
          ? `${details.label}:\n${this.publicAppUrl.replace(/\/+$/, '')}/${details.path}?token=${encodeURIComponent(token)}`
          : `Mã xác nhận: ${token}`;
    const lifetime =
      expiresInMinutes === 24 * 60 ? '24 giờ' : `${expiresInMinutes} phút`;

    return {
      subject: details.subject,
      text: `${details.instruction}\n\n${destination}\n\nYêu cầu này hết hạn sau ${lifetime}. Nếu bạn không gửi yêu cầu này, hãy bỏ qua email.`,
    };
  }

  emailChangeNotice(): AccountActionMessage {
    return {
      subject: 'Có yêu cầu đổi email tài khoản Feria',
      text: 'Có người vừa yêu cầu đổi email của tài khoản Feria này sang một địa chỉ khác. Email chỉ đổi sau khi địa chỉ mới xác nhận.\n\nNếu đó là bạn, bạn không cần làm gì với email này.\n\nNếu không phải bạn, hãy đăng nhập và đổi mật khẩu ngay: việc đó huỷ luôn yêu cầu này. Nếu bạn không đăng nhập được nữa, hãy báo cho quản trị viên Feria.',
    };
  }
}
