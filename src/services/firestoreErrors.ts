import { auth } from '../firebase';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  // Rincian teknis cukup di konsol; yang tampil di layar harus bisa dibaca pelapor.
  const kode = (error as { code?: string } | null)?.code ?? '';
  throw new Error(
    kode === 'permission-denied'
      ? 'Permintaan ditolak. Muat ulang halaman lalu coba lagi. Bila tetap gagal, hubungi admin sekolah.'
      : kode === 'resource-exhausted'
        ? 'Kuota harian aplikasi sedang penuh. Silakan coba lagi besok atau hubungi admin sekolah.'
        : 'Tidak dapat terhubung ke server. Periksa koneksi internet lalu coba lagi.',
    { cause: error },
  );
}
