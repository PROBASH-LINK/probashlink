import "server-only";
import { getSupabaseAdmin } from "@/lib/supabase/admin";

export type StaffSource = "staff_list" | "remote_staff_list";

export type StaffIdentity = {
  id: string;
  name: string;
  username: string;
  role: string;
  source: StaffSource;
  phone: string;
  image: string | null;
};

export function normalizeBdPhone(input: unknown): string | null {
  if (typeof input !== "string") return null;
  const digits = input.replace(/\D/g, "");
  let phone: string;
  if (/^01[3-9]\d{8}$/.test(digits)) phone = `88${digits}`;
  else if (/^1[3-9]\d{8}$/.test(digits)) phone = `880${digits}`;
  else if (/^8801[3-9]\d{8}$/.test(digits)) phone = digits;
  else return null;
  return phone;
}

function staffIdentity(row: Record<string, unknown>): StaffIdentity | null {
  const phone = normalizeBdPhone(row.phone);
  if (!phone || row.id == null || !row.username) return null;
  return {
    id: String(row.id),
    name: String(row.name || row.username),
    username: String(row.username),
    role: String(row.role || "Staff"),
    source: "staff_list",
    phone,
    image: typeof row.image === "string" ? row.image : null,
  };
}

function remoteIdentity(row: Record<string, unknown>): StaffIdentity | null {
  // Only people explicitly approved by HR may log in.
  if (String(row.status).toLowerCase() !== "approved") return null;
  const phone = normalizeBdPhone(row.whatsapp_number);
  if (!phone || row.id == null || !row.full_name) return null;
  return {
    id: String(row.id),
    name: String(row.full_name),
    username: phone,
    role: "Remote Staff",
    source: "remote_staff_list",
    phone,
    image: null,
  };
}

export async function findStaffByPhone(phone: string): Promise<StaffIdentity | null> {
  const admin = getSupabaseAdmin();
  const suffix = phone.slice(-10);
  const { data: staffRows, error: staffError } = await admin
    .from("staff_list")
    .select("id,name,username,role,phone,image")
    .ilike("phone", `%${suffix}%`)
    .limit(5);
  if (staffError) throw staffError;

  const matchingStaff = (staffRows || [])
    .map((row) => staffIdentity(row))
    .filter((item): item is StaffIdentity => item?.phone === phone);
  // Ambiguous ownership of a phone number must not authenticate anyone.
  if (matchingStaff.length > 1) return null;
  if (matchingStaff.length === 1) return matchingStaff[0];

  const { data: remoteRows, error: remoteError } = await admin
    .from("remote_staff_list")
    .select("id,full_name,whatsapp_number,status")
    .ilike("whatsapp_number", `%${suffix}%`)
    .limit(5);
  if (remoteError) throw remoteError;

  const matchingRemote = (remoteRows || [])
    .map((row) => remoteIdentity(row))
    .filter((item): item is StaffIdentity => item?.phone === phone);
  return matchingRemote.length === 1 ? matchingRemote[0] : null;
}

export async function loadStaffById(
  source: StaffSource,
  id: string,
): Promise<StaffIdentity | null> {
  const admin = getSupabaseAdmin();
  if (source === "staff_list") {
    const { data, error } = await admin
      .from("staff_list")
      .select("id,name,username,role,phone,image")
      .eq("id", id)
      .maybeSingle();
    if (error) throw error;
    return data ? staffIdentity(data) : null;
  }

  const { data, error } = await admin
    .from("remote_staff_list")
    .select("id,full_name,whatsapp_number,status")
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  return data ? remoteIdentity(data) : null;
}
