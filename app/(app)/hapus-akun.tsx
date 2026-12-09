import { Ionicons } from '@expo/vector-icons'
import { useRouter } from 'expo-router'
import { useState } from 'react'
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native'
import Button from '../../components/ui/Button'
import Card from '../../components/ui/Card'
import Input from '../../components/ui/Input'
import ResultSheet from '../../components/ui/ResultSheet'
import { Font, FontSize, Radius, Spacing } from '../../constants/theme'
import { formatRupiah } from '../../lib/format'
import { panggilFungsi } from '../../lib/functions'
import { supabase } from '../../lib/supabase'
import { Theme, useStyles, useTheme } from '../../lib/theme'
import { useJarakBawah } from '../../lib/useJarakBawah'

type Hasil = { tipe: 'syarat'; pesan: string } | { tipe: 'selesai' }

const AKAN_DIHAPUS = [
  'Nama, nomor WhatsApp, dan foto profil',
  'PIN transaksi, notifikasi, dan hasil cek tagihan',
  'Kode referral milikmu',
]

const TETAP_DISIMPAN = [
  'Riwayat transaksi disimpan tanpa identitasmu, sebagai catatan pembukuan.',
]

export default function HapusAkunScreen() {
  const styles = useStyles(buatStyles)
  const { pastel } = useTheme()
  const jarakBawah = useJarakBawah(40)
  const router = useRouter()

  const [password, setPassword] = useState('')
  const [konfirmasiTampil, setKonfirmasiTampil] = useState(false)
  const [menghapus, setMenghapus] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')
  const [hasil, setHasil] = useState<Hasil | null>(null)

  const mintaKonfirmasi = () => {
    setErrorMessage('')
    if (!password) {
      setErrorMessage('Masukkan password untuk melanjutkan')
      return
    }
    setKonfirmasiTampil(true)
  }

  const hapus = async () => {
    setKonfirmasiTampil(false)
    setMenghapus(true)
    const respons = await panggilFungsi('hapus-akun', { password })
    setMenghapus(false)

    if (respons.error) {
      if (respons.kode === 'PASSWORD_SALAH') {
        setErrorMessage('Password salah')
      } else if (respons.kode && respons.kode !== 'JARINGAN') {
        setHasil({ tipe: 'syarat', pesan: respons.error })
      } else {
        setErrorMessage(respons.error)
      }
      return
    }

    setPassword('')
    setHasil({ tipe: 'selesai' })
  }

  // Sesi lokal dibersihkan; navigasi ke Login dilakukan penjaga di app/_layout.tsx
  const selesai = async () => {
    setHasil(null)
    await supabase.auth.signOut({ scope: 'local' })
    router.replace('/(auth)/login')
  }

  return (
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        contentContainerStyle={[styles.isi, { paddingBottom: jarakBawah }]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <Card style={styles.peringatan}>
          <View style={[styles.ikon, { backgroundColor: pastel.rose.bg }]}>
            <Ionicons name="warning-outline" size={26} color={pastel.rose.fg} />
          </View>
          <Text style={styles.judul}>Hapus akun AdePulsa</Text>
          <Text style={styles.teks}>
            Penghapusan tidak bisa dibatalkan. Kamu tidak akan bisa masuk lagi dengan akun ini, tetapi nomor WhatsApp
            yang sama bisa dipakai mendaftar akun baru.
          </Text>
        </Card>

        <Card style={styles.daftar}>
          <Text style={styles.subjudul}>Yang dihapus</Text>
          {AKAN_DIHAPUS.map((t) => (
            <Baris key={t} teks={t} ikon="close-circle-outline" warna={pastel.rose.fg} />
          ))}
          <Text style={[styles.subjudul, styles.jarak]}>Yang tetap disimpan</Text>
          {TETAP_DISIMPAN.map((t) => (
            <Baris key={t} teks={t} ikon="document-text-outline" warna={pastel.sky.fg} />
          ))}
        </Card>

        <Card style={styles.daftar}>
          <Text style={styles.subjudul}>Syarat sebelum menghapus</Text>
          <Baris teks={`Saldo harus ${formatRupiah(0)}`} ikon="wallet-outline" warna={pastel.butter.fg} />
          <Baris teks="Tidak ada transaksi yang masih berjalan" ikon="time-outline" warna={pastel.butter.fg} />
          <Baris teks="Bonus referral sudah selesai diklaim" ikon="gift-outline" warna={pastel.butter.fg} />
        </Card>

        <Card style={styles.form}>
          <Input
            label="Password"
            ikon="lock-closed-outline"
            value={password}
            onChangeText={setPassword}
            placeholder="Masukkan password untuk konfirmasi"
            kataSandi
            autoCapitalize="none"
            editable={!menghapus}
            error={errorMessage || undefined}
          />
          <Button label="Hapus Akun Saya" icon="trash-outline" variant="danger" onPress={mintaKonfirmasi} loading={menghapus} />
        </Card>
      </ScrollView>

      <ResultSheet
        visible={konfirmasiTampil}
        ikon="alert-circle-outline"
        warna="rose"
        judul="Hapus akun sekarang?"
        pesan="Data pribadimu akan dihapus dan akun tidak bisa dipulihkan."
        aksi={{ label: 'Ya, Hapus Akun', onPress: hapus }}
        aksiKedua={{ label: 'Batal', onPress: () => setKonfirmasiTampil(false) }}
        onTutup={() => setKonfirmasiTampil(false)}
      />

      <ResultSheet
        visible={hasil?.tipe === 'syarat'}
        ikon="information-circle-outline"
        warna="butter"
        judul="Belum bisa dihapus"
        pesan={hasil?.tipe === 'syarat' ? hasil.pesan : undefined}
        aksi={{ label: 'Mengerti', onPress: () => setHasil(null) }}
        onTutup={() => setHasil(null)}
      />

      <ResultSheet
        visible={hasil?.tipe === 'selesai'}
        ikon="checkmark-circle-outline"
        warna="mint"
        judul="Akun sudah dihapus"
        pesan="Terima kasih sudah memakai AdePulsa."
        aksi={{ label: 'Selesai', onPress: selesai }}
        onTutup={selesai}
      />
    </KeyboardAvoidingView>
  )
}

function Baris({ teks, ikon, warna }: { teks: string; ikon: keyof typeof Ionicons.glyphMap; warna: string }) {
  const styles = useStyles(buatStyles)
  return (
    <View style={styles.baris}>
      <Ionicons name={ikon} size={18} color={warna} />
      <Text style={styles.barisTeks}>{teks}</Text>
    </View>
  )
}

const buatStyles = (t: Theme) => StyleSheet.create({
  flex: { flex: 1, backgroundColor: t.colors.background },
  isi: { padding: Spacing.xl, gap: Spacing.lg },
  peringatan: { alignItems: 'center', gap: Spacing.sm },
  ikon: { width: 52, height: 52, borderRadius: Radius.full, alignItems: 'center', justifyContent: 'center' },
  judul: { fontSize: FontSize.lg, fontFamily: Font.bold, color: t.colors.textPrimary, textAlign: 'center' },
  teks: { fontSize: FontSize.md, fontFamily: Font.regular, color: t.colors.textSecondary, textAlign: 'center', lineHeight: 21 },
  daftar: { gap: Spacing.sm },
  subjudul: { fontSize: FontSize.sm, fontFamily: Font.semibold, color: t.colors.textSecondary },
  jarak: { marginTop: Spacing.sm },
  baris: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.sm },
  barisTeks: { flex: 1, fontSize: FontSize.md, fontFamily: Font.regular, color: t.colors.textPrimary, lineHeight: 21 },
  form: { gap: Spacing.lg },
})
