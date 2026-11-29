// The pictures the admin may upload, and the file extension each is stored under.
export const IMAGE_EXTENSIONS: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/svg+xml": "svg",
};

export const IMAGE_TYPES = Object.keys(IMAGE_EXTENSIONS);
