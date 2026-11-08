import manifest from './template-manifest.json';

/** A reviewed draft must not enable outbound delivery. Activation requires the
 * exact provider-approved definition in the release manifest. The worker also
 * checks current approval and the component hash directly with Meta. */
export function fingerScheduleTemplateReady():boolean {
 const definition=(manifest as Record<string,{status:string;componentsSha256:string}>).alislah_finger_schedule;
 return definition?.status==='APPROVED'&&/^[a-f0-9]{64}$/.test(definition.componentsSha256);
}
