"""Buat poster Bayar Tagihan (PNG) dengan Microsoft Edge headless.

Jalankan dari folder proyek:  python marketing/buat_poster.py
Daftar layanan di bawah harus sama dengan jenis tagihan yang aktif di katalog.
"""
import pathlib
import subprocess
import tempfile
import time

FOLDER = pathlib.Path(__file__).resolve().parent
FONT = FOLDER.parent / 'node_modules' / '@expo-google-fonts' / 'poppins'
EDGE = r'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe'

IKON = {
    'listrik': '<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>',
    'bpjs': '<path d="M12 21C7 17.5 3 14 3 9.5A4.5 4.5 0 0 1 12 7a4.5 4.5 0 0 1 9 2.5c0 4.5-4 8-9 11.5z"/><path d="M12 10v6M9 13h6"/>',
    'internet': '<path d="M2 9a15 15 0 0 1 20 0M5 13a10 10 0 0 1 14 0M8.500 16.500a5 5 0 0 1 7 0"/><path d="M12 20h.01"/>',
    'pascabayar': '<rect x="6" y="2" width="12" height="20" rx="3"/><path d="M10 18h4"/>',
    'tv': '<rect x="2" y="6" width="20" height="14" rx="3"/><path d="m8 2 4 4 4-4"/>',
    'cicilan': '<rect x="2" y="5" width="20" height="14" rx="3"/><path d="M2 10h20M6 15h5"/>',
    'gas': '<path d="M12 22c4 0 7-2.700 7-6.500 0-4.500-4-6.500-4-11.500-3 1.500-4.500 4-4.500 6.500C9 9.500 8.500 8 8.500 7 6.500 9 5 12 5 15.500 5 19.300 8 22 12 22z"/>',
}

LAYANAN = [
    ('listrik', 'Listrik PLN'),
    ('bpjs', 'BPJS'),
    ('internet', 'Telkom &amp; Speedy'),
    ('pascabayar', 'Halo'),
    ('tv', 'TV Kabel'),
    ('cicilan', 'Cicilan'),
    ('gas', 'Gas'),
]


def ubin(ikon, label):
    return (f'<div class="ubin"><svg viewBox="0 0 24 24" fill="none" stroke="#C8102E" stroke-width="1.8" '
            f'stroke-linecap="round" stroke-linejoin="round">{IKON[ikon]}</svg><span>{label}</span></div>')


def huruf(berkas, tebal):
    sumber = next(FONT.rglob(berkas)).as_uri()
    return f"@font-face{{font-family:P;font-weight:{tebal};src:url('{sumber}')}}"


DASAR = ''.join([
    huruf('Poppins_400Regular.ttf', 400),
    huruf('Poppins_600SemiBold.ttf', 600),
    huruf('Poppins_700Bold.ttf', 700),
]) + """
*{margin:0;padding:0;box-sizing:border-box}
body{font-family:P;color:#fff;overflow:hidden;position:relative;
  background:linear-gradient(150deg,#E8364B 0%,#B3122A 48%,#6E0A1C 100%)}
.lingkar{position:absolute;border-radius:50%;background:rgba(255,255,255,.07)}
.merek{display:inline-block;background:#fff;color:#1c1c1c;border-radius:99px;font-weight:700}
.merek b{color:#C8102E}
h1{font-weight:700;line-height:1.08;letter-spacing:-1px}
h1 em{font-style:normal;color:#FFB9C2}
p{font-weight:400;color:#FFE3E5}
.ubin{background:#FFF7F7;border-radius:30px;display:flex;flex-direction:column;align-items:center;
  justify-content:center;color:#3a0a12;font-weight:600;text-align:center;line-height:1.2;
  box-shadow:0 16px 34px rgba(60,0,12,.32)}
"""

TEGAK = """
body{width:1080px;height:1350px;padding:76px}
.merek{font-size:34px;padding:12px 34px}
h1{font-size:112px;margin-top:40px}
p{font-size:38px;margin-top:24px}
.grid{display:flex;flex-wrap:wrap;justify-content:center;gap:24px;margin-top:62px}
.ubin{width:214px;height:206px;gap:14px;font-size:28px;padding:0 10px}
.ubin svg{width:82px;height:82px}
.bawah{position:absolute;left:76px;right:76px;bottom:62px;text-align:center;font-weight:600;font-size:34px;
  border-top:2px solid rgba(255,255,255,.25);padding-top:32px}
"""

LEBAR = """
body{width:1600px;height:900px;padding:78px}
.merek{font-size:32px;padding:10px 32px}
.kiri{width:660px}
h1{font-size:104px;margin-top:62px}
p{font-size:36px;margin-top:30px}
.grid{position:absolute;right:60px;top:78px;width:804px;height:744px;display:flex;flex-wrap:wrap;
  align-content:center;justify-content:center;gap:24px}
.ubin{width:183px;height:228px;gap:14px;font-size:26px;padding:0 8px}
.ubin svg{width:84px;height:84px}
"""


def halaman(gaya, isi):
    return f'<!doctype html><meta charset="utf-8"><style>{DASAR}{gaya}</style><body>{isi}</body>'


def buat():
    grid = f'<div class="grid">{"".join(ubin(i, l) for i, l in LAYANAN)}</div>'
    kepala = ('<div class="merek"><b>Ade</b> Pulsa</div>'
              '<h1>Bayar<br>tagihan<br><em>di sini saja</em></h1>')
    lingkar = ('<div class="lingkar" style="width:640px;height:640px;right:-220px;top:-240px"></div>'
               '<div class="lingkar" style="width:460px;height:460px;left:-200px;bottom:-180px"></div>')

    tegak = (lingkar + '<div class="merek"><b>Ade</b> Pulsa</div>'
             '<h1>Bayar tagihan<br><em>di sini saja</em></h1>'
             '<p>Cek jumlahnya dulu, baru bayar.</p>' + grid +
             '<div class="bawah">Dibayar langsung dari saldo AdePulsa</div>')
    lebar = lingkar + f'<div class="kiri">{kepala}<p>Cek jumlahnya dulu, baru bayar.</p></div>' + grid

    for nama, gaya, isi, w, h in [
        ('poster-tagihan-popup-1080x1350', TEGAK, tegak, 1080, 1350),
        ('poster-tagihan-banner-1600x900', LEBAR, lebar, 1600, 900),
    ]:
        with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as sementara:
            html = pathlib.Path(sementara) / 'poster.html'
            html.write_text(halaman(gaya, isi), encoding='utf-8')
            hasil = FOLDER / (nama + '.png')
            hasil.unlink(missing_ok=True)
            subprocess.run([
                EDGE, '--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1',
                '--allow-file-access-from-files', f'--user-data-dir={sementara}/profil',
                f'--window-size={w},{h}', f'--screenshot={hasil}', html.as_uri(),
            ], check=True, capture_output=True)
            tunggu(hasil)
        print('dibuat:', nama + '.png')


def tunggu(berkas, detik=30):
    """Edge bisa kembali sebelum selesai menulis gambar."""
    batas = time.time() + detik
    while not (berkas.exists() and berkas.stat().st_size > 0):
        if time.time() > batas:
            raise SystemExit(f'Gagal membuat {berkas.name}')
        time.sleep(0.5)
    time.sleep(1)


if __name__ == '__main__':
    buat()
