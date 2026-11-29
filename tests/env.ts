// Imported first by every test: keeps tests away from real Redis and from the
// repo's data/ folder (with VERCEL set, the file database uses /tmp).
delete process.env.KV_REST_API_URL;
delete process.env.KV_REST_API_TOKEN;
delete process.env.ADMIN_PASSWORD;
process.env.VERCEL = "1";
