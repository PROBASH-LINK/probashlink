export const workspaceDesks = {
  marketing: {bn:'মার্কেটিং ও লিড রিপোর্ট',en:'Marketing & Lead Reports'},
  hr: {bn:'মানবসম্পদ',en:'Human Resources'},
  finance: {bn:'অর্থ ও হিসাব',en:'Finance & Accounts'},
  operations: {bn:'নিয়োগ কার্যক্রম',en:'Recruitment Operations'},
  staff: {bn:'বরাদ্দ করা কাজ',en:'Assigned Work'},
  it: {bn:'আইটি ও ডকুমেন্ট',en:'IT & Documents'},
} as const;

export function isWorkspaceDesk(value:unknown):value is keyof typeof workspaceDesks {
  return typeof value==='string'&&Object.hasOwn(workspaceDesks,value);
}
