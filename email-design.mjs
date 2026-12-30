// One look for every Pang Lima email. Email apps ignore most CSS, so the layout
// uses tables and inline styles. No images: many inboxes block them by default.
// "node email-design.mjs" rewrites the two templates pasted into Supabase Auth.
import fs from "node:fs";
import { pathToFileURL } from "node:url";

export const escape = (s) =>
  String(s).replace(/[&<>"']/g, (c) => "&#" + c.charCodeAt(0) + ";");
const serif = "Georgia,'Times New Roman',serif",
  sans = "-apple-system,'Segoe UI',Helvetica,Arial,sans-serif";

// Every value is HTML already: escape anything that comes from the database.
export function layout({ preview, label, title, paragraphs, rows = [], button, url, link, footer }) {
  const text = (s) =>
    `<p style="margin:0 0 16px;font:16px/1.65 ${sans};color:#4a443d;">${s}</p>`;
  const row = ([k, v]) =>
    `<tr><td style="padding:12px 0;border-bottom:1px solid #ece6da;font:14px/1.4 ${sans};color:#756d62;">${k}</td>` +
    `<td align="right" style="padding:12px 0;border-bottom:1px solid #ece6da;font:bold 15px/1.4 ${sans};color:#1a1613;">${v}</td></tr>`;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light">
<title>${title}</title>
</head>
<body style="margin:0;padding:0;background:#f4f0e8;">
<div style="display:none;max-height:0;overflow:hidden;">${preview}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#f4f0e8">
<tr><td align="center" style="padding:32px 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;">
<tr><td align="center" bgcolor="#120d0c" style="padding:34px 24px 30px;border-bottom:3px solid #c79a4b;">
<div style="font:26px/1.2 ${serif};letter-spacing:7px;color:#e6bd78;">PANG&nbsp;LIMA</div>
<div style="padding-top:8px;font:11px/1.4 ${sans};letter-spacing:4px;color:#b8aa97;">TRADING&nbsp;JOURNAL</div>
</td></tr>
<tr><td bgcolor="#ffffff" style="padding:40px 32px 36px;">
<div style="margin:0 0 12px;font:bold 11px/1.4 ${sans};letter-spacing:2px;color:#94702c;">${label}</div>
<h1 style="margin:0 0 20px;font:normal 28px/1.25 ${serif};color:#1a1613;">${title}</h1>
${paragraphs.map(text).join("\n")}
${rows.length ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:8px 0 12px;border-top:1px solid #ece6da;">\n${rows.map(row).join("\n")}\n</table>` : ""}
<table role="presentation" cellpadding="0" cellspacing="0" style="margin-top:28px;"><tr><td bgcolor="#8f1220" style="border-radius:4px;">
<a href="${url}" style="display:inline-block;padding:15px 30px;font:bold 15px/1.2 ${sans};color:#ffffff;text-decoration:none;">${button}</a>
</td></tr></table>
${link ? `<p style="margin:28px 0 0;font:13px/1.6 ${sans};color:#756d62;">If the button does not work, copy this link into your browser:<br><a href="${url}" style="color:#8f1220;word-break:break-all;">${url}</a></p>` : ""}
</td></tr>
<tr><td align="center" style="padding:24px 24px 0;font:12px/1.7 ${sans};color:#756d62;">
${footer ? footer + "<br>" : ""}Pang Lima Trading Journal
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>
`;
}

const auth = { url: "{{ .ConfirmationURL }}", link: true };
export const authTemplates = {
  confirm: layout({
    ...auth,
    preview: "One step left before your application goes to your mentor.",
    label: "REGISTRATION",
    title: "Confirm your email",
    paragraphs: [
      "Thank you for applying to Pang Lima. Confirm your email address to send your application to your mentor for review.",
      "Sign in anytime after that to check your application status.",
    ],
    button: "Confirm email",
    footer: "Did not apply? You can ignore this email.",
  }),
  reset: layout({
    ...auth,
    preview: "Use this link to choose a new password.",
    label: "ACCOUNT SECURITY",
    title: "Reset your password",
    paragraphs: [
      "We received a request to reset the password for your Pang Lima account. Choose a new one using the button below.",
      "This link can be used once and expires soon.",
    ],
    button: "Choose a new password",
    footer: "Did not ask for this? Ignore this email. Your password stays the same.",
  }),
};

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  fs.mkdirSync("email-templates", { recursive: true });
  for (const [name, html] of Object.entries(authTemplates))
    fs.writeFileSync(`email-templates/${name}.html`, html);
}
