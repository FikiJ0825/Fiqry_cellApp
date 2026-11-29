import { Image } from 'expo-image'
import { StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native'
import type { DefOperator } from '../../constants/operator'
import { Font } from '../../constants/theme'
import { s } from '../../lib/skala'
import { useTheme } from '../../lib/theme'

interface Props {
  operator: DefOperator
  size?: number
  style?: StyleProp<ViewStyle>
}

/**
 * Logo operator di kotak putih berborder tipis (logo berwarna apa pun tetap terbaca di mode gelap).
 * Operator tanpa file logo tampil sebagai kotak pastel berisi inisial.
 */
export default function LogoOperator({ operator, size: sizeDasar = 40, style }: Props) {
  const { colors, pastel } = useTheme()
  const size = s(sizeDasar)
  const kotak = { width: size, height: size, borderRadius: Math.round(size * 0.32) }

  if (operator.logo) {
    return (
      <View style={[styles.kotak, kotak, { backgroundColor: colors.textWhite, borderColor: colors.border }, style]}>
        <Image
          source={operator.logo}
          contentFit="contain"
          style={{ width: size * 0.74, height: size * 0.74 }}
          accessibilityLabel={`Logo ${operator.label}`}
          transition={120}
        />
      </View>
    )
  }

  const warna = pastel[operator.warna ?? 'rose']
  const inisial = operator.label
    .split(/[\s.]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((k) => k[0])
    .join('')
    .toUpperCase()

  return (
    <View style={[styles.kotak, kotak, { backgroundColor: warna.bg, borderColor: 'transparent' }, style]}>
      <Text style={[styles.inisial, { color: warna.fg, fontSize: Math.round(size * 0.36) }]}>{inisial}</Text>
    </View>
  )
}

const styles = StyleSheet.create({
  kotak: { alignItems: 'center', justifyContent: 'center', borderWidth: 1, overflow: 'hidden' },
  inisial: { fontFamily: Font.bold },
})
