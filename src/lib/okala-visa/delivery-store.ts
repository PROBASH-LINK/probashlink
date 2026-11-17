import 'server-only';
import {visaInboxSnapshot, type buildVisaNoticePlan} from './notice-plan';
import type {VisaDeliveryPorts} from './delivery';
export type VisaDeliveryStore = {rpc: (name: string, args: Record<string, unknown>) => PromiseLike<{data: unknown; error: unknown}>};
export function visaDeliveryLedger(store: VisaDeliveryStore, noticeId: string): Pick<VisaDeliveryPorts, 'begin' | 'finish'> {
  if (!/^[a-f0-9-]{36}$/.test(noticeId)) throw Error('INVALID_VISA_NOTICE_ID');
  return {
    async begin(key, hash, payloadText) {
      const payload = JSON.parse(payloadText) as ReturnType<typeof buildVisaNoticePlan>['payload'];
      const display = visaInboxSnapshot(payload);
      const r = await store.rpc('app_visa_delivery_begin_snapshot', {p_notice: noticeId, p_phone: payload.to, p_key: key, p_hash: hash, p_payload: payloadText, p_display: display});
      if (r.error || typeof r.data !== 'boolean') throw Error('VISA_BEGIN_UNCONFIRMED');
      return r.data;
    },
    async finish(key, state, providerId) {
      const r = await store.rpc('app_visa_delivery_finish', {p_key: key, p_state: state, p_provider: providerId});
      if (r.error || typeof r.data !== 'boolean') throw Error('VISA_FINISH_UNCONFIRMED');
      return r.data;
    },
  };
}
