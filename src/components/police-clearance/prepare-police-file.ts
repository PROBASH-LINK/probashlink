const imageTypes = new Set(['image/jpeg', 'image/png', 'image/webp']);

export type PoliceDecodedImage = {source: CanvasImageSource; width: number; height: number; close: () => void};
export type PoliceImageCodec = {
  decode: (file: File) => Promise<PoliceDecodedImage>;
  encode: (image: PoliceDecodedImage, width: number, height: number, quality: number) => Promise<Blob>;
};

const browserCodec: PoliceImageCodec = {
  async decode(file) {
    if (typeof createImageBitmap === 'function') {
      try {
        const bitmap = await createImageBitmap(file, {imageOrientation: 'from-image'});
        return {source: bitmap, width: bitmap.width, height: bitmap.height, close: () => bitmap.close()};
      } catch { /* Older browsers can still decode through an image element. */ }
    }
    const url = URL.createObjectURL(file), image = new Image();
    try {
      await new Promise<void>((resolve, reject) => {image.onload = () => resolve(); image.onerror = () => reject(Error('POLICE_IMAGE_UNREADABLE')); image.src = url;});
      return {source: image, width: image.naturalWidth, height: image.naturalHeight, close: () => URL.revokeObjectURL(url)};
    } catch (cause) {URL.revokeObjectURL(url); throw cause;}
  },
  async encode(image, width, height, quality) {
    const canvas = document.createElement('canvas'); canvas.width = width; canvas.height = height;
    try {
      const context = canvas.getContext('2d'); if (!context) throw Error('POLICE_IMAGE_UNREADABLE');
      context.fillStyle = '#fff'; context.fillRect(0, 0, width, height);
      context.imageSmoothingEnabled = true; context.imageSmoothingQuality = 'high';
      context.drawImage(image.source, 0, 0, width, height);
      return await new Promise<Blob>((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(Error('POLICE_IMAGE_UNREADABLE')), 'image/jpeg', quality));
    } finally {canvas.width = 0; canvas.height = 0;}
  },
};

/** Prepare only new Police uploads. Existing canonical passenger files are untouched. */
export async function preparePoliceFile(file: File, options: {maxBytes: number; allowPdf: boolean}, codec: PoliceImageCodec = browserCodec): Promise<File> {
  if (!Number.isSafeInteger(options.maxBytes) || options.maxBytes < 1 || file.size < 1 || (!imageTypes.has(file.type) && !(options.allowPdf && file.type === 'application/pdf'))) throw Error('POLICE_INVALID_FILE');
  if (file.size <= options.maxBytes) return file;
  if (file.type === 'application/pdf') throw Error('POLICE_PDF_TOO_LARGE');
  let image: PoliceDecodedImage;
  try {image = await codec.decode(file);} catch {throw Error('POLICE_IMAGE_UNREADABLE');}
  try {
    if (!Number.isFinite(image.width) || !Number.isFinite(image.height) || image.width < 1 || image.height < 1) throw Error('POLICE_IMAGE_UNREADABLE');
    const longest = Math.max(image.width, image.height);
    // Preserve aspect ratio and avoid aggressive quality/dimension loss for document text.
    const edges = [...new Set([4096, 3600, 3200, 2800, 2400].map(edge => Math.min(edge, longest)))];
    for (const edge of edges) {
      const scale = edge / longest, width = Math.max(1, Math.round(image.width * scale)), height = Math.max(1, Math.round(image.height * scale));
      for (const quality of [0.94, 0.9, 0.86, 0.82]) {
        let blob: Blob; try {blob = await codec.encode(image, width, height, quality);} catch {throw Error('POLICE_IMAGE_UNREADABLE');}
        if (blob.type === 'image/jpeg' && blob.size > 0 && blob.size <= options.maxBytes) {
          const stem = file.name.replace(/\.[^.]*$/, '').replace(/[\u0000-\u001f\u007f/\\]/g, '_').slice(0, 120) || 'document';
          return new File([blob], `${stem}.jpg`, {type: 'image/jpeg', lastModified: file.lastModified});
        }
      }
    }
    throw Error('POLICE_IMAGE_TOO_LARGE');
  } finally {image.close();}
}

export function policeFileErrorMessage(code: string, language: 'en' | 'bn'): string | null {
  const messages: Record<string, [string, string]> = {
    POLICE_INVALID_FILE: ['ফাইলটি নেওয়া যায়নি। একটি পরিষ্কার ছবি বা অনুমোদিত PDF বেছে নিন।', 'This file could not be accepted. Choose a clear image or a supported PDF.'],
    POLICE_PDF_TOO_LARGE: ['PDF-টি ৪ এমবির বেশি। ৪ এমবি বা তার কম আকারের PDF দিন।', 'This PDF is larger than 4 MB. Choose a PDF of 4 MB or less.'],
    POLICE_IMAGE_UNREADABLE: ['ছবিটি খোলা যায়নি। অন্য একটি পরিষ্কার ছবি বেছে নিন।', 'This image could not be opened. Choose another clear image.'],
    POLICE_IMAGE_TOO_LARGE: ['ছবিটি পরিষ্কার রেখে প্রস্তুত করা যায়নি। কাছ থেকে তোলা পরিষ্কার ছবি দিন।', 'This image could not be prepared clearly. Choose a clear, closer photo.'],
  };
  return messages[code]?.[language === 'bn' ? 0 : 1] ?? null;
}
