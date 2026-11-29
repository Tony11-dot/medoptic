/* eslint-disable @typescript-eslint/no-require-imports */
// Next.js supplies the `server-only` marker at build time; under plain node it
// doesn't exist, so tests resolve it to an empty module.
const Module = require("node:module");
const original = Module._resolveFilename;
Module._resolveFilename = function (request, ...rest) {
  return request === "server-only" ? require.resolve("./empty.cjs") : original.call(this, request, ...rest);
};
