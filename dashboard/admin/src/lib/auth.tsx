import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { api, aturSaatTidakSah, aturToken } from './api'
import type { Sesi } from '../types'

type Konteks = {
  sesi: Sesi | null
  masuk: (email: string, password: string) => Promise<void>
  keluar: () => void
  /** Hanya untuk menyembunyikan tombol; server tetap memeriksa izin. */
  boleh: (izin: string) => boolean
}

const AuthContext = createContext<Konteks | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [sesi, setSesi] = useState<Sesi | null>(null)

  const keluar = useCallback(() => {
    aturToken(null)
    setSesi(null)
  }, [])

  useEffect(() => {
    aturSaatTidakSah(keluar)
    return () => aturSaatTidakSah(null)
  }, [keluar])

  const masuk = useCallback(async (email: string, password: string) => {
    const hasil = await api<{ access_token: string }>('/admin/auth/login', {
      method: 'POST',
      body: { email: email.trim(), password },
    })
    aturToken(hasil.access_token)
    try {
      const saya = await api<{ nama: string; email: string; peran: string; izin: string[] }>('/admin/auth/saya')
      setSesi({ token: hasil.access_token, ...saya })
    } catch (e) {
      aturToken(null)
      throw e
    }
  }, [])

  const nilai = useMemo<Konteks>(
    () => ({ sesi, masuk, keluar, boleh: (izin) => sesi?.izin.includes(izin) ?? false }),
    [sesi, masuk, keluar],
  )
  return <AuthContext.Provider value={nilai}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const k = useContext(AuthContext)
  if (!k) throw new Error('useAuth harus di dalam AuthProvider')
  return k
}
