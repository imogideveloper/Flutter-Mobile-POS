import { useQuery } from '@tanstack/react-query'
import { createContext, useContext, useMemo, useState, type ReactNode } from 'react'
import { api } from './api'
import { batasRentang, tzMenit, type Rentang } from './format'
import type { LabaRugi, Piutang, ProdukTerlaris, RekapPajak, RingkasanPenjualan } from '../types'

type Filter = {
  rentang: Rentang
  setRentang: (r: Rentang) => void
  /** Kosong = semua outlet. */
  outletId: string
  setOutletId: (id: string) => void
}

const FilterContext = createContext<Filter | null>(null)

export function FilterProvider({ children }: { children: ReactNode }) {
  const [rentang, setRentang] = useState<Rentang>('7-hari')
  const [outletId, setOutletId] = useState('')
  const nilai = useMemo(() => ({ rentang, setRentang, outletId, setOutletId }), [rentang, outletId])
  return <FilterContext.Provider value={nilai}>{children}</FilterContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useFilter() {
  const k = useContext(FilterContext)
  if (!k) throw new Error('useFilter harus di dalam FilterProvider')
  return k
}

function parameter(rentang: Rentang, outletId: string) {
  const { dari, sampai } = batasRentang(rentang)
  return { dari: dari.toISOString(), sampai: sampai.toISOString(), outlet_id: outletId, tz_menit: tzMenit() }
}

export function usePenjualan() {
  const { rentang, outletId } = useFilter()
  return useQuery({
    queryKey: ['penjualan', rentang, outletId],
    queryFn: () => api<RingkasanPenjualan>('/laporan/penjualan', { query: parameter(rentang, outletId) }),
  })
}

export function useProdukTerlaris(limit = 8) {
  const { rentang, outletId } = useFilter()
  return useQuery({
    queryKey: ['produk-terlaris', rentang, outletId, limit],
    queryFn: () => api<ProdukTerlaris[]>('/laporan/produk-terlaris', { query: { ...parameter(rentang, outletId), limit } }),
  })
}

export function usePiutang() {
  const { outletId } = useFilter()
  return useQuery({
    queryKey: ['piutang', outletId],
    queryFn: () => api<Piutang>('/laporan/piutang', { query: { outlet_id: outletId } }),
  })
}

export function useLabaRugi() {
  const { rentang, outletId } = useFilter()
  return useQuery({
    queryKey: ['laba-rugi', rentang, outletId],
    queryFn: () => api<LabaRugi>('/laporan/laba-rugi', { query: parameter(rentang, outletId) }),
  })
}

export function useRekapPajak() {
  const { rentang, outletId } = useFilter()
  return useQuery({
    queryKey: ['rekap-pajak', rentang, outletId],
    queryFn: () => api<RekapPajak>('/laporan/rekap-pajak', { query: parameter(rentang, outletId) }),
  })
}
