"""Penyeragaman nomor HP Indonesia: semua bentuk (0812..., +62812..., 62812...,
812...) menjadi satu bentuk baku `62812...`. Dipakai di OTP, pendaftaran, dan
form karyawan supaya orang yang sama tidak lolos dua kali dengan format berbeda."""

import re


def normalisasi_no_hp(nilai: str) -> str:
    digit = re.sub(r"\D", "", nilai)
    if digit.startswith("62"):
        nasional = digit[2:]
    else:
        nasional = digit
    return "62" + nasional.lstrip("0")


def varian_no_hp(nilai: str) -> list[str]:
    """Semua bentuk yang mungkin tersimpan di data lama untuk nomor yang sama."""
    baku = normalisasi_no_hp(nilai)
    nasional = baku[2:]
    return [baku, "0" + nasional, nasional, "+" + baku]
