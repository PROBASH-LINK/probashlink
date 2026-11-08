export const PASSWORD_MIN_LENGTH=6;
export const PASSWORD_MAX_LENGTH=128;
export function passwordSetupValidation(password:string,confirm:string){
 if(password.length<PASSWORD_MIN_LENGTH||password.length>PASSWORD_MAX_LENGTH)return `Use a password between ${PASSWORD_MIN_LENGTH} and ${PASSWORD_MAX_LENGTH} characters.`;
 if(password!==confirm)return 'The passwords do not match. Please enter the same password in both fields.';
 return '';
}
export async function withSetupDeadline<T>(work:Promise<T>,milliseconds=25000):Promise<T>{
 let timer:ReturnType<typeof setTimeout>|undefined;
 try{return await Promise.race([work,new Promise<never>((_,reject)=>{timer=setTimeout(()=>reject(new Error('SETUP_TIMEOUT')),milliseconds);})]);}
 finally{if(timer)clearTimeout(timer);}
}
export function passwordSaveError(error:unknown){
 const code=(error as {code?:string})?.code;
 if(code==='same_password')return 'Choose a new password that is different from your current password.';
 if(code==='weak_password')return 'Choose a stronger password. Try a longer, unique combination of words, numbers and symbols.';
 if(code==='over_request_rate_limit')return 'Too many attempts. Please wait a moment before trying again.';
 return 'Your password could not be saved. Please try again, or request a new setup link from your administrator.';
}
