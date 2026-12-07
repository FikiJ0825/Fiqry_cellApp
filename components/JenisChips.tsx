import { ScrollView, StyleSheet, Text } from 'react-native'
import { Font, FontSize, Radius, Spacing } from '../constants/theme'
import { s } from '../lib/skala'
import { Theme, useStyles } from '../lib/theme'
import PressScale from './ui/PressScale'

export interface PilihanJenis {
  id: string
  label: string
  jumlah: number
}

interface Props {
  pilihan: PilihanJenis[]
  terpilih: string
  onPilih: (id: string) => void
}

/** Pilihan jenis layanan dalam satu operator (mis. Pulsa | Masa Aktif), tampil di bawah tab operator */
export default function JenisChips({ pilihan, terpilih, onPilih }: Props) {
  const styles = useStyles(buatStyles)
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.isi} style={styles.scroll}>
      {pilihan.map((p) => {
        const aktif = p.id === terpilih
        return (
          <PressScale
            key={p.id}
            haptik="pilih"
            onPress={() => onPilih(p.id)}
            accessibilityRole="tab"
            accessibilityState={{ selected: aktif }}
            accessibilityLabel={`${p.label}, ${p.jumlah} produk`}
            style={[styles.chip, aktif && styles.chipAktif]}
          >
            <Text style={[styles.label, aktif && styles.labelAktif]}>{p.label}</Text>
          </PressScale>
        )
      })}
    </ScrollView>
  )
}

const buatStyles = (t: Theme) =>
  StyleSheet.create({
    scroll: { flexGrow: 0 },
    isi: { gap: Spacing.sm, paddingVertical: Spacing.xs },
    chip: {
      paddingVertical: s(6),
      paddingHorizontal: s(14),
      borderRadius: Radius.full,
      borderWidth: 1,
      borderColor: t.colors.border,
      backgroundColor: t.colors.surface,
    },
    chipAktif: { backgroundColor: t.colors.primaryLight, borderColor: t.colors.primary },
    label: { fontSize: FontSize.sm, fontFamily: Font.semibold, color: t.colors.textSecondary },
    labelAktif: { color: t.colors.accent },
  })
