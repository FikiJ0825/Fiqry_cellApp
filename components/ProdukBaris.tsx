import { Ionicons } from '@expo/vector-icons'
import { StyleSheet, Text, View } from 'react-native'
import Card from './ui/Card'
import IconTile from './ui/IconTile'
import LogoOperator from './ui/LogoOperator'
import PressScale from './ui/PressScale'
import { cariOperator } from '../constants/operator'
import { getKategoriLabel, KategoriProduk, TAMPILAN_KATEGORI } from '../constants/produk'
import { FontSize, Spacing, Font } from '../constants/theme'
import { formatRupiah } from '../lib/format'
import { Theme, useStyles, useTheme } from '../lib/theme'

interface Props {
  nama: string
  kode: string
  harga: number
  /** Harga asli yang dicoret bila produk sedang promo */
  hargaNormal?: number | null
  kategori?: string | null
  /** Tampilkan nama kategori di bawah nama produk (dipakai di hasil pencarian) */
  tampilKategori?: boolean
  onPress: () => void
}

export default function ProdukBaris({
  nama,
  kode,
  harga,
  hargaNormal,
  kategori,
  tampilKategori = false,
  onPress,
}: Props) {
  const styles = useStyles(buatStyles)
  const { colors } = useTheme()
  const tampilan = kategori ? TAMPILAN_KATEGORI[kategori as KategoriProduk] : undefined
  const operator = cariOperator(kategori, nama, kode)
  const promo = hargaNormal !== null && hargaNormal !== undefined && hargaNormal > harga

  return (
    <PressScale
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={
        promo ? `${nama}, promo ${formatRupiah(harga)}, harga normal ${formatRupiah(hargaNormal)}` : `${nama}, ${formatRupiah(harga)}`
      }
    >
      <Card style={styles.baris}>
        {operator ? (
          <LogoOperator operator={operator} size={44} />
        ) : (
          <IconTile ikon={tampilan?.ikon ?? 'cube-outline'} warna={tampilan?.warna ?? 'rose'} size={44} />
        )}
        <View style={styles.teks}>
          <Text style={styles.nama} numberOfLines={2}>
            {nama}
          </Text>
          <Text style={styles.kode} numberOfLines={1}>
            {tampilKategori ? `${getKategoriLabel(kategori)} · ${kode}` : kode}
          </Text>
        </View>
        <View style={styles.hargaKolom}>
          {promo ? <Text style={styles.hargaCoret}>{formatRupiah(hargaNormal)}</Text> : null}
          <Text style={styles.harga}>{formatRupiah(harga)}</Text>
        </View>
        <Ionicons name="chevron-forward" size={16} color={colors.grey} />
      </Card>
    </PressScale>
  )
}

const buatStyles = (t: Theme) => StyleSheet.create({
  baris: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, paddingVertical: Spacing.md },
  teks: { flex: 1 },
  nama: { fontSize: FontSize.md, fontFamily: Font.semibold, color: t.colors.textPrimary },
  kode: { fontFamily: Font.regular, fontSize: FontSize.xs, color: t.colors.textSecondary, marginTop: 2 },
  hargaKolom: { alignItems: 'flex-end' },
  harga: { fontSize: FontSize.md, fontFamily: Font.bold, color: t.colors.primaryDark },
  hargaCoret: {
    fontSize: FontSize.xs,
    fontFamily: Font.regular,
    color: t.colors.grey,
    textDecorationLine: 'line-through',
  },
})
