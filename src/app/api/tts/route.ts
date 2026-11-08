import { requirePermission, accessFailure, AccessError } from '@/lib/security/access';
import { privateHeaders, readJson, textField } from '@/lib/security/http';
export async function POST(request: Request) {
  try {
    await requirePermission('ai.speech',request);
    const body=await readJson(request);const text=textField(body.text,1000);
    if(process.env.AI_SPEECH_ENABLED!=='true' || !process.env.GOOGLE_API_KEY)throw new AccessError(503,'SPEECH_NOT_CONFIGURED');
    const response=await fetch('https://texttospeech.googleapis.com/v1/text:synthesize',{
      method:'POST',headers:{'Content-Type':'application/json','X-Goog-Api-Key':process.env.GOOGLE_API_KEY},
      body:JSON.stringify({input:{text},voice:{languageCode:'bn-IN',name:'bn-IN-Wavenet-A'},audioConfig:{audioEncoding:'MP3',speakingRate:0.95}}),
      cache:'no-store',signal:AbortSignal.timeout(10000),redirect:'error',
    });
    if(!response.ok)throw new AccessError(502,'SPEECH_PROVIDER_UNAVAILABLE');
    const data=await response.json();
    if(typeof data.audioContent!=='string')throw new AccessError(502,'INVALID_SPEECH_RESPONSE');
    return Response.json({audioContent:data.audioContent},{headers:privateHeaders});
  }catch(error){return accessFailure(error);}
}
