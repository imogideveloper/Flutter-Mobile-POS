import * as RadixDialog from '@radix-ui/react-dialog'
import clsx from 'clsx'
import { X } from 'lucide-react'
import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, TextareaHTMLAttributes } from 'react'

type VarianTombol = 'utama' | 'garis' | 'bahaya' | 'senyap'

const gayaTombol: Record<VarianTombol, string> = {
  utama: 'bg-gold-500 text-[#412402] hover:bg-gold-600 hover:text-white shadow-sm',
  garis: 'border border-line bg-white text-ink hover:border-navy-700 hover:text-navy-900',
  bahaya: 'border border-bad-fg/30 bg-white text-bad-fg hover:bg-bad-bg',
  senyap: 'text-navy-700 hover:bg-navy-100',
}

export function Tombol({
  varian = 'utama',
  className,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { varian?: VarianTombol }) {
  return (
    <button
      {...rest}
      className={clsx(
        'inline-flex items-center justify-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold transition',
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-500',
        'disabled:cursor-not-allowed disabled:opacity-50',
        gayaTombol[varian],
        className,
      )}
    />
  )
}

export function Kartu({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={clsx('rounded-2xl border border-line bg-white p-5 shadow-card', className)}>{children}</div>
}

type Nada = 'ok' | 'peringatan' | 'bahaya' | 'info' | 'netral'

const gayaLencana: Record<Nada, string> = {
  ok: 'bg-ok-bg text-ok-fg',
  peringatan: 'bg-warn-bg text-warn-fg',
  bahaya: 'bg-bad-bg text-bad-fg',
  info: 'bg-navy-100 text-navy-800',
  netral: 'bg-canvas text-muted',
}

export function Lencana({ nada = 'netral', children }: { nada?: Nada; children: ReactNode }) {
  return (
    <span className={clsx('inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold', gayaLencana[nada])}>
      {children}
    </span>
  )
}

const gayaIsian =
  'w-full rounded-xl border border-line bg-white px-3.5 py-2.5 text-sm text-ink placeholder:text-faint ' +
  'focus:border-navy-700 focus:outline-2 focus:outline-gold-500/60'

export function Isian({ label, galat, ...rest }: InputHTMLAttributes<HTMLInputElement> & { label: string; galat?: string }) {
  return (
    <label className="block text-sm">
      <span className="mb-1.5 block font-medium text-muted">{label}</span>
      <input {...rest} className={clsx(gayaIsian, rest.className)} />
      {galat && <span className="mt-1 block text-xs text-bad-fg">{galat}</span>}
    </label>
  )
}

export function AreaTeks({ label, ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement> & { label: string }) {
  return (
    <label className="block text-sm">
      <span className="mb-1.5 block font-medium text-muted">{label}</span>
      <textarea {...rest} className={clsx(gayaIsian, 'min-h-20', rest.className)} />
    </label>
  )
}

export function Kerangka({ className }: { className?: string }) {
  return <div className={clsx('animate-pulse rounded-xl bg-navy-100/70', className)} />
}

export function Kosong({ judul, isi }: { judul: string; isi?: string }) {
  return (
    <div className="rounded-2xl border border-dashed border-line bg-white/60 px-6 py-12 text-center">
      <p className="font-semibold text-ink">{judul}</p>
      {isi && <p className="mt-1 text-sm text-muted">{isi}</p>}
    </div>
  )
}

export function Galat({ pesan, ulangi }: { pesan: string; ulangi?: () => void }) {
  return (
    <div role="alert" className="rounded-2xl border border-bad-fg/20 bg-bad-bg px-6 py-8 text-center">
      <p className="text-sm text-bad-fg">{pesan}</p>
      {ulangi && (
        <Tombol varian="garis" className="mt-4" onClick={ulangi}>
          Coba lagi
        </Tombol>
      )}
    </div>
  )
}

export function KepalaHalaman({ judul, isi, aksi }: { judul: string; isi?: string; aksi?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-navy-900">{judul}</h1>
        {isi && <p className="mt-1 text-sm text-muted">{isi}</p>}
      </div>
      {aksi}
    </div>
  )
}

export function KartuAngka({ label, nilai, catatan }: { label: string; nilai: ReactNode; catatan?: string }) {
  return (
    <Kartu className="relative overflow-hidden">
      <div className="absolute inset-y-0 left-0 w-1 bg-gold-500" />
      <p className="text-sm font-medium text-muted">{label}</p>
      <p className="mt-1 text-3xl font-bold tracking-tight text-navy-900">{nilai}</p>
      {catatan && <p className="mt-1 text-xs text-faint">{catatan}</p>}
    </Kartu>
  )
}

export function Dialog({
  buka,
  tutup,
  judul,
  isi,
  children,
}: {
  buka: boolean
  tutup: () => void
  judul: string
  isi?: string
  children: ReactNode
}) {
  return (
    <RadixDialog.Root open={buka} onOpenChange={(b) => !b && tutup()}>
      <RadixDialog.Portal>
        <RadixDialog.Overlay className="fixed inset-0 z-40 bg-navy-950/50 backdrop-blur-[2px]" />
        <RadixDialog.Content className="muncul fixed top-1/2 left-1/2 z-50 w-[calc(100vw-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-2xl bg-white p-6 shadow-pop">
          <RadixDialog.Title className="pr-8 text-lg font-bold text-navy-900">{judul}</RadixDialog.Title>
          <RadixDialog.Description className={isi ? 'mt-1.5 text-sm text-muted' : 'sr-only'}>
            {isi ?? judul}
          </RadixDialog.Description>
          <RadixDialog.Close
            aria-label="Tutup"
            className="absolute top-4 right-4 rounded-full p-1.5 text-muted hover:bg-canvas"
          >
            <X size={18} />
          </RadixDialog.Close>
          <div className="mt-5">{children}</div>
        </RadixDialog.Content>
      </RadixDialog.Portal>
    </RadixDialog.Root>
  )
}
