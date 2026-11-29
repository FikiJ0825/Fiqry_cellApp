import { ScrollView, StyleSheet, Text } from 'react-native'
import type { DefOperator } from '../constants/operator'
import { Font, FontSize, Radius, Spacing } from '../constants/theme'
import { s } from '../lib/skala'
import { Theme, useStyles } from '../lib/theme'
import LogoOperator from './ui/LogoOperator'
import PressScale from './ui/PressScale'

export interface TabOperator {
  operator: DefOperator
  jumlah: number
}

interface Props {
  tab: TabOperator[]
  terpilih: string
  onPilih: (id: string) => void
}

/** Tab operator yang bisa digeser mendatar: logo + nama, yang terpilih berwarna primer */
export default function OperatorTabs({ tab, terpilih, onPilih }: Props) {
  const styles = useStyles(buatStyles)
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.isi} style={styles.scroll}>
      {tab.map(({ operator, jumlah }) => {
        const aktif = operator.id === terpilih
        return (
          <PressScale
            key={operator.id}
            haptik="pilih"
            onPress={() => onPilih(operator.id)}
            accessibilityRole="tab"
            accessibilityState={{ selected: aktif }}
            accessibilityLabel={`${operator.label}, ${jumlah} produk`}
            style={[styles.tab, aktif && styles.tabAktif]}
          >
            <LogoOperator operator={operator} size={32} />
            <Text style={[styles.label, aktif && styles.labelAktif]} numberOfLines={1}>
              {operator.label}
            </Text>
          </PressScale>
        )
      })}
    </ScrollView>
  )
}

const buatStyles = (t: Theme) =>
  StyleSheet.create({
    scroll: { flexGrow: 0 },
    isi: { gap: Spacing.md, paddingVertical: Spacing.xs },
    tab: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: Spacing.sm,
      paddingVertical: s(6),
      paddingLeft: s(6),
      paddingRight: s(14),
      borderRadius: Radius.lg,
      borderWidth: 1,
      borderColor: t.colors.border,
      backgroundColor: t.colors.surface,
    },
    tabAktif: { backgroundColor: t.colors.primary, borderColor: t.colors.primary, ...t.shadow.card },
    label: { fontSize: FontSize.sm, fontFamily: Font.semibold, color: t.colors.textSecondary },
    labelAktif: { color: t.colors.textWhite },
  })
