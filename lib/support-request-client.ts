// Implements: REQ-SUP-01
export const CATEGORIAS_SOPORTE = [
  "soporte-tecnico",
  "sugerencia",
  "reporte-error",
  "duda-academica",
] as const;

export type CategoriaSoporte = (typeof CATEGORIAS_SOPORTE)[number];

export const CATEGORIA_ETIQUETAS: Record<CategoriaSoporte, string> = {
  "soporte-tecnico": "Soporte técnico",
  sugerencia: "Sugerencia",
  "reporte-error": "Reporte de error",
  "duda-academica": "Duda académica",
};

export type SolicitudSoporte = {
  nombre: string;
  email: string;
  categoria: CategoriaSoporte;
  asunto: string;
  mensaje: string;
};

export type ErroresPorCampo = Partial<Record<keyof SolicitudSoporte, string>>;

const CATEGORIAS_SET = new Set<string>(CATEGORIAS_SOPORTE);
const EMAIL_PATTERN =
  /^(?!\.)(?!.*\.\.)([A-Za-z0-9_'+\-.]*)[A-Za-z0-9_+-]@([A-Za-z0-9][A-Za-z0-9-]*\.)+[A-Za-z]{2,}$/;

export function validateSolicitudSoporte(input: {
  nombre: string;
  email: string;
  categoria: string;
  asunto: string;
  mensaje: string;
}): { success: true; data: SolicitudSoporte } | { success: false; errores: ErroresPorCampo } {
  const errores: ErroresPorCampo = {};
  const nombre = input.nombre.trim();
  const email = input.email.trim().toLowerCase();
  const categoria = input.categoria;
  const asunto = input.asunto.trim();
  const mensaje = input.mensaje.trim();

  if (nombre.length < 2) {
    errores.nombre = "Indica tu nombre.";
  } else if (nombre.length > 120) {
    errores.nombre = "El nombre es demasiado largo.";
  }

  if (!EMAIL_PATTERN.test(email)) {
    errores.email = "Revisa el formato del correo.";
  } else if (email.length > 254) {
    errores.email = "El correo es demasiado largo.";
  }

  if (!CATEGORIAS_SET.has(categoria)) {
    errores.categoria = "Selecciona una categoría.";
  }

  if (asunto.length < 4) {
    errores.asunto = "Resume tu consulta en el asunto.";
  } else if (asunto.length > 160) {
    errores.asunto = "El asunto es demasiado largo.";
  }

  if (mensaje.length < 20) {
    errores.mensaje = "Cuéntanos un poco más para poder ayudarte.";
  } else if (mensaje.length > 4000) {
    errores.mensaje = "El mensaje supera los 4000 caracteres.";
  }

  if (Object.keys(errores).length > 0) {
    return { success: false, errores };
  }

  return {
    success: true,
    data: {
      nombre,
      email,
      categoria: categoria as CategoriaSoporte,
      asunto,
      mensaje,
    },
  };
}
