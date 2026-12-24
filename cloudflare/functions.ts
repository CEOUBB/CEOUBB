// Implements: REQ-CF-01
const HTTP_STATUS = {
  cancelled: 499,
  unknown: 500,
  "invalid-argument": 400,
  "deadline-exceeded": 504,
  "not-found": 404,
  "already-exists": 409,
  "permission-denied": 403,
  "resource-exhausted": 429,
  "failed-precondition": 400,
  aborted: 409,
  "out-of-range": 400,
  unimplemented: 501,
  internal: 500,
  unavailable: 503,
  "data-loss": 500,
  unauthenticated: 401,
} as const;

export class HttpsError extends Error {
  readonly code: keyof typeof HTTP_STATUS;

  constructor(code: keyof typeof HTTP_STATUS, message: string) {
    super(message);
    this.code = code;
  }

  get httpStatus() {
    return HTTP_STATUS[this.code];
  }

  get status() {
    return this.code.replaceAll("-", "_").toUpperCase();
  }
}

type Handler = (event: unknown) => Promise<unknown>;

function handlerOnly(_options: unknown, handler: Handler): Handler {
  return handler;
}

export const onCall = handlerOnly;
export const onSchedule = handlerOnly;
export const onDocumentCreated = handlerOnly;
export const onDocumentWritten = handlerOnly;

export function initializeApp() {}

export function setGlobalOptions() {}
