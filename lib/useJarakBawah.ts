import { useSafeAreaInsets } from 'react-native-safe-area-context'

/**
 * Padding bawah konten gulir di layar tanpa tab bar: jarak dasar + tinggi bilah navigasi sistem.
 * Android 15+ (edge-to-edge) menggambar konten di bawah tombol/gesture navigasi, jadi tanpa ini
 * isi paling bawah bisa tertutup.
 */
export function useJarakBawah(dasar: number): number {
  const insets = useSafeAreaInsets()
  return dasar + insets.bottom
}
