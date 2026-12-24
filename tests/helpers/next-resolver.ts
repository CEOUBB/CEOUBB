import { registerHooks } from "node:module";

const REPO_ROOT = new URL("../../", import.meta.url);

function candidates(specifier: string): string[] {
  if (specifier === "next/server") return ["next/server.js"];
  const path = specifier.startsWith("@/") ? new URL(specifier.slice(2), REPO_ROOT).href : specifier;
  return [path, `${path}.ts`, `${path}/index.ts`];
}

/*
  Next resuelve importaciones sin extensión; Node no. Sin este puente, toda ruta
  escrita al estilo de Next quedaba fuera del alcance de la suite y sólo se
  comprobaba leyendo su texto. Las rutas deben importarse de forma dinámica,
  después de este módulo.
*/
registerHooks({
  resolve(specifier, context, nextResolve) {
    const isLocal = /^(?:\.{1,2}\/|@\/)/.test(specifier) || specifier === "next/server";
    if (!isLocal || context.parentURL?.includes("/node_modules/")) {
      return nextResolve(specifier, context);
    }
    let failure: unknown;
    for (const candidate of candidates(specifier)) {
      try {
        return nextResolve(candidate, context);
      } catch (cause) {
        failure ??= cause;
      }
    }
    throw failure;
  },
});
