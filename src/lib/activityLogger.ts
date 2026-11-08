import { supabase } from "@/lib/supabase";

export const logActivity = async (
  actionType: 'ADD' | 'UPDATE' | 'DELETE' | 'LOGIN' | 'FINANCE' | 'WALLET',
  moduleName: string,
  details: string
) => {
  try {
    const userStr = localStorage.getItem("currentUser");
    if (!userStr) return;

    const currentUser = JSON.parse(userStr);

    await supabase.from('activity_logs').insert([{
      username: currentUser.name || currentUser.username || "Unknown User",
      role: currentUser.role || "Unknown Role",
      action_type: actionType,
      module: moduleName,
      details: details
    }]);
  } catch (error) {
    console.error("Activity logging failed:", error);
  }
};
