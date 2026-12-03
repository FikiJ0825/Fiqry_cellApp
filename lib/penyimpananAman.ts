import AsyncStorage from '@react-native-async-storage/async-storage'
import * as SecureStore from 'expo-secure-store'
import { Platform } from 'react-native'

/**
 * Penyimpanan sesi Supabase (token login) di Keystore/Keychain lewat expo-secure-store.
 *
 * - Sesi Supabase bisa lebih dari 2 KB, sementara sebagian platform menolak nilai besar,
 *   jadi nilai dipecah per 1800 karakter: `<kunci>.n` = jumlah potongan, `<kunci>.0..n-1` = isinya.
 * - Sesi lama di AsyncStorage (versi sebelumnya) dipindahkan sekali, supaya pengguna tidak
 *   tiba-tiba keluar setelah update.
 * - Web tidak punya SecureStore: tetap memakai AsyncStorage (localStorage).
 */

const UKURAN_POTONGAN = 1800

// SecureStore hanya menerima huruf, angka, ".", "-", "_"
function kunciAman(kunci: string): string {
  return kunci.replace(/[^A-Za-z0-9._-]/g, '_')
}

async function hapusPotongan(dasar: string): Promise<void> {
  const jumlah = Number((await SecureStore.getItemAsync(`${dasar}.n`)) ?? 0)
  for (let i = 0; i < jumlah; i++) await SecureStore.deleteItemAsync(`${dasar}.${i}`)
  await SecureStore.deleteItemAsync(`${dasar}.n`)
}

async function simpan(dasar: string, nilai: string): Promise<void> {
  await hapusPotongan(dasar)
  const jumlah = Math.max(1, Math.ceil(nilai.length / UKURAN_POTONGAN))
  for (let i = 0; i < jumlah; i++) {
    await SecureStore.setItemAsync(`${dasar}.${i}`, nilai.slice(i * UKURAN_POTONGAN, (i + 1) * UKURAN_POTONGAN))
  }
  await SecureStore.setItemAsync(`${dasar}.n`, String(jumlah))
}

async function baca(dasar: string): Promise<string | null> {
  const n = await SecureStore.getItemAsync(`${dasar}.n`)
  if (n === null) return null
  const bagian: string[] = []
  for (let i = 0; i < Number(n); i++) {
    const isi = await SecureStore.getItemAsync(`${dasar}.${i}`)
    if (isi === null) return null // potongan hilang: anggap tidak ada sesi
    bagian.push(isi)
  }
  return bagian.join('')
}

export const penyimpananAman = {
  async getItem(kunci: string): Promise<string | null> {
    if (Platform.OS === 'web') return AsyncStorage.getItem(kunci)
    const dasar = kunciAman(kunci)
    try {
      const nilai = await baca(dasar)
      if (nilai !== null) return nilai

      // Pindahan dari AsyncStorage (versi aplikasi sebelum penyimpanan aman)
      const lama = await AsyncStorage.getItem(kunci)
      if (lama !== null) {
        await simpan(dasar, lama)
        await AsyncStorage.removeItem(kunci)
      }
      return lama
    } catch (err) {
      console.warn('Gagal membaca sesi tersimpan', err)
      return null
    }
  },

  async setItem(kunci: string, nilai: string): Promise<void> {
    if (Platform.OS === 'web') return AsyncStorage.setItem(kunci, nilai)
    await simpan(kunciAman(kunci), nilai)
  },

  async removeItem(kunci: string): Promise<void> {
    if (Platform.OS === 'web') return AsyncStorage.removeItem(kunci)
    await hapusPotongan(kunciAman(kunci))
    await AsyncStorage.removeItem(kunci)
  },
}
