import { adminRoute, ownerRoute } from "@/lib/api";
import { getDevice, setDevice, clearInbox } from "@/lib/photoStore";
import { readLimitedJson } from "@/lib/photoRequest";
import { UUID_RE, publicKeyProblem, type PhotoDevice } from "@/lib/photos/shared";
import { rateLimit } from "@/lib/rateLimit";

// The clinic computer that keeps the photos. Only its PUBLIC key is stored here.

// GET — is a computer paired, and what is its public key (every admin's phone needs it to encrypt).
export const GET = adminRoute(async () => {
  const device = await getDevice();
  return Response.json({ paired: !!device, device: device ?? null });
});

// POST (owner only) — pair this computer, replacing any earlier one. Body: { publicKeyJwk, deviceId, label }.
// Photos still waiting were locked for the old computer, so they are dropped (the page warns before).
export const POST = ownerRoute(async (request, _context, owner) => {
  if (!(await rateLimit(`photos-pair:${owner.id}`, 20, 3600))) return Response.json({ error: "Too many tries" }, { status: 429 });
  const read = await readLimitedJson<{ publicKeyJwk?: unknown; deviceId?: unknown; label?: unknown }>(request, 20_000);
  if ("error" in read) return read.error;
  const { publicKeyJwk, deviceId, label } = read.body ?? {};
  if (typeof deviceId !== "string" || !UUID_RE.test(deviceId)) return Response.json({ error: "Invalid device id" }, { status: 422 });
  const problem = publicKeyProblem(publicKeyJwk);
  if (problem) return Response.json({ error: problem }, { status: 422 });
  const k = publicKeyJwk as JsonWebKey;
  const device: PhotoDevice = {
    // Only the public parts are kept, whatever else came along.
    publicKeyJwk: { kty: "RSA", n: k.n, e: k.e, alg: "RSA-OAEP-256", ext: true, key_ops: ["encrypt"] },
    deviceId,
    label: String(label ?? "").trim().slice(0, 80) || "Clinic computer",
    pairedAt: new Date(Date.now()).toISOString(),
    pairedBy: owner.name,
  };
  const before = await getDevice();
  await setDevice(device);
  const dropped = before && before.deviceId !== deviceId ? await clearInbox() : 0;
  console.warn(`[photos] clinic computer paired by owner${before ? " (replaced the earlier one)" : ""}; ${dropped} waiting photo(s) dropped`);
  return Response.json({ paired: true, device, dropped }, { status: 201 });
});
