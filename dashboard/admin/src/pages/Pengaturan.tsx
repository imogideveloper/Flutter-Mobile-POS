import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { Galat, Isian, KepalaHalaman, Kartu, Kerangka, Tombol } from '../components/ui'
import { api } from '../lib/api'
import { useAuth } from '../lib/auth'
import type { PengaturanPlatform } from '../types'

export function Pengaturan() {
  const { boleh } = useAuth()
  const qc = useQueryClient()
  const { data, error, isLoading, refetch } = useQuery({
    queryKey: ['platform'],
    queryFn: () => api<PengaturanPlatform>('/admin/pengaturan-platform'),
  })
  const [bulan, setBulan] = useState('')
  const [hari, setHari] = useState('')
  useEffect(() => {
    if (data) {
      setBulan(String(data.usia_akun_bulan))
      setHari(String(data.trial_notifikasi_hari))
    }
  }, [data])
  const bolehUbah = boleh('platform.ubah')
  const simpan = useMutation({
    mutationFn: () =>
      api<PengaturanPlatform>('/admin/pengaturan-platform', {
        method: 'PUT',
        body: { usia_akun_bulan: Number(bulan), trial_notifikasi_hari: Number(hari) },
      }),
    onSuccess: () => {
      toast.success('Pengaturan disimpan')
      qc.invalidateQueries({ queryKey: ['platform'] })
      qc.invalidateQueries({ queryKey: ['ringkasan'] })
      qc.invalidateQueries({ queryKey: ['statistik'] })
    },
    onError: (e: Error) => toast.error(e.message),
  })
  const sah = bulan !== '' && Number(bulan) >= 0 && Number(bulan) <= 120 && hari !== '' && Number(hari) >= 1 && Number(hari) <= 365
  return (
    <div className="muncul max-w-xl">
      <KepalaHalaman judul="Pengaturan platform" isi="Berlaku untuk semua usaha." />
      {isLoading && <Kerangka className="h-48" />}
      {error && <Galat pesan={error.message} ulangi={() => refetch()} />}
      {data && (
        <Kartu className="space-y-4">
          <div>
            <h2 className="font-bold text-navy-900">Masa trial</h2>
            <p className="text-sm text-muted">Usaha baru mendapat semua fitur selama masa ini. Isi 0 untuk mematikan trial.</p>
          </div>
          <Isian label="Lama trial (bulan)" type="number" min={0} max={120} value={bulan} onChange={(e) => setBulan(e.target.value)} disabled={!bolehUbah} />
          <Isian
            label="Ingatkan berapa hari sebelum trial berakhir"
            type="number"
            min={1}
            max={365}
            value={hari}
            onChange={(e) => setHari(e.target.value)}
            disabled={!bolehUbah}
          />
          {bolehUbah ? (
            <Tombol disabled={!sah || simpan.isPending} onClick={() => simpan.mutate()}>
              {simpan.isPending ? 'Menyimpan...' : 'Simpan'}
            </Tombol>
          ) : (
            <p className="text-sm text-muted">Hanya superadmin yang boleh mengubah pengaturan ini.</p>
          )}
        </Kartu>
      )}
    </div>
  )
}
