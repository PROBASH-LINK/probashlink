import { AccessError } from '@/lib/security/access';
import { createDashboardReader } from '@/lib/security/dashboard-reader';
import { privateHeaders, readJson } from '@/lib/security/http';
import { PassportInputError, passportLookupInput } from '@/lib/tools/passport';
import { lookupPassport } from '@/lib/tools/passport-server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const messages: Record<string, string> = {
  INVALID_PASSPORT_NUMBER: 'শুধু সঠিক passport number লিখুন; নাম বা একাধিক নম্বর দিয়ে খোঁজা যাবে না।',
  PASSPORT_NOT_FOUND: 'আপনার অনুমতিপ্রাপ্ত রেকর্ডে এই passport পাওয়া যায়নি।',
  PASSPORT_AMBIGUOUS: 'এই নম্বরে একাধিক রেকর্ড পাওয়া গেছে। অফিসে রেকর্ড যাচাই না হওয়া পর্যন্ত তথ্য দেখানো যাচ্ছে না।',
  SIGN_IN_REQUIRED: 'আবার sign in করে চেষ্টা করুন।',
  ACCESS_DENIED: 'এই তথ্য দেখার অনুমতি পাওয়া যায়নি।',
  INVALID_ORIGIN: 'ওয়েবসাইটের নিজস্ব পেজ থেকে আবার চেষ্টা করুন।',
  INVALID_JSON: 'সঠিক passport number দিয়ে আবার চেষ্টা করুন।',
  JSON_REQUIRED: 'সঠিক passport number দিয়ে আবার চেষ্টা করুন।',
  REQUEST_TOO_LARGE: 'অনুরোধটি বেশি বড়। শুধু passport number দিন।',
  PASSPORT_DATA_UNAVAILABLE: 'এখন passport তথ্য যাচাই করা যাচ্ছে না। একটু পরে আবার চেষ্টা করুন।',
};

export async function POST(request: Request) {
  try {
    // Authenticate and derive row scope before accepting the lookup body.
    const read = await createDashboardReader(request);
    const passportNumber = passportLookupInput(await readJson(request, 1024));
    return Response.json(await lookupPassport(read, passportNumber), { headers: privateHeaders });
  } catch (error) {
    let status = 503, code = 'PASSPORT_DATA_UNAVAILABLE';
    if (error instanceof PassportInputError) { status = 400; code = 'INVALID_PASSPORT_NUMBER'; }
    else if (error instanceof AccessError) {
      if (error.status === 401) { status = 401; code = 'SIGN_IN_REQUIRED'; }
      else if (error.status === 403) { status = 403; code = error.code === 'INVALID_ORIGIN' ? error.code : 'ACCESS_DENIED'; }
      else if (Object.hasOwn(messages, error.code)) { status = error.status; code = error.code; }
    }
    return Response.json({ error: code, message: messages[code] }, { status, headers: privateHeaders });
  }
}
