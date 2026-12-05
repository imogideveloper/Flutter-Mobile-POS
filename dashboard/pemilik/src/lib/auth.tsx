import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { api, aturSaatTidakSah, aturToken } from './api'
import type { Sesi } from '../types'

type Konteks = {
  sesi: Sesi | null
  /** Minta kode OTP ke WhatsApp pemilik. */
  mintaKode: (noHp: string) => Promise<void>
  masuk: (noHp: string, kode: string) => Promise<void>
  keluar: () => void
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

  const mintaKode = useCallback(async (noHp: string) => {
    await api('/auth/otp/request', { method: 'POST', body: { no_hp: noHp, mode: 'masuk' } })
  }, [])

  const masuk = useCallback(async (noHp: string, kode: string) => {
    const h = await api<Sesi & { access_token: string; refresh_token: string }>('/auth/web/masuk', {
      method: 'POST',
      body: { no_hp: noHp, kode },
    })
    aturToken(h.access_token, h.refresh_token)
    setSesi({ toko: h.toko, pengguna: h.pengguna, izin: h.izin, outlet: h.outlet })
  }, [])

  const nilai = useMemo<Konteks>(
    () => ({ sesi, mintaKode, masuk, keluar, boleh: (izin) => sesi?.izin.includes(izin) ?? false }),
    [sesi, mintaKode, masuk, keluar],
  )
  return <AuthContext.Provider value={nilai}>{children}</AuthContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const k = useContext(AuthContext)
  if (!k) throw new Error('useAuth harus di dalam AuthProvider')
  return k
}
