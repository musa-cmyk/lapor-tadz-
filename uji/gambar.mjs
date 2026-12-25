// Menyusun gambar README dari potret layar hasil uji/alur.mjs. Hasil PNG diubah ke WebP oleh workflow.
import { chromium } from 'playwright-core';
import { mkdirSync, readFileSync } from 'node:fs';

const src = (n) => `data:image/png;base64,${readFileSync(`uji/hasil/${n}.png`).toString('base64')}`;
const OUT = 'uji/hasil/readme'; mkdirSync(OUT, { recursive: true });
const gaya = `<link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@500;700;800&display=swap" rel="stylesheet">
<style>*{margin:0;box-sizing:border-box}body{background:transparent;font-family:'Plus Jakarta Sans',sans-serif}
.hp{border:9px solid #0f2419;border-radius:44px;overflow:hidden;background:#fff}.hp img{display:block;width:100%}
.lap{border:9px solid #0f2419;border-radius:20px;overflow:hidden;background:#fff}.lap img{display:block;width:100%}
#b{position:relative;width:1280px;height:600px;border-radius:28px;overflow:hidden;background:#0d5c3b;color:#fff}
#b h1{font-size:76px;font-weight:800;letter-spacing:-2px;line-height:1}#b p{font-size:25px;line-height:1.5;font-weight:500;margin-top:24px;color:#dcefe4}
</style>`;
const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const p = await browser.newPage({ viewport: { width: 1400, height: 1000 }, deviceScaleFactor: 1.5 });
async function buat(nama, html, id) {
  await p.setContent(gaya + html, { waitUntil: 'networkidle' }); await p.evaluate(() => document.fonts.ready);
  await p.locator(id).screenshot({ path: `${OUT}/${nama}.png`, omitBackground: true });
}
await buat('banner', `<div id="b"><div style="position:absolute;left:64px;top:170px;width:440px"><h1>Lapor tadz!</h1>
<p>Kanal pengaduan dan aspirasi wali murid dan guru Yayasan Al Madinah.</p></div>
<div class="lap" style="position:absolute;left:640px;top:84px;width:820px"><img src="${src('dasbor')}"></div>
<div class="hp" style="position:absolute;left:540px;top:150px;width:236px"><img src="${src('status')}"></div></div>`, '#b');
for (const n of ['lapor-1', 'lapor-2', 'terkirim', 'status', 'tindak-lanjut']) await buat(n, `<div id="h" class="hp" style="width:360px"><img src="${src(n)}"></div>`, '#h');
for (const n of ['dasbor', 'rekap']) await buat(n, `<div id="l" class="lap" style="width:1100px"><img src="${src(n)}"></div>`, '#l');
await browser.close();
