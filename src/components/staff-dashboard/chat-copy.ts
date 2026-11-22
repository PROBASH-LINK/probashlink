// Presentation-only labels for the Staff Customer Chat. Every visible word follows the chosen language;
// raw channel ids, delivery states and interaction states from the data stay untouched.
export type Lang='bn'|'en';
const pick=(lang:Lang,bn:string,en:string)=>lang==='bn'?bn:en;

export const channelName=(id:string,lang:Lang)=>({
  business:pick(lang,'হোয়াটসঅ্যাপ ক্লাউড API','WhatsApp Cloud API'),
  whatsapp:pick(lang,'হোয়াটসঅ্যাপ','WhatsApp'),
  messenger:pick(lang,'মেসেঞ্জার','Messenger'),
  group:pick(lang,'স্টাফ গ্রুপ','Staff Group'),
  comments:pick(lang,'পেজ কমেন্ট','Page Comments'),
  calling:pick(lang,'হোয়াটসঅ্যাপ API কলিং','WhatsApp API Calling'),
} as Record<string,string>)[id]??id;

export const mockTag=(lang:Lang)=>pick(lang,'মক','MOCK');

export const deliveryLabel=(status:string,lang:Lang)=>({
  queued:pick(lang,'সারিতে','Queued'),sending:pick(lang,'পাঠানো হচ্ছে','Sending'),sent:pick(lang,'পাঠানো হয়েছে','Sent'),
  delivered:pick(lang,'পৌঁছেছে','Delivered'),read:pick(lang,'দেখা হয়েছে','Seen'),failed:pick(lang,'ব্যর্থ','Failed'),
  uncertain:pick(lang,'অনিশ্চিত','Uncertain'),
} as Record<string,string>)[status]??status;

export const interactionState=(state:string,lang:Lang)=>({
  open:pick(lang,'খোলা','Open'),edited:pick(lang,'সম্পাদিত','Edited'),removed:pick(lang,'মুছে ফেলা','Removed'),
  replied:pick(lang,'উত্তর দেওয়া','Replied'),hidden:pick(lang,'লুকানো','Hidden'),
  ringing:pick(lang,'ইনকামিং রিং','Incoming ring'),active:pick(lang,'চলছে','Active'),ended:pick(lang,'শেষ','Ended'),
  rejected:pick(lang,'প্রত্যাখ্যাত','Declined'),missed:pick(lang,'মিস কল','Missed call'),uncertain:pick(lang,'অনিশ্চিত','Uncertain'),
  confirmed:pick(lang,'নিশ্চিত','Confirmed'),pending:pick(lang,'অপেক্ষমাণ','Pending'),failed:pick(lang,'ব্যর্থ','Failed'),
} as Record<string,string>)[state]??state;

export const attachmentLabel=(type:string,lang:Lang)=>({
  image:pick(lang,'ছবি','Image'),document:pick(lang,'নথি','Document'),audio:pick(lang,'অডিও','Audio'),video:pick(lang,'ভিডিও','Video'),
  sticker:pick(lang,'স্টিকার','Sticker'),file:pick(lang,'ফাইল','File'),
} as Record<string,string>)[type]??type;
