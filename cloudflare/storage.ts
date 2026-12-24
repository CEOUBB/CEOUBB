import { fileBinding } from "./runtime.ts";

// Implements: REQ-CF-01, REQ-CF-03
export function getStorage() {
  return {
    bucket: () => ({
      file: (path: string) => ({ delete: () => fileBinding().delete(path) }),
    }),
  };
}
