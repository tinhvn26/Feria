import { describe, expect, it } from 'vitest';
import { PlainTextAccountActionMessageBuilder } from './account-action-message.builder.js';

describe('PlainTextAccountActionMessageBuilder', () => {
  it('renders the reset code and its instructions without a frontend link', () => {
    const builder = new PlainTextAccountActionMessageBuilder(
      'https://marketplace.example/',
    );

    const message = builder.build({
      purpose: 'RESET_PASSWORD',
      token: 'K7QM4TXP',
      expiresInMinutes: 15,
    });

    expect(message).toEqual({
      subject: 'Đặt lại mật khẩu Feria',
      text: 'Chúng tôi nhận được yêu cầu đặt lại mật khẩu cho tài khoản Feria của bạn.\n\nOTP: K7QM4TXP\nNhập mã gồm 8 ký tự này trong Feria để đặt mật khẩu mới.\n\nYêu cầu này hết hạn sau 15 phút. Nếu bạn không gửi yêu cầu này, hãy bỏ qua email.',
    });
  });

  it.each([
    {
      purpose: 'VERIFY_EMAIL' as const,
      path: 'verify-email',
      subject: 'Xác minh email Feria',
      label: 'Xác minh email',
      expiresInMinutes: 1440,
      lifetime: '24 giờ',
    },
    {
      purpose: 'CHANGE_EMAIL' as const,
      path: 'change-email',
      subject: 'Xác nhận email mới cho Feria',
      label: 'Xác nhận email mới',
      expiresInMinutes: 15,
      lifetime: '15 phút',
    },
  ])('renders the $purpose link at the configured frontend path', (input) => {
    const builder = new PlainTextAccountActionMessageBuilder(
      'https://marketplace.example/app///',
    );
    const message = builder.build({
      purpose: input.purpose,
      token: 'token+/=?',
      expiresInMinutes: input.expiresInMinutes,
    });

    expect(message.subject).toBe(input.subject);
    expect(message.text).toContain(
      `\n\n${input.label}:\nhttps://marketplace.example/app/${input.path}?token=token%2B%2F%3D%3F\n\n`,
    );
    expect(message.text).toContain(`hết hạn sau ${input.lifetime}.`);
    expect(message.text).not.toContain('Mã xác nhận:');
  });

  it.each(['VERIFY_EMAIL', 'CHANGE_EMAIL'] as const)(
    'renders a direct confirmation token for %s when no frontend URL is configured',
    (purpose) => {
      const builder = new PlainTextAccountActionMessageBuilder();
      const token = 'confirmation-token';
      const message = builder.build({ purpose, token, expiresInMinutes: 15 });

      expect(message.text).toContain(`Mã xác nhận: ${token}`);
      expect(message.text).not.toContain('?token=');
    },
  );

  it('tells the old address what to do about an email change it did not ask for', () => {
    const { text } = new PlainTextAccountActionMessageBuilder(
      'https://marketplace.example',
    ).emailChangeNotice();
    expect(text).toContain('đổi mật khẩu ngay');
    // A link here would teach people to trust the ones in phishing mail.
    expect(text).not.toContain('http');
  });
});
