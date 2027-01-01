// One look for every Panglima email, matching the dark app. Email apps ignore most
// CSS, so the layout uses tables, inline styles and a plain color behind every
// gradient. The name is also text, because many inboxes block images by default.
// "node email-design.mjs" rewrites the two templates pasted into Supabase Auth.
import fs from "node:fs";
import { pathToFileURL } from "node:url";

export const escape = (s) =>
  String(s).replace(/[&<>"']/g, (c) => "&#" + c.charCodeAt(0) + ";");
const serif = "Georgia,'Times New Roman',serif",
  sans = "'Segoe UI',-apple-system,Helvetica,Arial,sans-serif",
  // public/email-banner.jpg. Sent emails keep pointing here, so keep the file.
  banner = "https://panglima-app.pages.dev/email-banner.jpg";

// Every value is HTML already: escape anything that comes from the database.
export function layout({ preview, label, title, paragraphs, rows = [], button, url, link, footer }) {
  const text = (s) =>
    `<p style="margin:0 0 16px;font:16px/1.65 ${sans};color:#d6ced1;">${s}</p>`;
  const row = ([k, v]) =>
    `<tr><td style="padding:13px 16px;border-bottom:1px solid #35272c;font:14px/1.4 ${sans};color:#aca4a8;">${k}</td>` +
    `<td align="right" style="padding:13px 16px;border-bottom:1px solid #35272c;font:bold 15px/1.4 ${sans};color:#fffafa;">${v}</td></tr>`;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="dark">
<meta name="supported-color-schemes" content="dark">
<title>${title}</title>
</head>
<body style="margin:0;padding:0;background:#090708;">
<div style="display:none;max-height:0;overflow:hidden;">${preview}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#090708">
<tr><td align="center" style="padding:28px 12px 36px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#151113" style="max-width:560px;border:1px solid #6b1a22;border-radius:14px;border-collapse:separate;overflow:hidden;">
<tr><td bgcolor="#1a0508" style="border-radius:13px 13px 0 0;font-size:0;line-height:0;">
<img src="${banner}" width="560" alt="" style="display:block;width:100%;height:auto;border:0;border-radius:13px 13px 0 0;">
</td></tr>
<tr><td align="center" bgcolor="#120a0c" style="padding:20px 20px 18px;border-top:2px solid #cf2532;border-bottom:1px solid #452225;">
<div style="font:bold 26px/1.2 ${serif};letter-spacing:5px;color:#f6c461;">PANGLIMA</div>
<div style="padding-top:6px;font:11px/1.4 ${sans};letter-spacing:4px;color:#c2babe;">TRADING&nbsp;JOURNAL</div>
</td></tr>
<tr><td style="padding:34px 28px 36px;">
<div style="margin:0 0 10px;font:bold 11px/1.4 ${sans};letter-spacing:2px;color:#ff6b75;">${label}</div>
<h1 style="margin:0 0 18px;font:bold 27px/1.25 ${sans};color:#fffafa;">${title}</h1>
${paragraphs.map(text).join("\n")}
${rows.length ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#0e0b0d" style="margin:8px 0 12px;border:1px solid #35272c;border-bottom:0;border-radius:10px;border-collapse:separate;">\n${rows.map(row).join("\n")}\n</table>` : ""}
<table role="presentation" cellpadding="0" cellspacing="0" style="margin-top:26px;"><tr><td bgcolor="#b81c29" style="border-radius:9px;background-image:linear-gradient(125deg,#cf2532,#941421);">
<a href="${url}" style="display:inline-block;padding:15px 30px;border:1px solid #e73944;border-radius:9px;font:bold 16px/1.2 ${sans};color:#ffffff;text-decoration:none;">${button}</a>
</td></tr></table>
${link ? `<p style="margin:28px 0 0;padding-top:20px;border-top:1px solid #35272c;font:13px/1.6 ${sans};color:#aca4a8;">If the button does not work, copy this link into your browser:<br><a href="${url}" style="color:#f6c461;word-break:break-all;">${url}</a></p>` : ""}
</td></tr>
</table>
<div style="max-width:560px;padding:22px 20px 0;font:12px/1.7 ${sans};color:#aca4a8;">
${footer ? footer + "<br>" : ""}Panglima Trading Journal
</div>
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
      "Thank you for applying to Panglima. Confirm your email address to send your application to your mentor for review.",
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
      "We received a request to reset the password for your Panglima account. Choose a new one using the button below.",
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
