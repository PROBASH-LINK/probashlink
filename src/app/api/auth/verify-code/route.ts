// Retired legacy endpoint: absent from the verified production source.
// Current sign-in, sign-out and documents use the Supabase session and membership guards.
export const dynamic='force-dynamic';
export function POST(){
 return Response.json({error:'ENDPOINT_RETIRED'},{status:410,headers:{
  'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex, nofollow',
 }});
}
