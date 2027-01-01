import { language, t } from "./i18n";
import { Working } from "./progress";
import React, { useState as S } from "react";

// Changes the password of the signed-in user. "change" checks the current one.
export function PasswordForm({ change }: any) {
  const [busy, setBusy] = S(false),
    [note, tell] = S("");
  async function submit(e: any) {
    e.preventDefault();
    const form = e.currentTarget;
    const x: any = Object.fromEntries(new FormData(form));
    if (x.next !== x.again) return tell("Passwords do not match.");
    if (x.next === x.current) return tell("Choose a different password.");
    setBusy(true);
    tell("");
    try {
      await change(x.current, x.next);
      form.reset();
      tell("Password changed.");
    } catch (err: any) {
      tell(
        /invalid login credentials/i.test(err?.message)
          ? "Current password is wrong."
          : /weak|characters|pwned/i.test(err?.message)
            ? "Choose a longer or less common password."
            : "Could not change the password. Try again.",
      );
    } finally {
      setBusy(false);
    }
  }
  const input = (name: string, label: string, autoComplete: string) => (
    <label>
      {t(label)}
      <input
        name={name}
        type="password"
        required
        minLength={name === "current" ? undefined : 8}
        autoComplete={autoComplete}
      />
    </label>
  );
  return (
    <form className="password-form" onSubmit={submit}>
      {input("current", "Current password", "current-password")}
      {input("next", "New password", "new-password")}
      {input("again", "Confirm new password", "new-password")}
      <button className="primary cta" disabled={busy}>
        <Working on={busy} text="Saving…">
          {t("Change password")}
        </Working>
      </button>
      <p role="status">{t(note)}</p>
    </form>
  );
}

const english = [
  [
    "What we collect",
    "Your name, username, email, phone number, state, broker, currency and how you found us. Also what you add later: trades, withdrawals, notes, MT5 account ID and settings. If you allow notifications, we store the address of that browser.",
  ],
  [
    "Why",
    "To review your application, run your journal and contests, send account notices and reports, and suspend inactive accounts. We do not sell your data or place trades for you.",
  ],
  [
    "Who can see it",
    "Your mentor can see your profile and journal. Other students can see only your username and contest results. Our hosting, database, email and browser notification providers process data for us. Data may be stored outside Malaysia.",
  ],
  [
    "Your choices",
    "You can edit your name, broker and MT5 account ID, and turn off optional emails, in Settings. All registration details except the referral are required for us to review your application. To see, correct or delete your data, contact your mentor. Deleting your account also deletes your journal; a limited record of account actions may be kept.",
  ],
];
const malay = [
  [
    "Data yang kami kumpul",
    "Nama, nama pengguna, emel, nombor telefon, negeri, broker, mata wang dan cara anda mengenali kami. Termasuk juga maklumat yang anda tambah kemudian: dagangan, pengeluaran, nota, ID akaun MT5 dan tetapan. Jika anda benarkan notifikasi, kami simpan alamat pelayar tersebut.",
  ],
  [
    "Tujuan",
    "Untuk menyemak permohonan, mengendalikan jurnal dan pertandingan, menghantar notis akaun dan laporan, serta menggantung akaun yang tidak aktif. Kami tidak menjual data anda atau membuat dagangan bagi pihak anda.",
  ],
  [
    "Siapa boleh melihatnya",
    "Mentor anda boleh melihat profil dan jurnal anda. Pelajar lain hanya boleh melihat nama pengguna dan keputusan pertandingan anda. Penyedia hosting, pangkalan data, emel dan notifikasi pelayar memproses data bagi pihak kami. Data mungkin disimpan di luar Malaysia.",
  ],
  [
    "Pilihan anda",
    "Anda boleh mengubah nama, broker dan ID akaun MT5, serta mematikan emel pilihan, dalam Tetapan. Semua butiran pendaftaran kecuali referral diperlukan untuk kami menyemak permohonan. Untuk melihat, membetulkan atau memadam data, hubungi mentor anda. Memadam akaun turut memadam jurnal anda; rekod terhad tentang tindakan akaun mungkin disimpan.",
  ],
];
export function PrivacyNotice() {
  const [open, show] = S(false),
    [ms, setMs] = S(language() === "ms");
  return (
    <>
      <button type="button" className="privacy-link" onClick={() => {
          setMs(language() === "ms");
          show(true);
        }}>
        {t("Privacy notice")}
      </button>
      {open && (
        <div className="popup-backdrop" onClick={() => show(false)}>
          <section
            className="popup privacy"
            role="dialog"
            aria-modal="true"
            aria-labelledby="privacy-title"
            lang={ms ? "ms" : "en"}
            onClick={(e) => e.stopPropagation()}
          >
            <h2 id="privacy-title">{ms ? "Notis privasi" : "Privacy notice"}</h2>
            {(ms ? malay : english).map(([title, text]) => (
              <React.Fragment key={title}>
                <h3>{title}</h3>
                <p>{text}</p>
              </React.Fragment>
            ))}
            <div className="privacy-actions">
              <button type="button" onClick={() => setMs(!ms)}>
                {ms ? "English" : "Bahasa Melayu"}
              </button>
              <button type="button" className="primary" autoFocus onClick={() => show(false)}>
                {ms ? "Tutup" : "Close"}
              </button>
            </div>
          </section>
        </div>
      )}
    </>
  );
}
