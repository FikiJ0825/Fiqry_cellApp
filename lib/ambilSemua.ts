// Supabase memotong tiap respons di 1.000 baris tanpa pesan error
const PER_HALAMAN = 1000

interface Hasil<T> {
  data: T[] | null
  error: { message: string } | null
}

/**
 * Ambil seluruh baris query dengan memanggilnya per halaman.
 * Query wajib punya urutan yang unik (akhiri dengan .order('id')) supaya tidak ada baris dobel atau terlewat.
 */
export async function ambilSemua<T>(halaman: (dari: number, sampai: number) => PromiseLike<Hasil<T>>): Promise<Hasil<T>> {
  const semua: T[] = []
  for (let dari = 0; ; dari += PER_HALAMAN) {
    const { data, error } = await halaman(dari, dari + PER_HALAMAN - 1)
    if (error) return { data: null, error }
    semua.push(...(data ?? []))
    if ((data?.length ?? 0) < PER_HALAMAN) return { data: semua, error: null }
  }
}
