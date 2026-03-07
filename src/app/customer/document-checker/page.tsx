export default function DocumentCheckerPage() {
  return (
    <div className="max-w-2xl mx-auto">
       <div className="text-center mb-8">
         <h1 className="text-2xl font-black text-slate-800 mb-2">📄 AI Document Checker</h1>
         <p className="text-slate-500 text-sm">Upload your passport or photo to check validity.</p>
       </div>

       <div className="bg-white p-8 rounded-3xl border-2 border-dashed border-slate-200 text-center hover:border-blue-400 transition cursor-pointer">
          <div className="text-4xl mb-4">☁️</div>
          <h3 className="font-bold text-slate-800">Click to Upload Image</h3>
          <p className="text-xs text-slate-400 mt-2">Supports JPG, PNG (Max 5MB)</p>
       </div>

       <button className="w-full bg-slate-900 text-white py-4 rounded-xl font-bold mt-6 hover:bg-blue-600 transition">
          Analyze Document
       </button>
    </div>
  );
}