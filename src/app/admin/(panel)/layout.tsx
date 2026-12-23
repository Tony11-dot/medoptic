import { redirect } from "next/navigation";
import { isAuthed } from "@/lib/authCookie";

// Every admin page except the sign-in page lives in this folder, so the server refuses to
// render any of them without a valid admin session (the browser guard in AdminShell stays).
export const dynamic = "force-dynamic";

export default async function AdminPanelLayout({ children }: { children: React.ReactNode }) {
  if (!(await isAuthed())) redirect("/admin/login");
  return children;
}
