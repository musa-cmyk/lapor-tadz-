export const MAX_IMAGE_BYTES = 300 * 1024; // 300 KB

export interface CompressedImageResult {
  namaFile: string;
  mimeType: 'image/jpeg' | 'image/webp' | 'image/png';
  sizeBytes: number;
  originalBytes: number;
  dataUrl: string;
}

function estimateBase64Bytes(dataUrl: string): number {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) return dataUrl.length;
  const b64 = dataUrl.slice(commaIdx + 1);
  const padding = b64.endsWith('==') ? 2 : b64.endsWith('=') ? 1 : 0;
  return Math.floor((b64.length * 3) / 4) - padding;
}

function loadImageElement(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error(`Gagal membaca gambar ${file.name}.`));
    };
    img.src = objectUrl;
  });
}

export async function compressImageTo300KB(file: File): Promise<CompressedImageResult> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Hanya file gambar (JPG, PNG, WEBP) yang diperbolehkan.');
  }

  const img = await loadImageElement(file);
  const maxDimensions = [1400, 1100, 860, 680, 520];
  const qualities = [0.82, 0.7, 0.58, 0.45, 0.34, 0.25];

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Browser tidak mendukung kompresi gambar.');
  }

  let bestDataUrl = '';
  let bestBytes = Infinity;

  for (const maxDim of maxDimensions) {
    const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
    const targetW = Math.max(1, Math.round(img.width * scale));
    const targetH = Math.max(1, Math.round(img.height * scale));
    canvas.width = targetW;
    canvas.height = targetH;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, targetW, targetH);
    ctx.drawImage(img, 0, 0, targetW, targetH);

    for (const q of qualities) {
      const candidate = canvas.toDataURL('image/jpeg', q);
      const bytes = estimateBase64Bytes(candidate);
      if (bytes < bestBytes) {
        bestBytes = bytes;
        bestDataUrl = candidate;
      }
      if (bytes <= MAX_IMAGE_BYTES) {
        return {
          namaFile: file.name.slice(0, 115),
          mimeType: 'image/jpeg',
          sizeBytes: bytes,
          originalBytes: file.size,
          dataUrl: candidate,
        };
      }
    }
  }

  if (bestBytes <= MAX_IMAGE_BYTES && bestDataUrl) {
    return {
      namaFile: file.name.slice(0, 115),
      mimeType: 'image/jpeg',
      sizeBytes: bestBytes,
      originalBytes: file.size,
      dataUrl: bestDataUrl,
    };
  }

  throw new Error(`Gambar ${file.name} terlalu besar dan gagal dikompresi di bawah 300 KB.`);
}
