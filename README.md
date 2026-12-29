# Pang Lima Trading Journal

Versi awal untuk semakan mentor dan pelajar. Gunakan data rekaan sahaja dalam demo.

## Demo Windows

Node 22.24 atau versi serasi diperlukan. Untuk salinan baharu, jalankan `npm ci` sekali. Klik start.cmd atau jalankan `npm run dev`, kemudian buka http://127.0.0.1:5182. Pelayan demo hanya untuk localhost. Jangan dedahkan melalui tunnel atau rangkaian awam. Pangkalan data PGlite dalam .demo-db-panglima disimpan pada PC dan dikecualikan daripada Git. Demo membenarkan pertukaran identiti tanpa kata laluan. Fail build produksi tidak menyediakan laluan demo.

1. Pilih Daftar. Masukkan maklumat rekaan dan pilih simulasi sahkan e-mel.
2. Pilih Admin dan tapis Menunggu kelulusan. Luluskan pelajar atau tolak dengan sebab. Peti simulasi menunjukkan rekod pemberitahuan. Akaun contoh Amir boleh digunakan melalui Pelajar.
3. Rekod trade yang sudah ditutup. Satu rekod dikira satu trade. Lot bagi setiap lapisan didarab bilangan lapisan. Gunakan rekod berasingan bagi saiz lapisan berbeza. Kadar menang termasuk trade pulang modal dalam jumlah rekod. P&L bersih dimasukkan sendiri dalam mata wang akaun.
4. No Trade Day memerlukan sebab. Ia tidak boleh digabung dengan trade pada tarikh sama. Ia tidak memutuskan tempoh tidak aktif secara lalai.
5. Admin boleh menetapkan peringatan 3 hari, amaran 4 hari dan sekatan 5 hari. Hari penuh dikira dari tarikh kelulusan atau selepas tarikh trade terakhir, termasuk Sabtu dan Ahad, mengikut Asia/Kuala_Lumpur. Log masuk sahaja tidak dikira. Semak permintaan pengecualian secara manual. Semakan berjadual memerlukan worker. Demo tidak menjalankan worker secara automatik.

## Ujian

Jalankan npm test untuk pengasingan akses, pendaftaran, sekatan dan jurnal pada Postgres sementara. npm run typecheck dan npm run build menyemak klien. Dengan pelayan demo dan Chrome dipasang, node check.mjs mencuba aliran desktop dan mobile. Ujian ini mencipta satu pelajar rekaan pada setiap larian. Jangan jalankan terhadap data sebenar.

## Database Pang Lima

Schema panglima sudah dipasang dalam projek whatsapplink. Jangan jalankan semula schema.sql atau migrasi asal. Gunakan fail ini sebagai rujukan untuk pangkalan data kosong. Lima jadual baharu hanya merujuk sesama sendiri. RLS diaktifkan dan akses API bersama ditutup. Jangan guna Supabase Auth projek bersama, jangan beri akses ke role authenticated, dan jangan dedahkan schema ini melalui Data API.

Demo tempatan memakai PGlite dan tidak menghantar data keluar. Integrasi produksi memerlukan backend yang mengesahkan identiti pelajar secara berasingan, memilih actor_id daripada sesi sah dan memanggil panglima.api melalui sambungan PostgreSQL terhad. Jangan sekali-kali menerima actor_id terus daripada klien. Login Supabase lama tidak boleh digunakan untuk projek ini. Worker belum dijadualkan. PANGLIMA_DATABASE_URL mesti merujuk kepada sambungan server khusus dengan hak minimum dalam panglima. SMTP dan penerima admin perlu disahkan dahulu. Semakan beban dan keselamatan produksi masih diperlukan.

## GitHub

Repo public [mohdhasif/panglima](https://github.com/mohdhasif/panglima) disambungkan ke projek Vercel panglima-preview-c76e032. Push ke main mencetuskan deployment automatik ke [demo Pang Lima](https://panglima-preview-c76e032.vercel.app). GitHub Actions menguji kod dan kedua-dua build secara berasingan. Vercel tidak menunggu keputusan Actions. Jangan masukkan data sebenar atau rahsia dalam repo atau demo.

## Preview Vercel

Gunakan npm run build:preview dan hidangkan folder dist-preview sahaja. Mod preview menggunakan sessionStorage dalam tab browser masing-masing. Gunakan data rekaan sahaja. Tiada e-mel sebenar, API demo atau akses Supabase. Tetapan vercel.json memilih build ini untuk Vercel. Data demo hilang apabila sesi tab tamat. npm run build kekal berasingan untuk kerja produksi. Arahan PREVIEW_URL dengan node check.mjs menguji preview dan memastikan tiada fetch/XHR semasa aliran demo.