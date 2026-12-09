// Membuat halaman web statis (Kebijakan Privasi, Syarat Layanan, Hapus Akun) dari teks di constants/kebijakan.ts.
// Jalankan:  node scripts/buat-halaman-web.mjs   -> hasil di halaman-web/
// Unggah isi folder halaman-web/ ke hosting statis (mis. Cloudflare Pages "unggah langsung" atau GitHub Pages).
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const akar = join(dirname(fileURLToPath(import.meta.url)), '..')
const k = await import(pathToFileURL(join(akar, 'constants', 'kebijakan.ts')).href)

const esc = (t) =>
  String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

const CSS = `
:root{--merah:#E5203A;--teks:#2a1f22;--abu:#6b5d61;--latar:#fff7f7}
*{box-sizing:border-box}
body{margin:0;font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:var(--teks);background:var(--latar);line-height:1.65}
header{background:var(--merah);color:#fff;padding:18px 20px}
header b{font-size:18px;letter-spacing:.3px}
main{max-width:720px;margin:0 auto;padding:24px 20px 56px}
h1{font-size:26px;margin:8px 0 4px}
h2{font-size:17px;margin:28px 0 6px}
p{margin:6px 0;color:var(--abu)}
.tgl{font-size:13px;color:#9a8a8f}
ul,ol{margin:6px 0 6px 20px;padding:0;color:var(--abu)}
li{margin:5px 0}
nav{margin-top:36px;padding-top:16px;border-top:1px solid #ecd9dc;font-size:14px}
nav a{color:var(--merah);margin-right:16px;text-decoration:none;font-weight:600}
footer{font-size:13px;color:#9a8a8f;margin-top:28px}
`

const NAV = `<nav><a href="kebijakan-privasi.html">Kebijakan Privasi</a><a href="syarat-layanan.html">Syarat Layanan</a><a href="hapus-akun.html">Hapus Akun</a></nav>`

function halaman(d) {
  const bagian = d.bagian
    .map((b) => {
      const isi = (b.isi ?? []).map((p) => `<p>${esc(p)}</p>`).join('')
      // Hanya langkah-langkah yang bernomor
      const tag = d.kunci === 'hapus-akun' && b.judul.startsWith('Cara 1') ? 'ol' : 'ul'
      const butir = b.butir?.length ? `<${tag}>${b.butir.map((t) => `<li>${esc(t)}</li>`).join('')}</${tag}>` : ''
      return `<h2>${esc(b.judul)}</h2>${isi}${butir}`
    })
    .join('')
  return `<!doctype html>
<html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(d.judul)} | ${esc(k.NAMA_LAYANAN)}</title><style>${CSS}</style></head>
<body><header><b>${esc(k.NAMA_LAYANAN)}</b></header>
<main><h1>${esc(d.judul)}</h1><div class="tgl">Berlaku sejak ${esc(k.TANGGAL_BERLAKU)}</div>
<p>${esc(d.pengantar)}</p>${bagian}${NAV}
<footer>${esc(k.NAMA_LAYANAN)} · dikelola oleh ${esc(k.PENGELOLA)} · ${esc(k.EMAIL_KONTAK)}</footer></main></body></html>`
}

const keluar = join(akar, 'halaman-web')
mkdirSync(keluar, { recursive: true })
const berkas = [
  ['kebijakan-privasi.html', k.KEBIJAKAN_PRIVASI],
  ['syarat-layanan.html', k.SYARAT_LAYANAN],
  ['hapus-akun.html', k.HAPUS_AKUN_WEB],
]
for (const [nama, dok] of berkas) writeFileSync(join(keluar, nama), halaman(dok), 'utf8')
// Halaman awal sederhana supaya alamat dasar situs tidak kosong
writeFileSync(
  join(keluar, 'index.html'),
  `<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(k.NAMA_LAYANAN)}</title><style>${CSS}</style></head><body><header><b>${esc(k.NAMA_LAYANAN)}</b></header><main><h1>${esc(k.NAMA_LAYANAN)}</h1><p>Dikelola oleh ${esc(k.PENGELOLA)}.</p>${NAV}</main></body></html>`,
  'utf8',
)
console.log('Dibuat di', keluar, ':', ['index.html', ...berkas.map((b) => b[0])].join(', '))
