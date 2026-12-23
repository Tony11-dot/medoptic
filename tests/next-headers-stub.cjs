/* eslint-disable @typescript-eslint/no-require-imports */
// Stand-in for next/headers under plain node: a cookie jar the tests fill
// (globalThis.__cookieJar), so route handlers and layouts can be called directly.
const jar = (globalThis.__cookieJar ??= new Map());
module.exports = {
  cookies: async () => ({
    get: (name) => (jar.has(name) ? { name, value: jar.get(name) } : undefined),
    set: (name, value) => void jar.set(name, value),
    delete: (name) => void jar.delete(name),
  }),
  headers: async () => new Headers(),
};
