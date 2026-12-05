import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { toast } from 'sonner'
import { FormOutlet, FormPengguna, HapusPengguna } from '../components/FormUsaha'
import { AreaTeks, Dialog, Galat, Isian, Kartu, Kerangka, Lencana, Tombol } from '../components/ui'
import { api } from '../lib/api'
import { useAuth } from '../lib/auth'
import { fTanggal, fTanggalJam } from '../lib/format'
import type { DetailUsaha, PenggunaUsaha } from '../types'

type Dialogan =
  | { jenis: 'ubah' }
  | { jenis: 'blokir' }
  | { jenis: 'hapus' }
  | { jenis: 'resetPin'; pengguna: PenggunaUsaha }
  | { jenis: 'pinBaru'; pengguna: PenggunaUsaha; pin: string }
  | { jenis: 'keluarkan'; id: string; nama: string }
  | { jenis: 'tambahPengguna' }
  | { jenis: 'ubahPengguna'; pengguna: PenggunaUsaha }
  | { jenis: 'hapusPengguna'; pengguna: PenggunaUsaha }
  | { jenis: 'tambahOutlet' }
  | { jenis: 'ubahOutlet'; outlet: DetailUsaha['outlet'][number] }

function Baris({ label, nilai }: { label: string; nilai?: string | null }) {
  if (!nilai) return null
  return (
    <div className="flex gap-3 py-1 text-sm">
      <dt className="w-24 shrink-0 text-muted">{label}</dt>
      <dd>{nilai}</dd>
    </div>
  )
}

export function UsahaDetail() {
  const { id = '' } = useParams()
  const { boleh } = useAuth()
  const navigate = useNavigate()
  const qc = useQueryClient()
  const [dialog, setDialog] = useState<Dialogan | null>(null)

  const { data: u, error, isLoading, refetch } = useQuery({
    queryKey: ['usaha-detail', id],
    queryFn: () => api<DetailUsaha>(`/admin/usaha/${id}`),
  })

  const segarkan = () => {
    qc.invalidateQueries({ queryKey: ['usaha-detail', id] })
    qc.invalidateQueries({ queryKey: ['usaha'] })
    qc.invalidateQueries({ queryKey: ['ringkasan'] })
  }
  const galatToast = (e: Error) => toast.error(e.message)

  const aksi = useMutation({
    mutationFn: (p: { path: string; method?: 'POST' | 'PATCH' | 'DELETE'; body?: unknown; pesan: string }) =>
      api(p.path, { method: p.method ?? 'POST', body: p.body }).then((hasil) => ({ hasil, pesan: p.pesan })),
    onSuccess: ({ pesan }) => {
      toast.success(pesan)
      segarkan()
      setDialog(null)
    },
    onError: galatToast,
  })

  const resetPin = useMutation({
    mutationFn: (pengguna: PenggunaUsaha) =>
      api<{ pin_baru: string }>(`/admin/usaha/${id}/pengguna/${pengguna.id}/reset-pin`, { method: 'POST' }).then((r) => ({
        pengguna,
        pin: r.pin_baru,
      })),
    onSuccess: ({ pengguna, pin }) => {
      segarkan()
      setDialog({ jenis: 'pinBaru', pengguna, pin })
    },
    onError: galatToast,
  })

  const bolehUbah = boleh('usaha.ubah')
  const bolehDukungan = boleh('dukungan.aksi')

  return (
    <div className="muncul">
      <Link to="/usaha" className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-navy-700 hover:underline">
        <ArrowLeft size={16} /> Semua usaha
      </Link>

      {isLoading && <Kerangka className="h-64" />}
      {error && <Galat pesan={error.message} ulangi={() => refetch()} />}
      {u && (
        <>
          <div className="mb-6 flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-bold tracking-tight text-navy-900">{u.nama}</h1>
            {u.status === 'diblokir' ? <Lencana nada="bahaya">Diblokir</Lencana> : <Lencana nada="ok">Aktif</Lencana>}
          </div>

          {u.status === 'diblokir' && (
            <div role="status" className="mb-6 rounded-2xl border border-bad-fg/20 bg-bad-bg px-5 py-4 text-sm text-bad-fg">
              Usaha diblokir{u.diblokir_pada ? ` sejak ${fTanggal(u.diblokir_pada)}` : ''}.
              {u.catatan_status && <span className="block">Catatan: {u.catatan_status}</span>}
            </div>
          )}

          <div className="grid gap-6 lg:grid-cols-[2fr_3fr]">
            <div className="space-y-6">
              <Kartu>
                <dl>
                  <Baris label="Pemilik" nilai={u.pemilik_nama} />
                  <Baris label="Nomor HP" nilai={u.no_hp} />
                  <Baris label="Email" nilai={u.email} />
                  <Baris label="Alamat" nilai={u.alamat} />
                  <Baris label="Terdaftar" nilai={fTanggal(u.terdaftar)} />
                  <Baris
                    label="Langganan"
                    nilai={
                      u.langganan_status
                        ? `${u.langganan_status}${u.langganan_berakhir ? ` sampai ${fTanggal(u.langganan_berakhir)}` : ''}`
                        : null
                    }
                  />
                </dl>
              </Kartu>

              {bolehUbah && (
                <Kartu className="space-y-2.5">
                  <h2 className="font-bold text-navy-900">Kelola usaha</h2>
                  <Tombol varian="garis" className="w-full" onClick={() => setDialog({ jenis: 'ubah' })}>
                    Ubah data
                  </Tombol>
                  {u.status === 'diblokir' ? (
                    <Tombol
                      className="w-full"
                      disabled={aksi.isPending}
                      onClick={() => aksi.mutate({ path: `/admin/usaha/${id}/buka-blokir`, pesan: 'Blokir dibuka' })}
                    >
                      Buka blokir
                    </Tombol>
                  ) : (
                    <Tombol varian="garis" className="w-full" onClick={() => setDialog({ jenis: 'blokir' })}>
                      Blokir usaha
                    </Tombol>
                  )}
                  <Tombol varian="bahaya" className="w-full" onClick={() => setDialog({ jenis: 'hapus' })}>
                    Hapus usaha
                  </Tombol>
                </Kartu>
              )}
            </div>

            <div className="space-y-6">
              <Kartu>
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="font-bold text-navy-900">Pengguna ({u.pengguna.length})</h2>
                  {bolehUbah && (
                    <Tombol varian="garis" className="px-4 py-1.5" onClick={() => setDialog({ jenis: 'tambahPengguna' })}>
                      Tambah pengguna
                    </Tombol>
                  )}
                </div>
                {u.pengguna.length === 0 && <p className="text-sm text-muted">Belum ada pengguna.</p>}
                <ul className="divide-y divide-line">
                  {u.pengguna.map((p) => (
                    <li key={p.id} className="flex items-center gap-3 py-2.5">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold">{p.nama}</p>
                        <p className="truncate text-xs text-muted">{[p.peran, p.no_hp].filter(Boolean).join(' · ')}</p>
                      </div>
                      {!p.aktif && <Lencana>Nonaktif</Lencana>}
                      {bolehDukungan && (
                        <div className="flex gap-1">
                          {!p.aktif && (
                            <Tombol
                              varian="senyap"
                              className="px-3 py-1.5"
                              onClick={() =>
                                aksi.mutate({
                                  path: `/admin/usaha/${id}/pengguna/${p.id}/aktifkan`,
                                  pesan: 'Pengguna diaktifkan',
                                })
                              }
                            >
                              Aktifkan
                            </Tombol>
                          )}
                          <Tombol varian="senyap" className="px-3 py-1.5" onClick={() => setDialog({ jenis: 'resetPin', pengguna: p })}>
                            Reset PIN
                          </Tombol>
                        </div>
                      )}
                      {bolehUbah && (
                        <div className="flex gap-1">
                          <Tombol varian="senyap" className="px-3 py-1.5" onClick={() => setDialog({ jenis: 'ubahPengguna', pengguna: p })}>
                            Ubah
                          </Tombol>
                          <Tombol varian="senyap" className="px-3 py-1.5 text-bad-fg" onClick={() => setDialog({ jenis: 'hapusPengguna', pengguna: p })}>
                            Hapus
                          </Tombol>
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              </Kartu>

              <Kartu>
                <h2 className="mb-3 font-bold text-navy-900">Perangkat ({u.perangkat.length})</h2>
                {u.perangkat.length === 0 && <p className="text-sm text-muted">Belum ada perangkat.</p>}
                <ul className="divide-y divide-line">
                  {u.perangkat.map((d) => (
                    <li key={d.id} className="flex items-center gap-3 py-2.5">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold">{d.nama}</p>
                        <p className="truncate text-xs text-muted">
                          {[d.platform, d.versi_app && `v${d.versi_app}`, d.terakhir_sync ? `Sinkron ${fTanggalJam(d.terakhir_sync)}` : 'Belum pernah sinkron']
                            .filter(Boolean)
                            .join(' · ')}
                        </p>
                      </div>
                      {!d.aktif && <Lencana>Sudah keluar</Lencana>}
                      {bolehDukungan && d.aktif && (
                        <Tombol varian="senyap" className="px-3 py-1.5" onClick={() => setDialog({ jenis: 'keluarkan', id: d.id, nama: d.nama })}>
                          Keluarkan
                        </Tombol>
                      )}
                    </li>
                  ))}
                </ul>
              </Kartu>

              <Kartu>
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="font-bold text-navy-900">Outlet ({u.outlet.length})</h2>
                  {bolehUbah && (
                    <Tombol varian="garis" className="px-4 py-1.5" onClick={() => setDialog({ jenis: 'tambahOutlet' })}>
                      Tambah outlet
                    </Tombol>
                  )}
                </div>
                <ul className="divide-y divide-line text-sm">
                  {u.outlet.map((o) => (
                    <li key={o.id} className="flex items-center justify-between py-2.5">
                      <span>
                        {o.nama} <span className="text-muted">({o.kode})</span>
                      </span>
                      <span className="flex items-center gap-2">
                        {!o.aktif && <Lencana>Nonaktif</Lencana>}
                        {bolehUbah && (
                          <Tombol varian="senyap" className="px-3 py-1.5" onClick={() => setDialog({ jenis: 'ubahOutlet', outlet: o })}>
                            Ubah
                          </Tombol>
                        )}
                      </span>
                    </li>
                  ))}
                </ul>
              </Kartu>
            </div>
          </div>

          {dialog?.jenis === 'tambahPengguna' && <FormPengguna usahaId={id} outlet={u.outlet} tutup={() => setDialog(null)} />}
          {dialog?.jenis === 'ubahPengguna' && (
            <FormPengguna usahaId={id} outlet={u.outlet} pengguna={dialog.pengguna} tutup={() => setDialog(null)} />
          )}
          {dialog?.jenis === 'hapusPengguna' && <HapusPengguna usahaId={id} pengguna={dialog.pengguna} tutup={() => setDialog(null)} />}
          {dialog?.jenis === 'tambahOutlet' && <FormOutlet usahaId={id} tutup={() => setDialog(null)} />}
          {dialog?.jenis === 'ubahOutlet' && <FormOutlet usahaId={id} outlet={dialog.outlet} tutup={() => setDialog(null)} />}

          <FormUbah key={dialog?.jenis === 'ubah' ? 'ubah-buka' : 'ubah-tutup'} u={u} buka={dialog?.jenis === 'ubah'} tutup={() => setDialog(null)} proses={aksi.isPending} kirim={(body) =>
            aksi.mutate({ path: `/admin/usaha/${id}`, method: 'PATCH', body, pesan: 'Data usaha disimpan' })} />

          <FormBlokir
            key={dialog?.jenis === 'blokir' ? 'blokir-buka' : 'blokir-tutup'}
            buka={dialog?.jenis === 'blokir'}
            nama={u.nama}
            tutup={() => setDialog(null)}
            proses={aksi.isPending}
            kirim={(catatan) => aksi.mutate({ path: `/admin/usaha/${id}/blokir`, body: { catatan }, pesan: 'Usaha diblokir' })}
          />

          <FormHapus
            key={dialog?.jenis === 'hapus' ? 'hapus-buka' : 'hapus-tutup'}
            buka={dialog?.jenis === 'hapus'}
            nama={u.nama}
            tutup={() => setDialog(null)}
            proses={aksi.isPending}
            kirim={(konfirmasi) =>
              api(`/admin/usaha/${id}`, { method: 'DELETE', query: { konfirmasi_nama: konfirmasi } })
                .then(() => {
                  toast.success('Usaha dihapus')
                  qc.invalidateQueries({ queryKey: ['usaha'] })
                  qc.invalidateQueries({ queryKey: ['ringkasan'] })
                  navigate('/usaha')
                })
                .catch(galatToast)
            }
          />

          <Dialog
            buka={dialog?.jenis === 'resetPin'}
            tutup={() => setDialog(null)}
            judul={dialog?.jenis === 'resetPin' ? `Reset PIN ${dialog.pengguna.nama}?` : ''}
            isi="PIN lama tidak berlaku lagi. PIN baru hanya tampil sekali setelah ini."
          >
            <div className="flex justify-end gap-2">
              <Tombol varian="garis" onClick={() => setDialog(null)}>
                Batal
              </Tombol>
              <Tombol disabled={resetPin.isPending} onClick={() => dialog?.jenis === 'resetPin' && resetPin.mutate(dialog.pengguna)}>
                Reset PIN
              </Tombol>
            </div>
          </Dialog>

          <Dialog
            buka={dialog?.jenis === 'pinBaru'}
            tutup={() => setDialog(null)}
            judul={dialog?.jenis === 'pinBaru' ? `PIN baru ${dialog.pengguna.nama}` : ''}
            isi="Sampaikan langsung ke pengguna. PIN ini tidak bisa dilihat lagi setelah ditutup."
          >
            <p aria-label="PIN baru" className="rounded-xl bg-navy-50 py-4 text-center text-4xl font-bold tracking-[0.3em] text-navy-900 select-all">
              {dialog?.jenis === 'pinBaru' ? dialog.pin : ''}
            </p>
            <div className="mt-5 flex justify-end">
              <Tombol onClick={() => setDialog(null)}>Tutup</Tombol>
            </div>
          </Dialog>

          <Dialog
            buka={dialog?.jenis === 'keluarkan'}
            tutup={() => setDialog(null)}
            judul={dialog?.jenis === 'keluarkan' ? `Keluarkan ${dialog.nama}?` : ''}
            isi="Perangkat tidak bisa memperbarui sesi lagi dan harus dipasangkan ulang."
          >
            <div className="flex justify-end gap-2">
              <Tombol varian="garis" onClick={() => setDialog(null)}>
                Batal
              </Tombol>
              <Tombol
                disabled={aksi.isPending}
                onClick={() =>
                  dialog?.jenis === 'keluarkan' &&
                  aksi.mutate({ path: `/admin/usaha/${id}/perangkat/${dialog.id}/keluarkan`, pesan: 'Perangkat dikeluarkan' })
                }
              >
                Keluarkan
              </Tombol>
            </div>
          </Dialog>
        </>
      )}
    </div>
  )
}

function FormUbah({
  u,
  buka,
  tutup,
  proses,
  kirim,
}: {
  u: DetailUsaha
  buka: boolean
  tutup: () => void
  proses: boolean
  kirim: (body: Record<string, string>) => void
}) {
  const [f, setF] = useState({
    nama: u.nama,
    pemilik_nama: u.pemilik_nama ?? '',
    email: u.email ?? '',
    no_hp: u.no_hp ?? '',
    alamat: u.alamat ?? '',
  })
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value })

  function simpan() {
    const awal: Record<string, string> = {
      nama: u.nama,
      pemilik_nama: u.pemilik_nama ?? '',
      email: u.email ?? '',
      no_hp: u.no_hp ?? '',
      alamat: u.alamat ?? '',
    }
    const berubah = Object.fromEntries(Object.entries(f).filter(([k, v]) => v.trim() !== awal[k]).map(([k, v]) => [k, v.trim()]))
    if (Object.keys(berubah).length === 0) {
      toast.info('Tidak ada yang diubah')
      tutup()
      return
    }
    kirim(berubah)
  }

  return (
    <Dialog buka={buka} tutup={tutup} judul="Ubah data usaha">
      <div className="space-y-3.5">
        <Isian label="Nama usaha" value={f.nama} onChange={set('nama')} />
        <Isian label="Nama pemilik" value={f.pemilik_nama} onChange={set('pemilik_nama')} />
        <Isian label="Email" value={f.email} onChange={set('email')} />
        <Isian label="Nomor HP" value={f.no_hp} onChange={set('no_hp')} />
        <AreaTeks label="Alamat" value={f.alamat} onChange={set('alamat')} />
      </div>
      <div className="mt-5 flex justify-end gap-2">
        <Tombol varian="garis" onClick={tutup}>
          Batal
        </Tombol>
        <Tombol disabled={proses} onClick={simpan}>
          Simpan
        </Tombol>
      </div>
    </Dialog>
  )
}

function FormBlokir({ buka, nama, tutup, proses, kirim }: { buka: boolean; nama: string; tutup: () => void; proses: boolean; kirim: (c: string) => void }) {
  const [catatan, setCatatan] = useState('')
  const sah = catatan.trim().length >= 3
  return (
    <Dialog buka={buka} tutup={tutup} judul={`Blokir ${nama}?`} isi="Usaha tidak bisa masuk atau sinkron sampai blokir dibuka.">
      <AreaTeks label="Alasan (wajib)" value={catatan} onChange={(e) => setCatatan(e.target.value)} maxLength={300} />
      <div className="mt-5 flex justify-end gap-2">
        <Tombol varian="garis" onClick={tutup}>
          Batal
        </Tombol>
        <Tombol disabled={!sah || proses} onClick={() => kirim(catatan.trim())}>
          Blokir
        </Tombol>
      </div>
    </Dialog>
  )
}

function FormHapus({ buka, nama, tutup, proses, kirim }: { buka: boolean; nama: string; tutup: () => void; proses: boolean; kirim: (n: string) => void }) {
  const [ketik, setKetik] = useState('')
  return (
    <Dialog
      buka={buka}
      tutup={tutup}
      judul={`Hapus ${nama}?`}
      isi="Usaha, semua penggunanya, dan perangkatnya dinonaktifkan. Data transaksi tetap tersimpan. Nomor HP pengguna bisa dipakai mendaftar lagi."
    >
      <Isian label={`Ketik "${nama}" untuk melanjutkan`} value={ketik} onChange={(e) => setKetik(e.target.value)} />
      <div className="mt-5 flex justify-end gap-2">
        <Tombol varian="garis" onClick={tutup}>
          Batal
        </Tombol>
        <Tombol varian="bahaya" disabled={ketik !== nama || proses} onClick={() => kirim(ketik)}>
          Hapus
        </Tombol>
      </div>
    </Dialog>
  )
}
