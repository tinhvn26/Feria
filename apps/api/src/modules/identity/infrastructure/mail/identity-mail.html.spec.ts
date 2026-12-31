import { describe, expect, it } from 'vitest';
import { PlainTextAccountActionMessageBuilder } from './account-action-message.builder.js';
import { identityMailHtml } from './identity-mail.html.js';

const site = new PlainTextAccountActionMessageBuilder('https://feria.example');
const links = (html: string) =>
  [...html.matchAll(/<a href="([^"]*)"/g)].map(([, href]) => href);

describe('identityMailHtml', () => {
  it.each([
    ['VERIFY_EMAIL', 'verify-email', 'Xác minh email'],
    ['CHANGE_EMAIL', 'change-email', 'Xác nhận email mới'],
  ] as const)('turns the %s link into a button and shows the address too', (purpose, path, label) => {
    const html = String(
      identityMailHtml(site.build({ purpose, token: 'abc-123', expiresInMinutes: 1440 })),
    );
    const url = `https://feria.example/${path}?token=abc-123`;

    expect(links(html)).toEqual([url, url]);
    expect(html).toMatch(new RegExp(`<a href[^>]*>${label}</a>`));
    expect(html).toContain('hết hạn sau 24 giờ');
  });

  it('shows the reset code on its own, without a link', () => {
    const html = String(
      identityMailHtml(
        site.build({ purpose: 'RESET_PASSWORD', token: 'K7QM4TXP', expiresInMinutes: 15 }),
      ),
    );

    expect(html).toMatch(/>K7QM4TXP</);
    expect(html).toContain('Nhập mã gồm 8 ký tự này');
    expect(links(html)).toEqual([]);
  });

  it('shows the token when no site address is configured', () => {
    const html = String(
      identityMailHtml(
        new PlainTextAccountActionMessageBuilder().build({
          purpose: 'VERIFY_EMAIL',
          token: 'a'.repeat(43),
          expiresInMinutes: 15,
        }),
      ),
    );

    expect(html).toContain(`>${'a'.repeat(43)}<`);
    expect(links(html)).toEqual([]);
  });

  it('keeps the email change notice free of links', () => {
    const html = String(identityMailHtml(site.emailChangeNotice()));

    expect(html).toContain('đổi mật khẩu ngay');
    expect(links(html)).toEqual([]);
  });

  it('escapes what the text contains', () => {
    const html = String(
      identityMailHtml({ subject: '<b>x</b>', text: 'a <script>alert(1)</script>\n\nGo:\njavascript:alert(1)' }),
    );

    expect(html).not.toContain('<script>');
    expect(html).not.toContain('<b>x</b>');
    expect(links(html)).toEqual([]);
  });
});
