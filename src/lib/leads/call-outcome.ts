export const connectedOutcomes = new Set(['Talked Successfully','Interested','Will Visit Office','Not Interested']);
export function nextLeadStatus(outcome:string,current:string){
 if(!connectedOutcomes.has(outcome))return current;
 return outcome==='Talked Successfully'?'Contacted':outcome;
}
