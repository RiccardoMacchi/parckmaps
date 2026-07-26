// =====================================================================
// Elaborazione client-side delle foto dei parchi prima dell'upload:
// - validazione formato e dimensione;
// - ridimensionamento + compressione;
// - thumbnail;
// - ri-encoding via canvas: i metadati EXIF (inclusa la posizione GPS)
//   vengono eliminati, non arrivano mai allo storage.
// =====================================================================

export const PHOTO_ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
export const PHOTO_MAX_INPUT_BYTES = 10 * 1024 * 1024; // 10 MB in ingresso
const FULL_MAX_PX = 1600;
const THUMB_MAX_PX = 360;
const JPEG_QUALITY = 0.82;

export class PhotoValidationError extends Error {
  code: 'invalid_type' | 'too_large' | 'decode_failed';
  constructor(code: PhotoValidationError['code'], message: string) {
    super(message);
    this.code = code;
    this.name = 'PhotoValidationError';
  }
}

async function decode(file: File): Promise<ImageBitmap> {
  try {
    return await createImageBitmap(file);
  } catch {
    throw new PhotoValidationError('decode_failed', 'Immagine non leggibile');
  }
}

function resizeToBlob(bitmap: ImageBitmap, maxPx: number): Promise<Blob> {
  const scale = Math.min(1, maxPx / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, width, height);
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) =>
        blob
          ? resolve(blob)
          : reject(new PhotoValidationError('decode_failed', 'Compressione fallita')),
      'image/jpeg',
      JPEG_QUALITY
    );
  });
}

export interface ProcessedPhoto {
  full: Blob; // JPEG ridimensionato, senza EXIF
  thumbnail: Blob; // JPEG piccolo per liste/anteprime
}

export async function processParkPhoto(file: File): Promise<ProcessedPhoto> {
  if (!PHOTO_ALLOWED_TYPES.includes(file.type)) {
    throw new PhotoValidationError('invalid_type', 'Formato non supportato (JPEG, PNG o WebP)');
  }
  if (file.size > PHOTO_MAX_INPUT_BYTES) {
    throw new PhotoValidationError('too_large', 'Immagine troppo grande (max 10 MB)');
  }
  const bitmap = await decode(file);
  try {
    const [full, thumbnail] = await Promise.all([
      resizeToBlob(bitmap, FULL_MAX_PX),
      resizeToBlob(bitmap, THUMB_MAX_PX),
    ]);
    return { full, thumbnail };
  } finally {
    bitmap.close();
  }
}
