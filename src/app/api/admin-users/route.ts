import { addUser, listUsers } from "@/lib/adminUsers";
import { ownerRoute, readJson } from "@/lib/api";

// Managing admin users is the owner's job alone.

// GET — the admin users (never their password data).
export const GET = ownerRoute(async () => Response.json({ users: await listUsers() }));

// POST — add one. Body: { name, email, password } (password at least 10 characters).
export const POST = ownerRoute(async (request, _context, owner) => {
  const read = await readJson<{ name?: string; email?: string; password?: string }>(request);
  if ("error" in read) return read.error;
  const { name, email, password } = read.body;

  const result = await addUser({ name: String(name ?? ""), email: String(email ?? ""), password: String(password ?? "") }, owner.name);
  if (!result.ok) {
    const status = result.reason === "exists" ? 409 : 422;
    return Response.json({ error: result.reason }, { status });
  }
  console.warn(`[auth] admin user added: ${result.user.id}`);
  return Response.json({ user: result.user }, { status: 201 });
});
