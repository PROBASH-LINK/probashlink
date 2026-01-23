export default function Loading() {
  return (
    <div className="min-h-screen bg-slate-50 font-sans relative flex flex-col justify-between">
      
      {/* Navbar Skeleton */}
      <div className="w-full h-20 bg-white shadow-sm border-b border-slate-100"></div>
      
      {/* Main Content Skeleton */}
      <section className="pt-24 pb-8 px-4 md:pt-40 md:pb-20 relative overflow-hidden flex-grow flex items-center justify-center">
        
        {/* Background Decor Placeholders */}
        <div className="absolute top-0 left-0 w-full h-full pointer-events-none -z-10">
            <div className="absolute top-10 -right-10 w-48 h-48 bg-blue-100/30 rounded-full blur-3xl"></div>
            <div className="absolute bottom-0 -left-10 w-48 h-48 bg-indigo-100/30 rounded-full blur-3xl"></div>
        </div>

        <div className="w-full max-w-lg mx-auto relative z-10 animate-pulse">
          
          {/* Card Container */}
          <div className="bg-white rounded-2xl md:rounded-3xl shadow-xl shadow-slate-200/50 border border-slate-100 overflow-hidden">
            
            {/* Header Skeleton (Gradient Area) */}
            <div className="bg-slate-100 p-8 md:p-10 flex flex-col items-center justify-center space-y-3">
              <div className="h-8 w-48 bg-slate-200 rounded-lg"></div>
              <div className="h-4 w-64 bg-slate-200 rounded-lg"></div>
            </div>
            
            {/* Form Fields Skeleton */}
            <div className="p-6 md:p-10 space-y-6">
              
              {/* Input 1: Name */}
              <div className="space-y-2">
                <div className="h-3 w-20 bg-slate-200 rounded"></div>
                <div className="h-14 w-full bg-slate-50 border border-slate-100 rounded-xl md:rounded-2xl"></div>
              </div>

              {/* Input 2: Mobile */}
              <div className="space-y-2">
                <div className="h-3 w-24 bg-slate-200 rounded"></div>
                <div className="h-14 w-full bg-slate-50 border border-slate-100 rounded-xl md:rounded-2xl"></div>
              </div>

              {/* Input 3: City */}
              <div className="space-y-2">
                <div className="h-3 w-16 bg-slate-200 rounded"></div>
                <div className="h-14 w-full bg-slate-50 border border-slate-100 rounded-xl md:rounded-2xl"></div>
              </div>

              {/* Button Skeleton */}
              <div className="pt-4">
                <div className="h-14 w-full bg-slate-200 rounded-xl md:rounded-2xl"></div>
              </div>

            </div>
          </div>
          
          {/* Back Button Skeleton */}
          <div className="mt-8 mx-auto h-4 w-32 bg-slate-200 rounded"></div>
        </div>
      </section>

      {/* Footer Skeleton */}
      <div className="w-full h-16 bg-white border-t border-slate-100"></div>
    </div>
  );
}