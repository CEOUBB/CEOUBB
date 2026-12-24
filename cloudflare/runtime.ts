import type { FileNamespace } from "../lib/services/file-store.ts";

// Implements: REQ-CF-01
export type RuntimeBindings = {
  FILES?: FileNamespace;
  WORKER_SELF_REFERENCE?: { fetch(request: Request): Promise<Response> };
  CRON_SECRET?: string;
};

let bindings: RuntimeBindings = {};

export function bindRuntime(env: RuntimeBindings) {
  bindings = env;
}

export function runtimeBindings() {
  return bindings;
}

export function fileBinding(): FileNamespace {
  if (!bindings.FILES) throw new Error("Falta el espacio de archivos FILES en el Worker.");
  return bindings.FILES;
}
