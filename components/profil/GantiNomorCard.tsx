import { useEffect, useState } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import Button from '../ui/Button'
import Card from '../ui/Card'
import Input from '../ui/Input'
import { FontSize, Radius, Spacing, Font } from '../../constants/theme'
import { formatNomorWaDisplay, normalizeNomorWa } from '../../lib/auth-utils'
import { Alert } from '../../lib/dialog'
import { panggilFungsi } from '../../lib/functions'
import { Theme, useStyles } from '../../lib/theme'

type Props = {
  nomorSekarang: string | null
  onSelesai: () => void
  onBatal: () => void
}

/** Ganti nomor WhatsApp dua langkah: nomor baru -> kode OTP yang dikirim ke nomor baru (Edge Function ganti-nomor). */
export default function GantiNomorCard({ nomorSekarang, onSelesai, onBatal }: Props) {
  const styles = useStyles(buatStyles)
  const [tahap, setTahap] = useState<'nomor' | 'otp'>('nomor')
  const [nomor, setNomor] = useState('')
  const [otp, setOtp] = useState('')
  const [memuat, setMemuat] = useState(false)
  const [pesanError, setPesanError] = useState('')
  const [jeda, setJeda] = useState(0)

  useEffect(() => {
    if (jeda <= 0) return
    const timer = setTimeout(() => setJeda((j) => j - 1), 1000)
    return () => clearTimeout(timer)
  }, [jeda])

  const nomorNormal = normalizeNomorWa(nomor.trim())

  const kirimKode = async (): Promise<boolean> => {
    setPesanError('')
    if (!nomorNormal || nomorNormal.length < 10) {
      setPesanError('Nomor WhatsApp tidak valid')
      return false
    }
    if (nomorNormal === nomorSekarang) {
      setPesanError('Nomor baru sama dengan nomor sekarang')
      return false
    }
    setMemuat(true)
    try {
      const { error } = await panggilFungsi('ganti-nomor', { aksi: 'kirim', nomor_wa: nomorNormal })
      if (error) {
        setPesanError(error)
        return false
      }
      setJeda(60)
      return true
    } finally {
      setMemuat(false)
    }
  }

  const handleKirim = async () => {
    if (await kirimKode()) {
      setOtp('')
      setTahap('otp')
    }
  }

  const handleVerifikasi = async () => {
    setPesanError('')
    if (!/^\d{6}$/.test(otp)) {
      setPesanError('Masukkan 6 digit kode verifikasi')
      return
    }
    setMemuat(true)
    try {
      const { error } = await panggilFungsi('ganti-nomor', { aksi: 'verifikasi', nomor_wa: nomorNormal, otp })
      if (error) {
        setPesanError(error)
        return
      }
      Alert.alert(
        'Berhasil',
        `Nomor WhatsApp diganti menjadi ${formatNomorWaDisplay(nomorNormal)}. Mulai sekarang masuk memakai nomor ini.`,
      )
      onSelesai()
    } finally {
      setMemuat(false)
    }
  }

  return (
    <Card style={styles.kartu}>
      <Text style={styles.judul}>Ganti Nomor WhatsApp</Text>

      {pesanError ? (
        <View style={styles.errorBox}>
          <Text style={styles.errorTeks}>{pesanError}</Text>
        </View>
      ) : null}

      {tahap === 'nomor' ? (
        <>
          <Text style={styles.info}>
            Kode verifikasi akan dikirim ke nomor baru. Nomor ini juga dipakai untuk masuk ke aplikasi.
          </Text>
          <Input
            label="Nomor WhatsApp Baru"
            ikon="logo-whatsapp"
            value={nomor}
            onChangeText={setNomor}
            placeholder="Contoh: 081234567890"
            keyboardType="phone-pad"
            editable={!memuat}
          />
          <View style={styles.aksi}>
            <Button label="Batal" variant="outline" onPress={onBatal} disabled={memuat} style={styles.tombol} />
            <Button label="Kirim Kode" onPress={handleKirim} loading={memuat} style={styles.tombol} />
          </View>
        </>
      ) : (
        <>
          <Text style={styles.info}>
            Kami mengirim kode 6 digit ke WhatsApp {formatNomorWaDisplay(nomorNormal)}. Kode berlaku 5 menit.
          </Text>
          <Input
            label="Kode Verifikasi"
            ikon="shield-checkmark-outline"
            value={otp}
            onChangeText={(v) => setOtp(v.replace(/\D/g, '').slice(0, 6))}
            placeholder="6 digit kode"
            keyboardType="number-pad"
            maxLength={6}
            editable={!memuat}
          />
          <Button label="Verifikasi & Ganti" onPress={handleVerifikasi} loading={memuat} />
          <Pressable
            onPress={() => { if (jeda <= 0 && !memuat) kirimKode() }}
            disabled={jeda > 0 || memuat}
            accessibilityRole="button"
            style={styles.link}
          >
            <Text style={[styles.linkTeks, (jeda > 0 || memuat) && styles.mati]}>
              {jeda > 0 ? `Kirim ulang kode (${jeda} dtk)` : 'Kirim ulang kode'}
            </Text>
          </Pressable>
          <Pressable
            onPress={() => { setTahap('nomor'); setPesanError('') }}
            disabled={memuat}
            accessibilityRole="button"
            style={styles.link}
          >
            <Text style={styles.linkSorot}>Ubah nomor</Text>
          </Pressable>
        </>
      )}
    </Card>
  )
}

const buatStyles = (t: Theme) => StyleSheet.create({
  kartu: { gap: Spacing.lg },
  judul: { fontSize: FontSize.lg, fontFamily: Font.bold, color: t.colors.textPrimary },
  info: { fontFamily: Font.regular, fontSize: FontSize.sm, color: t.colors.textSecondary },
  errorBox: { backgroundColor: t.pastel.rose.bg, borderRadius: Radius.md, padding: Spacing.md },
  errorTeks: { color: t.pastel.rose.teks, fontSize: FontSize.sm, fontFamily: Font.semibold, textAlign: 'center' },
  aksi: { flexDirection: 'row', gap: Spacing.md },
  tombol: { flex: 1 },
  link: { alignItems: 'center', paddingVertical: Spacing.xs },
  linkTeks: { fontFamily: Font.regular, fontSize: FontSize.sm, color: t.colors.textSecondary },
  linkSorot: { fontFamily: Font.bold, fontSize: FontSize.sm, color: t.colors.accent },
  mati: { opacity: 0.5 },
})
