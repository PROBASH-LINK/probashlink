// === AI Services ডাটা ===
export const aiCategories =[
    {
      title: "Tracking & Verify",
      icon: "🔍",
      bg: "bg-surface-green-50",
      text: "text-ink-green-600",
      services:[
        { name: "Smart Tracking", href: "/smart-tracking" }
      ]
    },
    // Keep only published tools here. Unpublished ideas must not appear as
    // clickable links that lead to a 404 page.
  ];

  // === Visa Services ডাটা ===
export const visaRegions =[
    {
      region: "Middle East", icon: "🏜️", bg: "bg-surface-orange-50", text: "text-ink-orange-600",
      countries:[
        { name: "Saudi Arabia", href: "/services/saudi-arabia" },
        { name: "Dubai (UAE)", href: "/services/dubai" },
        { name: "Qatar", href: "/services/qatar" },
        { name: "Oman", href: "/services/oman" },
        { name: "Kuwait", href: "/services/kuwait" },
        { name: "Bahrain", href: "/services/bahrain" }
      ]
    },
    {
      region: "Asia Pacific", icon: "🌏", bg: "bg-surface-blue-50", text: "text-ink-blue-600",
      countries:[
        { name: "Malaysia", href: "/services/malaysia" },
        { name: "Singapore", href: "/services/singapore" },
        { name: "South Korea", href: "/services/south-korea" },
        { name: "Maldives", href: "/services/maldives" },
        { name: "Brunei", href: "/services/brunei" },
        { name: "Laos", href: "/services/laos" }
      ]
    },
    {
      region: "Europe", icon: "🏰", bg: "bg-surface-purple-50", text: "text-ink-purple-600",
      countries:[
        { name: "Italy", href: "/services/italy" },
        { name: "Romania", href: "/services/romania" },
        { name: "Poland", href: "/services/poland" }
      ]
    }
  ];
