(globalThis.TURBOPACK || (globalThis.TURBOPACK = [])).push([typeof document === "object" ? document.currentScript : undefined,
"[project]/src/app/management/dashboard/page.tsx [app-client] (ecmascript)", ((__turbopack_context__) => {
"use strict";

__turbopack_context__.s([
    "default",
    ()=>AdminDashboard
]);
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/node_modules/next/dist/compiled/react/jsx-dev-runtime.js [app-client] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$client$2f$app$2d$dir$2f$link$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/node_modules/next/dist/client/app-dir/link.js [app-client] (ecmascript)");
var __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__ = __turbopack_context__.i("[project]/node_modules/next/dist/compiled/react/index.js [app-client] (ecmascript)");
;
var _s = __turbopack_context__.k.signature();
"use client";
;
;
function AdminDashboard() {
    _s();
    // === স্টেট ম্যানেজমেন্ট ===
    const [registeredCount, setRegisteredCount] = (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useState"])(0); // ডিফল্ট ০
    // === লোকাল স্টোরেজ থেকে ডাটা লোড ===
    (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$index$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["useEffect"])({
        "AdminDashboard.useEffect": ()=>{
            // লোকাল স্টোরেজ থেকে পাসপোর্ট লিস্ট আনা
            const storedPassports = localStorage.getItem("passportList");
            if (storedPassports) {
                const parsedData = JSON.parse(storedPassports);
                setRegisteredCount(parsedData.length); // সংখ্যা আপডেট করা
            } else {
                // যদি ডাটা না থাকে, তবে ডিফল্ট ১০টি ধরে নেওয়া (যেহেতু প্রথম ভিজিটে ডাটা সেট হবে)
                setRegisteredCount(10);
            }
        }
    }["AdminDashboard.useEffect"], []);
    const stats = [
        // Row 1
        // Registered কার্ডে লিংক অ্যাড করার জন্য এখানে href প্রপার্টি যোগ করা হলো না, নিচে ম্যানুয়ালি করা হবে
        {
            title: "Registered",
            count: registeredCount,
            color: "bg-[#C0392B]",
            icon: "📋",
            isLink: true,
            link: "/management/dashboard/passports"
        },
        {
            title: "Interviewed",
            count: 0,
            color: "bg-[#2980B9]",
            icon: "🗣️",
            isLink: true,
            link: "/management/dashboard/interview"
        },
        {
            title: "Medical Done",
            count: 0,
            color: "bg-[#1ABC9C]",
            icon: "🏥"
        },
        {
            title: "Biometric Finger",
            count: 0,
            color: "bg-[#E67E22]",
            icon: "☝️"
        },
        // ... বাকিগুলো সব ০ থাকবে
        {
            title: "Police Clearance",
            count: 0,
            color: "bg-[#8E44AD]",
            icon: "👮"
        },
        {
            title: "Visa Advise",
            count: 0,
            color: "bg-[#F1C40F]",
            icon: "🎫"
        },
        {
            title: "Mofa Attestation",
            count: 0,
            color: "bg-[#16A085]",
            icon: "📜"
        },
        {
            title: "Visa Stamping",
            count: 0,
            color: "bg-[#27AE60]",
            icon: "✅"
        },
        {
            title: "Submitted for SEV",
            count: 0,
            color: "bg-[#D980FA]",
            icon: "📤"
        },
        {
            title: "SEV Received",
            count: 0,
            color: "bg-[#33CCF3]",
            icon: "📥"
        },
        {
            title: "Work Permit",
            count: 0,
            color: "bg-[#FD79A8]",
            icon: "📝"
        },
        {
            title: "Manpower Card",
            count: 0,
            color: "bg-[#0984E3]",
            icon: "🪪"
        },
        {
            title: "Submitted for Permission",
            count: 0,
            color: "bg-[#2C3E50]",
            icon: "📁"
        },
        {
            title: "Immigration Clearance",
            count: 0,
            color: "bg-[#6C5CE7]",
            icon: "🛂"
        },
        {
            title: "Flight Scheduled",
            count: 0,
            color: "bg-[#00CEC9]",
            icon: "🗓️"
        },
        {
            title: "Flight Confirmed",
            count: 0,
            color: "bg-[#F39C12]",
            icon: "✈️"
        },
        {
            title: "Ticket",
            count: 0,
            color: "bg-[#8E44AD]",
            icon: "🎟️"
        },
        {
            title: "Account Cleared",
            count: 0,
            color: "bg-[#E84393]",
            icon: "💰"
        },
        {
            title: "Orientation & Training",
            count: 0,
            color: "bg-[#3498DB]",
            icon: "📚"
        },
        {
            title: "Completed Files",
            count: 0,
            color: "bg-[#2ECC71]",
            icon: "🏁"
        }
    ];
    return /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
        className: "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-6 gap-y-10 pb-10",
        children: stats.map((item, index)=>{
            // কার্ডের ডিজাইন (কমন)
            const CardContent = /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                className: `${item.color} text-white rounded-xl shadow-lg relative p-6 flex flex-col items-center justify-center min-h-[150px] group hover:scale-105 transition duration-300 mt-6 h-full cursor-pointer`,
                children: [
                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                        className: "absolute -top-8 bg-white/20 p-4 rounded-full border-2 border-white/50 backdrop-blur-sm w-16 h-16 flex items-center justify-center text-3xl shadow-md",
                        children: item.icon
                    }, void 0, false, {
                        fileName: "[project]/src/app/management/dashboard/page.tsx",
                        lineNumber: 57,
                        columnNumber: 13
                    }, this),
                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("h2", {
                        className: "text-5xl font-bold mt-6",
                        children: item.count
                    }, void 0, false, {
                        fileName: "[project]/src/app/management/dashboard/page.tsx",
                        lineNumber: 60,
                        columnNumber: 13
                    }, this),
                    /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("p", {
                        className: "text-sm font-bold mt-2 uppercase tracking-wide text-center",
                        children: item.title
                    }, void 0, false, {
                        fileName: "[project]/src/app/management/dashboard/page.tsx",
                        lineNumber: 61,
                        columnNumber: 13
                    }, this)
                ]
            }, void 0, true, {
                fileName: "[project]/src/app/management/dashboard/page.tsx",
                lineNumber: 56,
                columnNumber: 11
            }, this);
            // যদি লিংক থাকে তবে Link কম্পোনেন্ট ব্যবহার হবে, না হলে শুধু div
            return /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])("div", {
                children: item.isLink ? /*#__PURE__*/ (0, __TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$compiled$2f$react$2f$jsx$2d$dev$2d$runtime$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["jsxDEV"])(__TURBOPACK__imported__module__$5b$project$5d2f$node_modules$2f$next$2f$dist$2f$client$2f$app$2d$dir$2f$link$2e$js__$5b$app$2d$client$5d$__$28$ecmascript$29$__["default"], {
                    href: item.link,
                    children: CardContent
                }, void 0, false, {
                    fileName: "[project]/src/app/management/dashboard/page.tsx",
                    lineNumber: 71,
                    columnNumber: 15
                }, this) : CardContent
            }, index, false, {
                fileName: "[project]/src/app/management/dashboard/page.tsx",
                lineNumber: 69,
                columnNumber: 11
            }, this);
        })
    }, void 0, false, {
        fileName: "[project]/src/app/management/dashboard/page.tsx",
        lineNumber: 51,
        columnNumber: 5
    }, this);
}
_s(AdminDashboard, "hA3muLO6JqUjhavwho3+8wQAbts=");
_c = AdminDashboard;
var _c;
__turbopack_context__.k.register(_c, "AdminDashboard");
if (typeof globalThis.$RefreshHelpers$ === 'object' && globalThis.$RefreshHelpers !== null) {
    __turbopack_context__.k.registerExports(__turbopack_context__.m, globalThis.$RefreshHelpers$);
}
}),
]);

//# sourceMappingURL=src_app_management_dashboard_page_tsx_d4ce2687._.js.map