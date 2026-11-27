import type {Metadata} from 'next';
import {headers} from 'next/headers';
import {notFound} from 'next/navigation';
import {bkashLocalPreview} from '@/lib/bkash/server';
import {bkashSimulator} from '@/lib/bkash/simulator';
export const dynamic = 'force-dynamic';
export const metadata: Metadata = {title: {absolute: 'bKash Simulator (local)'}, robots: {index: false, follow: false}};

/** Stand-in for bKash's hosted checkout page. Exists only on the localhost preview with BKASH_MODE=simulator. */
export default async function Page({params}: {params: Promise<{paymentID: string}>}) {
  const {paymentID} = await params;
  const host = (await headers()).get('host');
  if (!bkashLocalPreview(host) || !/^[A-Za-z0-9]{8,64}$/.test(paymentID)) notFound();
  const page = bkashSimulator().page(paymentID);
  if (!page) notFound();
  const closed = page.status !== 'Initiated';
  return <main className="min-h-screen flex items-center justify-center bg-[#E2136E] p-6 font-sans"><div className="w-full max-w-sm rounded-2xl bg-white shadow-2xl p-6 space-y-4 text-[#1a1a1a]">
    <div className="flex items-center justify-between"><span className="text-2xl font-black text-[#E2136E]">bKash</span><span className="text-[10px] uppercase tracking-widest bg-amber-100 text-amber-800 px-2 py-1 rounded">LOCAL SIMULATOR</span></div>
    <div className="rounded-xl bg-[#fdf2f7] p-4 text-sm space-y-1">
      <div className="flex justify-between"><span>Merchant</span><b>PROBASH LINK · AL ISLAH</b></div>
      <div className="flex justify-between"><span>Invoice</span><b>{page.invoice}</b></div>
      <div className="flex justify-between text-lg"><span>Amount</span><b>৳ {page.amount}</b></div>
    </div>
    {closed ? <p className="text-sm text-center text-gray-600">This payment is already {page.status}.</p> :
    <form method="post" action="/api/bkash/simulator" className="space-y-3">
      <input type="hidden" name="paymentID" value={paymentID}/>
      <label className="block text-sm">bKash account number<input name="msisdn" defaultValue="01700000000" className="mt-1 w-full border rounded-lg p-2" pattern="01[0-9]{9}"/></label>
      <label className="block text-sm">PIN (anything)<input type="password" defaultValue="1234" className="mt-1 w-full border rounded-lg p-2"/></label>
      <button name="outcome" value="success" className="w-full rounded-xl bg-[#E2136E] text-white font-bold py-3">Confirm payment</button>
      <div className="flex gap-2">
        <button name="outcome" value="cancel" className="flex-1 rounded-xl border py-2 text-sm">Cancel</button>
        <button name="outcome" value="failure" className="flex-1 rounded-xl border py-2 text-sm">Simulate failure</button>
      </div>
    </form>}
    <p className="text-[11px] text-gray-500 text-center">No real bKash call is made. The same create → callback → execute code path runs as in sandbox and live.</p>
  </div></main>;
}
