"use client";

import { createClientComponentClient } from "@supabase/auth-helpers-nextjs";

export default function LogoutButton() {
  const handleLogout = async () => {
    const supabase = createClientComponentClient();
    await supabase.auth.signOut();
    // Redirecting directly using window.location to ensure all server component caches are cleared
    window.location.href = "/login";
  };

  return (
    <button
      onClick={handleLogout}
      className="px-4 py-2 border border-gray-200 hover:border-gray-300 rounded-xl text-sm font-semibold text-gray-600 hover:text-gray-900 bg-white hover:bg-gray-50 shadow-sm transition-all"
    >
      Sign Out
    </button>
  );
}
