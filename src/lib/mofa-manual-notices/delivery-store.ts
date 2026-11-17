import 'server-only';
import {manualFingerInboxSnapshot, type buildManualFingerNoticePlan} from './notice-plan';
import type {ManualFingerDeliveryPorts} from './delivery';
export type ManualFingerDeliveryStore = {rpc: (name: string, args: Record<string, unknown>) => PromiseLike<{data: unknown; error: unknown}>};
export function manualFingerDeliveryLedger(store: ManualFingerDeliveryStore, noticeId: string): Pick<ManualFingerDeliveryPorts, 'begin' | 'finish'> {
  if (!/^[a-f0-9-]{36}$/.test(noticeId)) throw Error('INVALID_MANUAL_FINGER_NOTICE_ID');
  return {
    async begin(key, hash, payloadText) {
      const payload = JSON.parse(payloadText) as ReturnType<typeof buildManualFingerNoticePlan>['payload'];
      const display = manualFingerInboxSnapshot(payload);
      const r = await store.rpc('app_mofa_manual_delivery_begin_snapshot', {p_notice: noticeId, p_phone: payload.to, p_key: key, p_hash: hash, p_payload: payloadText, p_display: display});
      if (r.error || typeof r.data !== 'boolean') throw Error('MANUAL_FINGER_BEGIN_UNCONFIRMED');
      return r.data;
    },
    async finish(key, state, providerId) {
      const r = await store.rpc('app_mofa_manual_delivery_finish', {p_key: key, p_state: state, p_provider_id: providerId, p_error: null});
      if (r.error || typeof r.data !== 'boolean') throw Error('MANUAL_FINGER_FINISH_UNCONFIRMED');
      return r.data;
    },
  };
}
