export function centralCommunication(env:(key:string)=>string|undefined) {
  return (env('PROBASHLINK_COMMUNICATION_MODE') ?? env('PROBASHLINK_DATABASE_MODE')) === 'central';
}
