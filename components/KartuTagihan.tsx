import { Ionicons } from '@expo/vector-icons'
import { StyleSheet, Text, View } from 'react-native'
import { Font, FontSize, Radius, Spacing } from '../constants/theme'
import type { JenisTagihan } from '../lib/tagihan'
import { Theme, useStyles, useTheme } from '../lib/theme'
import IkonTagihan from './IkonTagihan'
import Card from './ui/Card'
import IconTile from './ui/IconTile'
import PressScale from './ui/PressScale'

// Satu baris berisi 4 pintasan; bila jenisnya lebih banyak, slot terakhir menjadi "Semua"
const SLOT = 4

interface Props {
  jenis: JenisTagihan[]
  onPilih: (jenisId: string) => void
  onSemua: () => void
  /** Jumlah pelanggan yang belum dibayar bulan ini; 0 = tanpa pengingat */
  belumDibayar?: number
}

/** Kartu layanan unggulan "Bayar Tagihan" */
export default function KartuTagihan({ jenis, onPilih, onSemua, belumDibayar = 0 }: Props) {
  const styles = useStyles(buatStyles)
  const { colors, pastel } = useTheme()
  const perluSemua = jenis.length > SLOT
  const tampil = perluSemua ? jenis.slice(0, SLOT - 1) : jenis

  return (
    <Card style={styles.kartu}>
      <PressScale style={styles.kepala} onPress={onSemua} accessibilityRole="button" accessibilityLabel="Semua tagihan">
        <View style={styles.kepalaTeks}>
          <Text style={styles.judul}>Bayar Tagihan</Text>
          <Text style={styles.sub}>Cek jumlahnya dulu, baru bayar</Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color={colors.primary} />
      </PressScale>

      <View style={styles.baris}>
        {tampil.map((j) => (
          <PressScale
            key={j.id}
            style={styles.item}
            onPress={() => onPilih(j.id)}
            accessibilityRole="button"
            accessibilityLabel={`Bayar tagihan ${j.label}`}
          >
            <IkonTagihan jenis={j} />
            <Text style={styles.label} numberOfLines={2}>
              {j.label}
            </Text>
          </PressScale>
        ))}
        {perluSemua ? (
          <PressScale style={styles.item} onPress={onSemua} accessibilityRole="button" accessibilityLabel="Semua tagihan">
            <IconTile ikon="apps-outline" warna="rose" size={44} />
            <Text style={styles.label}>Semua</Text>
          </PressScale>
        ) : null}
      </View>

      {belumDibayar > 0 ? (
        <PressScale
          style={styles.pengingat}
          onPress={onSemua}
          accessibilityRole="button"
          accessibilityLabel={`${belumDibayar} tagihan belum dibayar bulan ini`}
        >
          <Ionicons name="time-outline" size={18} color={pastel.butter.fg} />
          <Text style={styles.pengingatTeks}>{belumDibayar} tagihan belum dibayar bulan ini</Text>
          <Ionicons name="chevron-forward" size={16} color={pastel.butter.fg} />
        </PressScale>
      ) : null}
    </Card>
  )
}

const buatStyles = (t: Theme) => StyleSheet.create({
  kartu: { gap: Spacing.md, borderColor: t.colors.primary, borderWidth: 1.5 },
  kepala: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  kepalaTeks: { flex: 1 },
  judul: { fontFamily: Font.bold, fontSize: FontSize.lg, color: t.colors.textPrimary },
  sub: { fontFamily: Font.regular, fontSize: FontSize.xs, color: t.colors.textSecondary, marginTop: 2 },
  baris: { flexDirection: 'row' },
  pengingat: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    backgroundColor: t.pastel.butter.bg,
    borderRadius: Radius.md,
    padding: Spacing.md,
  },
  pengingatTeks: { flex: 1, fontFamily: Font.semibold, fontSize: FontSize.sm, color: t.pastel.butter.teks },
  item: { width: '25%', alignItems: 'center', gap: Spacing.xs },
  label: { fontFamily: Font.medium, fontSize: FontSize.xs, color: t.colors.textPrimary, textAlign: 'center' },
})
