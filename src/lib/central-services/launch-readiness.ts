import type {CentralConfig} from './contracts';
export function centralLaunchReadiness(config: CentralConfig) {
 const missingRates=(['medical','takamul','manpower'] as const).filter(id=>{
  const rate=config.rates[id];return !rate||!Number.isSafeInteger(rate.amountMinor)||rate.amountMinor<=0||typeof rate.version!=='string'||!rate.version.trim();
 });
 const clinic=!!(config.clinic?.name?.trim()&&config.clinic.address?.trim()&&config.clinic.reportingInstructions?.trim()&&config.contact?.trim());
 const destination=config.notificationDestinationConfigured===true;
 return {missingRates,clinic,destination,configurationComplete:missingRates.length===0&&clinic&&destination,
  serviceEnabled:config.featureEnabled===true,enforcementEnabled:config.enforcementEnabled===true,dispatchEnabled:config.dispatchEnabled===true};
}
