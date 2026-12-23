/* eslint-disable @typescript-eslint/no-require-imports */
// Next.js supplies the `server-only` marker at build time; under plain node it
// doesn't exist, so tests resolve it to an empty module.
const Module = require("node:module");
const original = Module._resolveFilename;
Module._resolveFilename = function (request, ...rest) {
  if (request === "server-only") return require.resolve("./empty.cjs");
  if (request === "next/headers") return require.resolve("./next-headers-stub.cjs");
  return original.call(this, request, ...rest);
};
