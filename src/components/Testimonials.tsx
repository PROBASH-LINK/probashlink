"use client";

const Testimonials = () => {
  // 🎯 আপডেট করা ৯টি ফেসবুক রিলস/ভিডিওর URL
  const videos =[
    { 
      // ১ নাম্বার
      url: "https://www.facebook.com/plugins/video.php?href=https://www.facebook.com/reel/2478601065988621",
      title: ""
    },
    { 
      // ২ নাম্বার
      url: "https://www.facebook.com/plugins/video.php?href=https://www.facebook.com/reel/1432209271503314",
      title: ""
    },
    { 
      // ৩ নাম্বার
      url: "https://www.facebook.com/plugins/video.php?href=https://www.facebook.com/reel/955881917426876",
      title: ""
    },
    { 
      // ৪ নাম্বার
      url: "https://www.facebook.com/plugins/video.php?href=https://www.facebook.com/reel/1573932997045943",
      title: ""
    },
    { 
      // ৫ নাম্বার
      url: "https://www.facebook.com/plugins/video.php?href=https://www.facebook.com/reel/26576357748724130",
      title: ""
    },
    { 
      // ৬ নাম্বার
      url: "https://www.facebook.com/plugins/video.php?href=https://www.facebook.com/reel/1714102453360366",
      title: ""
    },
    { 
      // ৭ নাম্বার (নতুন)
      url: "https://www.facebook.com/plugins/video.php?href=https://www.facebook.com/reel/1343057544422407",
      title: ""
    },
    { 
      // ৮ নাম্বার (নতুন)
      url: "https://www.facebook.com/plugins/video.php?href=https://www.facebook.com/reel/2415540232264753",
      title: ""
    },
    { 
      // ৯ নাম্বার (নতুন)
      url: "https://www.facebook.com/plugins/video.php?href=https://www.facebook.com/reel/27818862184434655",
      title: ""
    }
  ];

  return (
    <section className="bg-slate-50 py-10 md:py-16 px-4 md:px-6 relative overflow-hidden">
      
      {/* Background Pattern */}
      <div className="absolute top-0 left-0 w-full h-full opacity-30 pointer-events-none" 
           style={{ backgroundImage: 'radial-gradient(#cbd5e1 1px, transparent 1px)', backgroundSize: '30px 30px' }}>
      </div>

      <div className="max-w-7xl mx-auto text-center relative z-10">
        
        {/* Header Section */}
        <div className="mb-12">
          <span className="text-blue-600 font-bold tracking-wider uppercase text-xs md:text-sm bg-blue-50 px-3 py-1 rounded-full">
            Al Islah Media
          </span>
          <h2 className="text-3xl md:text-5xl font-extrabold text-gray-900 mt-4 mb-4 leading-tight">
            Trusted by Top Celebrities & Brand Ambassadors
          </h2>
          <p className="text-sm md:text-base text-gray-500 max-w-3xl mx-auto leading-relaxed">
            Discover why leading influencers and our esteemed brand ambassadors trust AL ISLAH INTERNATIONAL for a 100% safe, transparent, and hassle-free migration process.
          </p>
        </div>

        {/* 🎯 Video Grid (9 Videos, 3 Per Row, 1:1 Aspect Ratio) */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 md:gap-8">
          {videos.map((video, index) => (
            <div 
              key={index} 
              // 🎯 1:1 Aspect Ratio (Square Box)
              className="group relative bg-black rounded-3xl overflow-hidden shadow-xl transition-all hover:shadow-2xl aspect-square border-4 border-white flex items-center justify-center" 
            >
                {/* 🎯 Direct Facebook Iframe with Lazy Loading for High Speed */}
                <iframe 
                    src={`${video.url}&show_text=false`} 
                    className="w-full h-full border-0 absolute inset-0 object-cover"
                    allowFullScreen={true}
                    loading="lazy" // পেজ সুপার ফাস্ট রাখার জন্য
                    allow="autoplay; clipboard-write; encrypted-media; picture-in-picture; web-share"
                ></iframe>

                {/* 🎯 Title Footer (Top Overlay) */}
                {video.title && (
                  <div className="absolute top-0 left-0 w-full bg-gradient-to-b from-black/80 to-transparent p-4 text-left pointer-events-none">
                      <p className="text-white font-bold text-sm md:text-base leading-tight tracking-wide drop-shadow-md">
                        {video.title}
                      </p>
                  </div>
                )}
            </div>
          ))}
        </div>

      </div>
    </section>
  );
};

export default Testimonials;