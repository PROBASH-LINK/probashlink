export const GROUP_IMAGE_MAX_BYTES = 4 * 1024 * 1024;
export const GROUP_IMAGE_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export type GroupImageMimeType = (typeof GROUP_IMAGE_MIME_TYPES)[number];

export type GroupImage = {
  id: string;
  message_id: string;
  mime_type: GroupImageMimeType;
  file_name: string;
  byte_size: number;
};

export function groupImageFileError(file: { type: string; size: number }): string | null {
  if (!(GROUP_IMAGE_MIME_TYPES as readonly string[]).includes(file.type)) {
    return 'Choose a JPEG, PNG or WebP image.';
  }
  if (!Number.isSafeInteger(file.size) || file.size <= 0) return 'Choose an image that is not empty.';
  if (file.size > GROUP_IMAGE_MAX_BYTES) return 'The image must be 4 MB or smaller.';
  return null;
}

export function isGroupImageUuid(value: unknown): value is string {
  return typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}
