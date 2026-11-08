import { AccessError } from '@/lib/security/access';
import { privateHeaders } from '@/lib/security/http';
import { requireAiOwner } from '@/lib/ai-center/server';
import { enterPlayground } from '@/lib/ai-center/playground';
import { readTeachingUpload } from '@/lib/ai-center/teaching-upload-file';
import { extractTeachingUpload } from '@/lib/ai-center/teaching-upload-server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const messages: Record<string, string> = {
  SIGN_IN_REQUIRED: 'সাইন ইন করে আবার চেষ্টা করুন।', ACCESS_DENIED: 'এই সুবিধা শুধু অনুমোদিত AI owner ব্যবহার করতে পারবেন।', INVALID_ORIGIN: 'অনুমোদিত অ্যাপ থেকে আবার চেষ্টা করুন।',
  TEACHING_UPLOAD_MULTIPART_REQUIRED: 'একটি ছবি বা PDF ফাইল দিন।', TEACHING_UPLOAD_INVALID_REQUEST: 'ফাইলটি আবার নির্বাচন করে চেষ্টা করুন।', TEACHING_UPLOAD_ONE_FILE_REQUIRED: 'একবারে শুধু একটি ছবি বা PDF দিন।',
  TEACHING_UPLOAD_TOO_LARGE: 'ফাইলের আকার ৩ MiB-এর বেশি হতে পারবে না।', REQUEST_TOO_LARGE: 'ফাইলের আকার ৩ MiB-এর বেশি হতে পারবে না।',
  TEACHING_UPLOAD_FORMAT: 'শুধু সঠিক JPEG, PNG বা PDF ফাইল দেওয়া যাবে।', TEACHING_UPLOAD_INVALID_FILE: 'ফাইলটি নষ্ট, password-সুরক্ষিত বা নিরাপদ পাঠসীমার বাইরে। নতুন করে PDF export করুন অথবা প্রয়োজনীয় পৃষ্ঠার পরিষ্কার ছবি দিন।',
  TEACHING_UPLOAD_PAGE_LIMIT: 'PDF-এ ১ থেকে ২০টি পৃষ্ঠা থাকতে হবে।', TEACHING_UPLOAD_IMAGE_DIMENSIONS: 'ছবির মাপ সর্বোচ্চ 8192 পিক্সেল এবং মোট 16 মেগাপিক্সেল হতে পারবে।',
  AI_RATE_LIMITED: 'একটু অপেক্ষা করে আবার চেষ্টা করুন; আগের AI কাজ চলমান থাকতে পারে।', AI_KEY_REQUIRED: 'আগে Gemini credential সেট করুন।', AI_MODEL_REQUIRED: 'আগে একটি Gemini model নির্বাচন করুন।', AI_SETTINGS_UNAVAILABLE: 'AI settings এখন পড়া যাচ্ছে না।',
  AI_CREDENTIAL_OR_MODEL_REJECTED: 'নির্বাচিত Gemini model বা credential দিয়ে এই ফাইল পড়া যায়নি।', AI_PROVIDER_UNAVAILABLE: 'Gemini এখন ফাইলটি পড়তে পারেনি বা সময় শেষ হয়েছে। আবার চেষ্টা করুন।',
  TEACHING_UPLOAD_PROVIDER_BLOCKED: 'Gemini এই ফাইলের জন্য নিরাপদ পাঠযোগ্য ফল দেয়নি। অন্য ফাইল দিন অথবা তথ্য নিজে লিখুন।', TEACHING_UPLOAD_INCOMPLETE: 'Gemini-এর উত্তর অসম্পূর্ণ ছিল; কোনো তথ্য ব্যবহার করা হয়নি। আবার চেষ্টা করুন।',
  TEACHING_UPLOAD_EXTRACTION_INVALID: 'AI নির্ভরযোগ্য কাঠামোয় তথ্য ফেরত দেয়নি; কোনো তথ্য ব্যবহার করা হয়নি। আবার চেষ্টা করুন।',
};
export async function POST(request: Request) {
  try {
    const context = await requireAiOwner(request);
    const release = enterPlayground(context.userId);
    try {
      const file = await readTeachingUpload(request);
      const result = await extractTeachingUpload(context, file);
      return Response.json(result, { headers: privateHeaders });
    } finally { release(); }
  } catch (error) {
    const known = error instanceof AccessError;
    const status = known ? error.status : 503;
    const code = known && status === 401 ? 'SIGN_IN_REQUIRED' : known && status === 403 ? (error.code === 'INVALID_ORIGIN' ? 'INVALID_ORIGIN' : 'ACCESS_DENIED') : known && messages[error.code] ? error.code : 'TEACHING_UPLOAD_UNAVAILABLE';
    return Response.json({ error: code, message: messages[code] || 'ফাইল পড়া এখন সম্ভব হয়নি। কিছুক্ষণ পরে আবার চেষ্টা করুন।' }, { status, headers: privateHeaders });
  }
}
