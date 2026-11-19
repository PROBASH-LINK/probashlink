// Type-only copy of the first three lines of supabase/functions/ai-channel/protocol.ts.
// Vercel uploads exclude /supabase (.vercelignore), so app code cannot import that file.
// tests/security/public-marketplace-contact.test.mjs keeps these definitions identical.
export type Channel = 'whatsapp'|'facebook_1'|'facebook_2'|'ultramsg';
export type Binding = {channel:Channel;account_id:string;enabled:boolean;verified_at:string;webhook_verified_at:string|null};
export type Incoming = {channel:Channel;account_id:string;event_id:string;peer:string;name:string;text:string;event_time:string;message_type?:string;media?:Record<string,string|boolean>;routing?:{replyTo?:string;source?:string;click?:string;uncertain?:boolean}};
