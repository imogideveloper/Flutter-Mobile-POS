"""Peran dan izin akun Administrator Imogi (platform, bukan karyawan toko).

Peran disimpan di `akun_admin.peran`; matriks izin ada di sini (kode) supaya
mudah diuji dan perubahan peran langsung berlaku di request berikutnya."""

PERAN_SUPERADMIN = "superadmin"
PERAN_DUKUNGAN = "dukungan"
PERAN_PEMBACA = "pembaca"
SEMUA_PERAN = (PERAN_SUPERADMIN, PERAN_DUKUNGAN, PERAN_PEMBACA)

# Kode izin: modul.aksi
IZIN_USAHA_LIHAT = "usaha.lihat"
IZIN_USAHA_UBAH = "usaha.ubah"  # ubah data usaha, nonaktifkan/blokir, hapus
IZIN_LANGGANAN_KELOLA = "langganan.kelola"
IZIN_PAKET_KELOLA = "paket.kelola"
IZIN_PLATFORM_UBAH = "platform.ubah"
IZIN_DUKUNGAN_AKSI = "dukungan.aksi"  # reset PIN pemilik, buka kunci akun
IZIN_AUDIT_LIHAT = "audit.lihat"
IZIN_ADMIN_KELOLA = "admin.kelola"  # tambah/ubah/nonaktifkan akun admin

IZIN_PER_PERAN: dict[str, frozenset[str]] = {
    PERAN_SUPERADMIN: frozenset(
        {
            IZIN_USAHA_LIHAT,
            IZIN_USAHA_UBAH,
            IZIN_LANGGANAN_KELOLA,
            IZIN_PAKET_KELOLA,
            IZIN_PLATFORM_UBAH,
            IZIN_DUKUNGAN_AKSI,
            IZIN_AUDIT_LIHAT,
            IZIN_ADMIN_KELOLA,
        }
    ),
    # Tim dukungan: membantu pelanggan (lihat, reset PIN, audit) tanpa menyentuh
    # tagihan, paket, pengaturan platform, atau akun admin lain.
    PERAN_DUKUNGAN: frozenset({IZIN_USAHA_LIHAT, IZIN_DUKUNGAN_AKSI, IZIN_AUDIT_LIHAT}),
    PERAN_PEMBACA: frozenset({IZIN_USAHA_LIHAT, IZIN_AUDIT_LIHAT}),
}


def punya_izin_admin(peran: str, izin: str) -> bool:
    return izin in IZIN_PER_PERAN.get(peran, frozenset())
