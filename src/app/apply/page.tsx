import Link from 'next/link';

export default function ApplyPage() {
  return <main className="mx-auto max-w-2xl space-y-4 px-5 py-12" lang="bn">
    <h1 className="text-2xl font-semibold">অনলাইন আবেদন</h1>
    <p>পুরোনো অনলাইন আবেদন ফর্মটি বন্ধ হয়েছে।</p>
    <Link href="/" className="underline">ওয়েবসাইটের প্রথম পাতায় ফিরুন</Link>
  </main>;
}
