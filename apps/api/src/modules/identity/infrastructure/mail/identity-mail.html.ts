import { html, type SafeHtml } from '@nestjs/mail';

// Several mail clients ignore <style> and SVG, hence the tables, inline styles and text logo.
const FONT = "font-family:'Segoe UI',Roboto,Helvetica,Arial,sans-serif;";
const LINK = /^(.+):\n(https?:\/\/\S+)$/;
const CODE = /^(OTP|Mã xác nhận): (\S+)(?:\n(.+))?$/;

const paragraph = (text: string) =>
  html`<p style="margin:0 0 16px;font-size:16px;line-height:26px;color:#3f3f46;">${text}</p>`;

function button(label: string, url: string): SafeHtml {
  return html`<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 24px;"><tr>
<td bgcolor="#d73211" style="border-radius:8px;"><a href="${url}" style="display:inline-block;padding:14px 28px;font-size:16px;line-height:20px;font-weight:600;color:#ffffff;text-decoration:none;">${label}</a></td>
</tr></table>
<p style="margin:0 0 24px;font-size:13px;line-height:20px;color:#71717a;">Nút không bấm được? Mở đường dẫn này:<br><a href="${url}" style="color:#b02a0e;word-break:break-all;">${url}</a></p>`;
}

function code(label: string, value: string, hint?: string): SafeHtml {
  const size =
    value.length > 12
      ? 'font-size:15px;line-height:24px;'
      : 'font-size:32px;line-height:40px;letter-spacing:6px;';
  return html`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 16px;"><tr>
<td align="center" bgcolor="#fff1ee" style="padding:20px 16px;border-radius:8px;">
<div style="margin:0 0 6px;font-size:13px;line-height:20px;color:#71717a;">${label === 'OTP' ? 'Mã của bạn' : label}</div>
<div style="font-family:Consolas,Menlo,monospace;font-weight:700;color:#b02a0e;word-break:break-all;${size}">${value}</div>
</td></tr></table>
${hint && paragraph(hint)}`;
}

function block(text: string): SafeHtml {
  const link = LINK.exec(text);
  if (link) return button(link[1], link[2]);
  const secret = CODE.exec(text);
  if (secret) return code(secret[1], secret[2], secret[3]);
  return paragraph(text);
}

/** Only the text is stored, so the HTML part is laid out from it when the mail is sent. */
export function identityMailHtml({ subject, text }: { subject: string; text: string }): SafeHtml {
  return html`<!doctype html>
<html lang="vi">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${subject}</title>
</head>
<body style="margin:0;padding:0;background:#f4f4f5;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#f4f4f5"><tr>
<td align="center" style="padding:32px 16px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;">
<tr><td bgcolor="#d73211" style="padding:20px 32px;border-radius:12px 12px 0 0;border-bottom:4px solid #ffb52e;${FONT}font-size:24px;line-height:32px;font-weight:700;color:#ffffff;">Feria</td></tr>
<tr><td bgcolor="#ffffff" style="padding:32px 32px 16px;border-radius:0 0 12px 12px;${FONT}">
<h1 style="margin:0 0 16px;font-size:22px;line-height:30px;font-weight:700;color:#18181b;">${subject}</h1>
${text.split('\n\n').map(block)}
</td></tr>
<tr><td align="center" style="padding:20px 32px;${FONT}font-size:12px;line-height:18px;color:#71717a;">Email tự động từ Feria, sàn thương mại điện tử nhiều người bán.<br>Vui lòng không trả lời email này.</td></tr>
</table>
</td></tr></table>
</body>
</html>`;
}
