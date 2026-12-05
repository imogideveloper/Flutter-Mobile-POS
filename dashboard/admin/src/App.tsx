import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { Toaster } from 'sonner'
import { Layout } from './components/Layout'
import { AuthProvider, useAuth } from './lib/auth'
import { AkunAdmin } from './pages/AkunAdmin'
import { Audit } from './pages/Audit'
import { LanggananDaftar } from './pages/Langganan'
import { Masuk } from './pages/Masuk'
import { PaketDaftar } from './pages/Paket'
import { PaketDetail } from './pages/PaketDetail'
import { PembayaranDaftar } from './pages/Pembayaran'
import { Pengaturan } from './pages/Pengaturan'
import { Pengumuman } from './pages/Pengumuman'
import { Sinkron } from './pages/Sinkron'
import { Ringkasan } from './pages/Ringkasan'
import { Usaha } from './pages/Usaha'
import { UsahaDetail } from './pages/UsahaDetail'

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false, staleTime: 15_000 } },
})

function Terlindungi({ children }: { children: ReactNode }) {
  const { sesi } = useAuth()
  const lokasi = useLocation()
  if (!sesi) return <Navigate to="/masuk" replace state={{ dari: lokasi.pathname }} />
  return children
}

/** Halaman yang butuh izin tertentu; selain itu kembali ke ringkasan. */
function Izin({ kode, children }: { kode: string; children: ReactNode }) {
  const { boleh } = useAuth()
  return boleh(kode) ? children : <Navigate to="/" replace />
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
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
              <Route index element={<Ringkasan />} />
              <Route path="usaha" element={<Usaha />} />
              <Route path="usaha/:id" element={<UsahaDetail />} />
              <Route path="paket" element={<PaketDaftar />} />
              <Route path="paket/:id" element={<PaketDetail />} />
              <Route path="langganan" element={<LanggananDaftar />} />
              <Route path="pembayaran" element={<PembayaranDaftar />} />
              <Route
                path="audit"
                element={
                  <Izin kode="audit.lihat">
                    <Audit />
                  </Izin>
                }
              />
              <Route
                path="akun-admin"
                element={
                  <Izin kode="admin.kelola">
                    <AkunAdmin />
                  </Izin>
                }
              />
              <Route path="sinkron" element={<Sinkron />} />
              <Route path="pengumuman" element={<Pengumuman />} />
              <Route path="pengaturan" element={<Pengaturan />} />
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
        <Toaster position="top-right" richColors />
      </AuthProvider>
    </QueryClientProvider>
  )
}
