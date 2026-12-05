import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { Toaster } from 'sonner'
import { Layout } from './components/Layout'
import { AuthProvider, useAuth } from './lib/auth'
import { FilterProvider } from './lib/filter'
import { Beranda } from './pages/Beranda'
import { Karyawan } from './pages/Karyawan'
import { Keuangan } from './pages/Keuangan'
import { Langganan } from './pages/Langganan'
import { Masuk } from './pages/Masuk'
import { Penjualan } from './pages/Penjualan'
import { Produk } from './pages/Produk'
import { ProdukTerlaris } from './pages/ProdukTerlaris'
import { Riwayat } from './pages/Riwayat'

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false, staleTime: 30_000 } },
})

function Terlindungi({ children }: { children: ReactNode }) {
  const { sesi } = useAuth()
  const lokasi = useLocation()
  if (!sesi) return <Navigate to="/masuk" replace state={{ dari: lokasi.pathname }} />
  return children
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <FilterProvider>
          <BrowserRouter>
            <Routes>
              <Route path="/masuk" element={<Masuk />} />
              <Route
                element={
                  <Terlindungi>
                    <Layout />
                  </Terlindungi>
                }
              >
                <Route index element={<Beranda />} />
                <Route path="penjualan" element={<Penjualan />} />
                <Route path="riwayat" element={<Riwayat />} />
                <Route path="terlaris" element={<ProdukTerlaris />} />
                <Route path="produk" element={<Produk />} />
                <Route path="karyawan" element={<Karyawan />} />
                <Route path="keuangan" element={<Keuangan />} />
                <Route path="langganan" element={<Langganan />} />
              </Route>
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </BrowserRouter>
        </FilterProvider>
        <Toaster position="top-right" richColors />
      </AuthProvider>
    </QueryClientProvider>
  )
}
