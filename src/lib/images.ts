// The pictures the admin may upload (no SVG: it can carry scripts), and the file extension each is stored under.
export const IMAGE_EXTENSIONS: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
};

export const IMAGE_TYPES = Object.keys(IMAGE_EXTENSIONS);
