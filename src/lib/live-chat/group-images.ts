import { isCompanyId, type CompanyId } from '@/lib/companies/catalog';
import type { GroupMessage } from '@/components/live-chat/StaffGroup';
import { groupImageFileError, isGroupImageUuid, type GroupImage } from './group-image-policy';

export type { GroupImage } from './group-image-policy';

export class GroupImageSendError extends Error {
  constructor(message: string, readonly editable: boolean, readonly confirmsNotPosted = false) {
    super(message);
    this.name = 'GroupImageSendError';
  }
}

export function groupImageCompany(workspace?: { groupCompany?: CompanyId }): CompanyId | null {
  return workspace ? (isCompanyId(workspace.groupCompany) ? workspace.groupCompany : null) : 'alislah';
}

function endpoint(company: CompanyId): string {
  if (!isCompanyId(company)) throw Error('Could not verify the company for this image.');
  return `/api/staff-group/images?${new URLSearchParams({ company })}`;
}

function imageRecord(value: unknown): value is GroupImage {
  if (!value || typeof value !== 'object') return false;
  const image = value as GroupImage;
  return isGroupImageUuid(image.id) && isGroupImageUuid(image.message_id)
    && typeof image.file_name === 'string' && image.file_name.length > 0
    && groupImageFileError({ type: image.mime_type, size: image.byte_size }) === null;
}

function messageRecord(value: unknown): value is GroupMessage {
  if (!value || typeof value !== 'object') return false;
  const message = value as GroupMessage;
  return isGroupImageUuid(message.id) && Number.isSafeInteger(message.sequence_id)
    && typeof message.body === 'string' && typeof message.sender_name === 'string'
    && typeof message.sender_user_id === 'string' && typeof message.created_at === 'string'
    && Number.isFinite(Date.parse(message.created_at));
}

export function groupImageSource(company: CompanyId, id: string): string {
  if (!isCompanyId(company) || !isGroupImageUuid(id)) throw Error('Could not verify this image.');
  return `/api/staff-group/images/${encodeURIComponent(id)}?${new URLSearchParams({ company })}`;
}

/** IDs are message IDs. Each response is checked against its requested company and messages. */
export async function listGroupImages(company: CompanyId, messageIds: string[], signal?: AbortSignal): Promise<GroupImage[]> {
  const url = endpoint(company);
  const ids = [...new Set(messageIds)];
  if (ids.some(id => !isGroupImageUuid(id))) throw Error('Could not verify image attachments.');
  const images: GroupImage[] = [];
  for (let index = 0; index < ids.length; index += 50) {
    const batch = ids.slice(index, index + 50);
    const response = await fetch(`${url}&${new URLSearchParams({ ids: batch.join(',') })}`, { cache: 'no-store', signal });
    if (!response.ok) throw Error('Image attachments could not load. Please retry.');
    const data: unknown = await response.json();
    if (!data || typeof data !== 'object') throw Error('Could not verify image attachments.');
    const payload = data as { company?: unknown; images?: unknown };
    if (payload.company !== company || !Array.isArray(payload.images) || payload.images.length > batch.length
      || !payload.images.every(image => imageRecord(image) && batch.includes(image.message_id))) {
      throw Error('Could not verify image attachments.');
    }
    images.push(...payload.images);
  }
  if (new Set(images.map(image => image.id)).size !== images.length
    || new Set(images.map(image => image.message_id)).size !== images.length) {
    throw Error('Could not verify image attachments.');
  }
  return images;
}

export async function sendGroupImage(company: CompanyId, file: File, body: string, requestId: string): Promise<{ message: GroupMessage; image: GroupImage }> {
  const url = endpoint(company);
  const validation = groupImageFileError(file);
  if (validation) throw new GroupImageSendError(validation, true);
  if (!isGroupImageUuid(requestId) || body.length > 4000) throw new GroupImageSendError('The image caption is not valid.', true);
  const form = new FormData();
  form.set('file', file);
  form.set('body', body);
  form.set('requestId', requestId);
  let response: Response;
  try {
    response = await fetch(url, { method: 'POST', body: form, cache: 'no-store', signal: AbortSignal.timeout(60000) });
  } catch {
    throw new GroupImageSendError('Image send is not confirmed. Retry to check its status.', false);
  }
  if (!response.ok) {
    const failure: { error?: unknown } | null = await response.json().catch(() => null);
    const confirmsNotPosted = response.status === 410 && failure?.error === 'IMAGE_UPLOAD_EXPIRED';
    const editable = [400, 401, 403, 413, 415].includes(response.status) || confirmsNotPosted;
    const message = response.status === 413 ? 'The image must be 4 MB or smaller.'
      : response.status === 415 && failure?.error === 'INVALID_IMAGE_CONTENT' ? 'This image could not be opened. Choose a valid JPEG, PNG or WebP image (up to 24 megapixels).'
      : response.status === 415 ? 'Choose a JPEG, PNG or WebP image.'
      : confirmsNotPosted ? 'This unsent image draft has expired. Select the image again to send it.'
      : response.status === 401 || response.status === 403 ? 'You do not currently have access to send to this Staff Group.'
      : editable ? 'The image could not be accepted. Check the file and caption, then retry.'
      : 'Image send is not confirmed. Retry the same image to check its status.';
    throw new GroupImageSendError(message, editable, confirmsNotPosted);
  }
  let payload: { company?: unknown; message?: unknown; image?: unknown };
  try { payload = await response.json(); } catch {
    throw new GroupImageSendError('Image send is not confirmed. Retry to check its status.', false);
  }
  if (!payload || payload.company !== company || !messageRecord(payload.message)
    || !imageRecord(payload.image) || payload.image.message_id !== payload.message.id) {
    throw new GroupImageSendError('Image send is not confirmed. Retry to check its status.', false);
  }
  return { message: payload.message, image: payload.image };
}
