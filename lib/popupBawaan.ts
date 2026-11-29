import AsyncStorage from '@react-native-async-storage/async-storage'

const kunci = (userId: string) => `popup_bawaan_${userId}`

/** Tanggal lokal YYYY-MM-DD */
function hariIni(): string {
  const d = new Date()
  const dua = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${dua(d.getMonth() + 1)}-${dua(d.getDate())}`
}

/** Apakah pop-up bawaan sudah ditampilkan hari ini untuk akun ini. Gagal baca = dianggap sudah (tidak mengganggu). */
export async function bawaanSudahHariIni(userId: string): Promise<boolean> {
  try {
    return (await AsyncStorage.getItem(kunci(userId))) === hariIni()
  } catch {
    return true
  }
}

export async function tandaiBawaanHariIni(userId: string): Promise<void> {
  try {
    await AsyncStorage.setItem(kunci(userId), hariIni())
  } catch {
    // abaikan: paling buruk pop-up tampil sekali lagi
  }
}
