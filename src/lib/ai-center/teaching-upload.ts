/** Client-safe upload contract. Uploading never prepares, saves, or approves knowledge. */
export const TEACHING_UPLOAD_MAX_BYTES = 3 * 1024 * 1024;
export const TEACHING_UPLOAD_MAX_PDF_PAGES = 20;
export const TEACHING_UPLOAD_ACCEPT = 'application/pdf,image/jpeg,image/png';
export type TeachingUploadMime = 'application/pdf' | 'image/jpeg' | 'image/png';
export type TeachingUploadExtraction = {
  status: 'ready' | 'needs_review' | 'blocked' | 'unreadable';
  text: string;
  warnings: string[];
  source: { name: string; mimeType: TeachingUploadMime; pageCount: number };
  /** Model-reported references, not proof that every page was read correctly. */
  pagesUsed: number[];
};
