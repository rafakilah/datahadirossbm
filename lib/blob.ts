import "server-only";

/** Penyimpanan bukti aktif kalau Blob store terhubung: token lama atau store ID (login OIDC Vercel). */
export function storageAktif(): boolean {
  return Boolean(process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID);
}
