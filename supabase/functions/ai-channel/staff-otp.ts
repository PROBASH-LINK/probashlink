type Target={staff_id:number;user_id:string|null;phone:string;needs_phone:boolean};
type Dependencies={prepare:(phone:string)=>Promise<Target>;create:(phone:string,staffId:number)=>Promise<{id:string}>;attach:(id:string,phone:string)=>Promise<void>;bind:(phone:string,id:string)=>Promise<void>;send:(phone:string)=>Promise<void>};
export async function requestStaffOtp(phone:unknown,deps:Dependencies){
 if(typeof phone!=='string'||!/^8801[3-9][0-9]{8}$/.test(phone))throw Error('INVALID_PHONE');
 const target=await deps.prepare(phone);
 if(target.phone!==phone)throw Error('RECIPIENT_MISMATCH');
 let id=target.user_id;
 if(!id){const created=await deps.create(phone,target.staff_id);id=created.id;if(!id)throw Error('ACCOUNT_NOT_CREATED');}
 else if(target.needs_phone)await deps.attach(id,phone);
 await deps.bind(phone,id);
 await deps.send(phone);
 return {success:true};
}






