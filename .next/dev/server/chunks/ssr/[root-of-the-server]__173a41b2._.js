module.exports = [
"[project]/src/app/favicon.ico.mjs { IMAGE => \"[project]/src/app/favicon.ico (static in ecmascript, tag client)\" } [app-rsc] (structured image object, ecmascript, Next.js Server Component)", ((__turbopack_context__) => {

__turbopack_context__.n(__turbopack_context__.i("[project]/src/app/favicon.ico.mjs { IMAGE => \"[project]/src/app/favicon.ico (static in ecmascript, tag client)\" } [app-rsc] (structured image object, ecmascript)"));
}),
"[externals]/next/dist/shared/lib/no-fallback-error.external.js [external] (next/dist/shared/lib/no-fallback-error.external.js, cjs)", ((__turbopack_context__, module, exports) => {

const mod = __turbopack_context__.x("next/dist/shared/lib/no-fallback-error.external.js", () => require("next/dist/shared/lib/no-fallback-error.external.js"));

module.exports = mod;
}),
"[project]/src/app/layout.tsx [app-rsc] (ecmascript, Next.js Server Component)", ((__turbopack_context__) => {

__turbopack_context__.n(__turbopack_context__.i("[project]/src/app/layout.tsx [app-rsc] (ecmascript)"));
}),
"[project]/src/app/management/dashboard/layout.tsx [app-rsc] (ecmascript, Next.js Server Component)", ((__turbopack_context__) => {

__turbopack_context__.n(__turbopack_context__.i("[project]/src/app/management/dashboard/layout.tsx [app-rsc] (ecmascript)"));
}),
"[project]/src/app/management/dashboard/passports/page.tsx [app-rsc] (ecmascript)", ((__turbopack_context__) => {
"use strict";

// ... (ইম্পোর্ট এবং অন্যান্য কোড আগের মতোই থাকবে) ...
__turbopack_context__.s([
    "default",
    ()=>PassportListPage
]);
function PassportListPage() {
    // কারেন্ট ইউজার স্টেট
    const [currentUser, setCurrentUser] = useState(null);
    // ... (অন্যান্য স্টেট আগের মতোই) ...
    useEffect(()=>{
        // 1. কারেন্ট ইউজার লোড করা
        const sessionUser = JSON.parse(localStorage.getItem("currentUser") || "{}");
        setCurrentUser(sessionUser);
        // 2. পাসপোর্ট লোড করা
        const storedPassports = localStorage.getItem("passportList");
        let parsedData = storedPassports ? JSON.parse(storedPassports) : [];
        // === মেইন লজিক: ফিল্টারিং ===
        if (sessionUser.role !== "Admin") {
            // যদি এডমিন না হয়, তবে শুধু ওই ইউজারের এন্ট্রি করা ডাটা ফিল্টার করা হবে
            // আমরা ধরে নিচ্ছি 'staff' ফিল্ডে ইউজারের নাম সেভ আছে
            parsedData = parsedData.filter((p)=>p.staff === sessionUser.name);
        }
        setPassports(parsedData);
        setFilteredPassports(parsedData);
    // ... (ক্যাটাগরি ও স্টাফ লিস্ট লোড করার বাকি কোড) ...
    }, []);
    // ... (handleSearch, handleInputChange আগের মতোই) ...
    // === সাবমিট হ্যান্ডলারে অটো স্টাফ নেম সেট করা ===
    const handleSubmit = (e)=>{
        e.preventDefault();
        let updatedPassports;
        // অটোমেটিক কারেন্ট ইউজারের নাম স্টাফ হিসেবে সেট হবে (যদি সে এডমিন না হয়)
        const entryBy = currentUser.role === "Admin" ? formData.staff : currentUser.name;
        const finalData = {
            ...formData,
            staff: entryBy
        };
    // ... (Add/Update লজিক আগের মতোই, শুধু finalData ব্যবহার করুন) ...
    };
// ... (বাকি পুরো কোড বা টেবিল রেন্ডারিং আগের মতোই থাকবে) ...
}
}),
"[project]/src/app/management/dashboard/passports/page.tsx [app-rsc] (ecmascript, Next.js Server Component)", ((__turbopack_context__) => {

__turbopack_context__.n(__turbopack_context__.i("[project]/src/app/management/dashboard/passports/page.tsx [app-rsc] (ecmascript)"));
}),
];

//# sourceMappingURL=%5Broot-of-the-server%5D__173a41b2._.js.map