import Link from "next/link";

const Hero = () => {
  return (
    <section className="bg-white py-16 md:py-24 px-4 text-center">
      <div className="max-w-4xl mx-auto">
        
        {/* টাইটেল: মোবাইলে ছোট, ল্যাপটপে বড় */}
        <h1 className="text-3xl sm:text-4xl md:text-6xl font-extrabold text-gray-900 mb-4 md:mb-6 tracking-tight leading-tight">
          <span className="text-[#0091ff]">AL ISLAH</span>-Team-as-a-Service
        </h1>
        
        {/* সাব-টাইটেল */}
        <p className="text-base sm:text-lg md:text-2xl text-gray-500 max-w-2xl mx-auto leading-relaxed font-medium px-2">
          Reliable Visa & Manpower Solutions for Middle East, Asia & Europe
        </p>

      </div>
    </section>
  );
};

export default Hero;