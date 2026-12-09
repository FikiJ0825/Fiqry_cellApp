import { Ionicons } from '@expo/vector-icons'
import { useRouter } from 'expo-router'
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Screen from '../ui/Screen'
import { Dokumen, TANGGAL_BERLAKU } from '../../constants/kebijakan'
import { Font, FontSize, Radius, Spacing } from '../../constants/theme'
import { LEBAR_MAKS } from '../../lib/skala'
import { Theme, useStyles, useTheme } from '../../lib/theme'
import { useJarakBawah } from '../../lib/useJarakBawah'

/**
 * Layar teks panjang (Kebijakan Privasi, Syarat Layanan). Punya tombol kembali sendiri supaya sama-sama
 * jalan di grup (app) maupun (auth), yaitu sebelum pengguna masuk.
 */
export default function HalamanDokumen({ dokumen }: { dokumen: Dokumen }) {
  const styles = useStyles(buatStyles)
  const { colors } = useTheme()
  const insets = useSafeAreaInsets()
  const jarakBawah = useJarakBawah(40)
  const router = useRouter()

  const kembali = () => {
    if (router.canGoBack()) router.back()
    else router.replace('/(auth)/login')
  }

  return (
    <Screen>
      <View style={[styles.bar, { paddingTop: insets.top + Spacing.sm }]}>
        <Pressable onPress={kembali} hitSlop={10} style={styles.kembali} accessibilityRole="button" accessibilityLabel="Kembali">
          <Ionicons name="chevron-back" size={22} color={colors.textPrimary} />
        </Pressable>
        <Text style={styles.barJudul} numberOfLines={1}>
          {dokumen.judul}
        </Text>
        <View style={styles.kembali} />
      </View>

      <ScrollView contentContainerStyle={[styles.isi, { paddingBottom: jarakBawah }]} showsVerticalScrollIndicator={false}>
        <Text style={styles.tanggal}>Berlaku sejak {TANGGAL_BERLAKU}</Text>
        <Text style={styles.pengantar}>{dokumen.pengantar}</Text>

        {dokumen.bagian.map((b) => (
          <View key={b.judul} style={styles.bagian}>
            <Text style={styles.judul}>{b.judul}</Text>
            {b.isi?.map((p) => (
              <Text key={p} style={styles.paragraf} selectable>
                {p}
              </Text>
            ))}
            {b.butir?.map((t) => (
              <View key={t} style={styles.butirBaris}>
                <View style={styles.titik} />
                <Text style={styles.butirTeks} selectable>
                  {t}
                </Text>
              </View>
            ))}
          </View>
        ))}
      </ScrollView>
    </Screen>
  )
}

const buatStyles = (t: Theme) => StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.sm,
  },
  kembali: {
    width: 40,
    height: 40,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: t.colors.surface,
  },
  barJudul: { flex: 1, textAlign: 'center', fontFamily: Font.semibold, fontSize: FontSize.lg, color: t.colors.textPrimary },
  isi: { padding: Spacing.xl, gap: Spacing.lg, width: '100%', maxWidth: LEBAR_MAKS, alignSelf: 'center' },
  tanggal: { fontFamily: Font.regular, fontSize: FontSize.xs, color: t.colors.grey },
  pengantar: { fontFamily: Font.regular, fontSize: FontSize.md, color: t.colors.textPrimary, lineHeight: 22 },
  bagian: { gap: Spacing.sm },
  judul: { fontFamily: Font.bold, fontSize: FontSize.md, color: t.colors.textPrimary, marginTop: Spacing.sm },
  paragraf: { fontFamily: Font.regular, fontSize: FontSize.md, color: t.colors.textSecondary, lineHeight: 22 },
  butirBaris: { flexDirection: 'row', gap: Spacing.sm, alignItems: 'flex-start' },
  titik: { width: 6, height: 6, borderRadius: 3, backgroundColor: t.colors.primary, marginTop: 9 },
  butirTeks: { flex: 1, fontFamily: Font.regular, fontSize: FontSize.md, color: t.colors.textSecondary, lineHeight: 22 },
})
