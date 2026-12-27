import { firebaseRestOrigins } from "../lib/firebase-endpoints.ts";
import { FIREBASE_PROJECT_ID, googleAccessToken } from "../lib/services/enrollment-projection.ts";

// Implements: REQ-CF-01

const MAX_TRANSACTION_ATTEMPTS = 5;
const BULK_WRITE_BATCH = 400;
const ROOT = `projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents`;
const SIMPLE_FIELD = /^[A-Za-z_][A-Za-z0-9_]*$/;

type WireValue = Record<string, unknown>;
type WireFields = Record<string, WireValue>;
type WireDocument = { name: string; fields?: WireFields; createTime?: string };
type WireWrite = {
  update?: { name: string; fields: WireFields };
  delete?: string;
  updateMask?: { fieldPaths: string[] };
  updateTransforms?: { fieldPath: string; setToServerValue: "REQUEST_TIME" }[];
  currentDocument?: { exists: boolean };
};
type BatchGetRow = { found?: WireDocument; missing?: string; transaction?: string };
type QueryRow = { document?: WireDocument };
type Operator = "==" | "<=" | "in" | "array-contains";
export type DocumentData = Record<string, unknown>;

export class FirestoreRestError extends Error {
  readonly httpStatus: number;
  readonly status: string;

  constructor(httpStatus: number, status: string) {
    super(`Firestore respondió HTTP ${httpStatus} (${status || "sin estado"}).`);
    this.httpStatus = httpStatus;
    this.status = status;
  }
}

export class Timestamp {
  readonly seconds: number;
  readonly nanoseconds: number;

  constructor(seconds: number, nanoseconds: number) {
    this.seconds = seconds;
    this.nanoseconds = nanoseconds;
  }

  static now() {
    return Timestamp.fromMillis(Date.now());
  }

  static fromMillis(milliseconds: number) {
    const seconds = Math.floor(milliseconds / 1000);
    return new Timestamp(seconds, Math.floor((milliseconds - seconds * 1000) * 1_000_000));
  }

  static fromWire(value: string) {
    const [whole, fraction = ""] = value.replace(/Z$/, "").split(".");
    return new Timestamp(Date.parse(`${whole}Z`) / 1000, Number(fraction.padEnd(9, "0")));
  }

  toMillis() {
    return this.seconds * 1000 + Math.floor(this.nanoseconds / 1_000_000);
  }

  toDate() {
    return new Date(this.toMillis());
  }

  toWire() {
    const whole = new Date(this.seconds * 1000).toISOString().slice(0, 19);
    return `${whole}.${String(this.nanoseconds).padStart(9, "0")}Z`;
  }
}

class Sentinel {
  readonly kind: "delete" | "serverTimestamp";

  constructor(kind: "delete" | "serverTimestamp") {
    this.kind = kind;
  }
}

class OpaqueValue {
  readonly wire: WireValue;

  constructor(wire: WireValue) {
    this.wire = wire;
  }
}

export const FieldValue = {
  serverTimestamp: () => new Sentinel("serverTimestamp"),
  delete: () => new Sentinel("delete"),
};

function isPlainObject(value: unknown): value is DocumentData {
  return (
    value !== null &&
    typeof value === "object" &&
    (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null)
  );
}

export function encodeValue(value: unknown): WireValue {
  if (value === null) return { nullValue: null };

  if (typeof value === "string") return { stringValue: value };

  if (typeof value === "boolean") return { booleanValue: value };

  if (typeof value === "number") {
    if (Number.isSafeInteger(value) && !Object.is(value, -0)) {
      return { integerValue: String(value) };
    }
    return { doubleValue: Number.isFinite(value) ? value : String(value) };
  }

  if (value instanceof Timestamp) return { timestampValue: value.toWire() };

  if (value instanceof Date) return { timestampValue: value.toISOString() };

  if (value instanceof OpaqueValue) return value.wire;

  if (Array.isArray(value)) return { arrayValue: { values: value.map(encodeValue) } };

  if (isPlainObject(value)) {
    return {
      mapValue: {
        fields: Object.fromEntries(
          Object.entries(value).map(([key, entry]) => [key, encodeValue(entry)])
        ),
      },
    };
  }
  throw new TypeError("Firestore no admite este tipo de valor.");
}

function wireMap(value: unknown): WireFields {
  return isPlainObject(value) && isPlainObject(value.fields) ? (value.fields as WireFields) : {};
}

export function decodeValue(wire: WireValue): unknown {
  if ("nullValue" in wire) return null;

  if ("stringValue" in wire) return wire.stringValue;

  if ("booleanValue" in wire) return wire.booleanValue;

  if ("integerValue" in wire) return Number(wire.integerValue);

  if ("doubleValue" in wire) return Number(wire.doubleValue);

  if ("timestampValue" in wire) return Timestamp.fromWire(String(wire.timestampValue));

  if ("arrayValue" in wire) {
    const values = isPlainObject(wire.arrayValue) ? wire.arrayValue.values : undefined;
    return Array.isArray(values) ? values.map((entry: WireValue) => decodeValue(entry)) : [];
  }

  if ("mapValue" in wire) return decodeFields(wireMap(wire.mapValue));
  return new OpaqueValue(wire);
}

function decodeFields(fields: WireFields = {}): DocumentData {
  return Object.fromEntries(
    Object.entries(fields).map(([key, value]) => [key, decodeValue(value)])
  );
}

function fieldPath(segments: readonly string[]) {
  return segments
    .map((segment) =>
      SIMPLE_FIELD.test(segment)
        ? segment
        : `\`${segment.replaceAll("\\", "\\\\").replaceAll("`", "\\`")}\``
    )
    .join(".");
}

type EncodedDocument = { fields: WireFields; mask: string[]; transforms: string[] };

function encodeDocument(data: DocumentData, deepMask: boolean): EncodedDocument {
  const mask: string[] = [];
  const transforms: string[] = [];

  function visit(source: DocumentData, parents: string[]): WireFields {
    const fields: WireFields = {};

    for (const [key, value] of Object.entries(source)) {
      const path = [...parents, key];

      if (value instanceof Sentinel) {
        if (value.kind === "serverTimestamp") transforms.push(fieldPath(path));
        else mask.push(fieldPath(path));
        continue;
      }

      if (isPlainObject(value) && Object.keys(value).length > 0) {
        fields[key] = { mapValue: { fields: visit(value, path) } };

        if (!deepMask && parents.length === 0) mask.push(fieldPath(path));
        continue;
      }
      fields[key] = encodeValue(value);

      if (deepMask || parents.length === 0) mask.push(fieldPath(path));
    }
    return fields;
  }

  return { fields: visit(data, []), mask, transforms };
}

function toTransforms(paths: string[]): Pick<WireWrite, "updateTransforms"> {
  return paths.length > 0
    ? {
        updateTransforms: paths.map((path) => ({
          fieldPath: path,
          setToServerValue: "REQUEST_TIME" as const,
        })),
      }
    : {};
}

function setWrite(ref: DocumentReference, data: DocumentData, merge: boolean): WireWrite {
  const { fields, mask, transforms } = encodeDocument(data, merge);
  return {
    update: { name: ref.name, fields },
    ...(merge ? { updateMask: { fieldPaths: mask } } : {}),
    ...toTransforms(transforms),
  };
}

function updateWrite(ref: DocumentReference, data: DocumentData): WireWrite {
  if (Object.keys(data).some((key) => key.includes("."))) {
    throw new TypeError("Las rutas de campo anidadas no están admitidas.");
  }
  const { fields, mask, transforms } = encodeDocument(data, false);
  return {
    update: { name: ref.name, fields },
    updateMask: { fieldPaths: mask },
    ...toTransforms(transforms),
    currentDocument: { exists: true },
  };
}

async function call(target: string, body: unknown): Promise<unknown> {
  const emulator = process.env.FIRESTORE_EMULATOR_HOST;
  const origin = emulator ? `http://${emulator}` : firebaseRestOrigins().firestore;
  const token = emulator ? "owner" : await googleAccessToken();
  const response = await fetch(`${origin}/v1/${target}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15_000),
  });
  const payload: unknown = await response.json().catch(() => null);

  if (!response.ok) {
    const failure = Array.isArray(payload) ? payload[0] : payload;
    const detail = isPlainObject(failure) && isPlainObject(failure.error) ? failure.error : {};
    throw new FirestoreRestError(response.status, String(detail.status ?? ""));
  }
  return payload;
}

async function commit(writes: WireWrite[], transaction?: string) {
  await call(`${ROOT}:commit`, { writes, ...(transaction ? { transaction } : {}) });
}

async function batchGet(
  refs: DocumentReference[],
  options: { transaction?: string; newTransaction?: object; mask?: string[] } = {}
) {
  const rows = (await call(`${ROOT}:batchGet`, {
    documents: refs.map((ref) => ref.name),
    ...(options.transaction ? { transaction: options.transaction } : {}),
    ...(options.newTransaction ? { newTransaction: options.newTransaction } : {}),
    ...(options.mask ? { mask: { fieldPaths: options.mask } } : {}),
  })) as BatchGetRow[];
  const found = new Map<string, WireDocument>();
  let transaction = "";

  for (const row of rows) {
    if (row.transaction) transaction = row.transaction;

    if (row.found) found.set(row.found.name, row.found);
  }
  return {
    transaction,
    snapshots: refs.map((ref) => new DocumentSnapshot(ref, found.get(ref.name))),
  };
}

export class DocumentSnapshot {
  readonly ref: DocumentReference;
  readonly exists: boolean;
  readonly createTime: Timestamp | null;
  private readonly fields: DocumentData;

  constructor(ref: DocumentReference, document?: WireDocument) {
    this.ref = ref;
    this.exists = document !== undefined;
    this.createTime = document?.createTime ? Timestamp.fromWire(document.createTime) : null;
    this.fields = decodeFields(document?.fields);
  }

  get id() {
    return this.ref.id;
  }

  data(): DocumentData | undefined {
    return this.exists ? { ...this.fields } : undefined;
  }

  get(field: string): unknown {
    return Object.hasOwn(this.fields, field) ? this.fields[field] : undefined;
  }
}

export class DocumentReference {
  readonly path: string;

  constructor(path: string) {
    if (path.split("/").length % 2 !== 0 || path.split("/").some((segment) => !segment)) {
      throw new TypeError("Ruta de documento inválida.");
    }
    this.path = path;
  }

  get id() {
    return this.path.slice(this.path.lastIndexOf("/") + 1);
  }

  get name() {
    return `${ROOT}/${this.path}`;
  }

  get parent() {
    return new CollectionReference(this.path.slice(0, this.path.lastIndexOf("/")));
  }

  collection(id: string) {
    return new CollectionReference(`${this.path}/${id}`);
  }

  async get() {
    return (await batchGet([this])).snapshots[0];
  }

  async create(data: DocumentData) {
    await commit([{ ...setWrite(this, data, false), currentDocument: { exists: false } }]);
  }
}

type Filter = { field: string; op: Operator; value: unknown };
type QueryState = {
  parent: string;
  collectionId: string;
  allDescendants: boolean;
  filters: Filter[];
  limit?: number;
  keysOnly?: boolean;
  after?: DocumentSnapshot;
};

const OPERATORS: Record<Operator, string> = {
  "==": "EQUAL",
  "<=": "LESS_THAN_OR_EQUAL",
  in: "IN",
  "array-contains": "ARRAY_CONTAINS",
};

export class Query {
  protected readonly state: QueryState;

  constructor(state: QueryState) {
    this.state = state;
  }

  where(field: string, op: Operator, value: unknown) {
    return new Query({
      ...this.state,
      filters: [...this.state.filters, { field, op, value }],
    });
  }

  limit(limit: number) {
    return new Query({ ...this.state, limit });
  }

  select() {
    return new Query({ ...this.state, keysOnly: true });
  }

  startAfter(after: DocumentSnapshot) {
    return new Query({ ...this.state, after });
  }

  async get() {
    const { parent, collectionId, allDescendants, filters, limit, keysOnly, after } = this.state;

    if (!limit) throw new TypeError("Toda consulta exige un límite.");

    if (after && filters.some((filter) => filter.op === "<=")) {
      throw new TypeError("La paginación sólo admite filtros de igualdad.");
    }
    const rows = (await call(`${parent}:runQuery`, {
      structuredQuery: {
        from: [{ collectionId, allDescendants }],
        where: {
          compositeFilter: {
            op: "AND",
            filters: filters.map(({ field, op, value }) => ({
              fieldFilter: {
                field: { fieldPath: fieldPath([field]) },
                op: OPERATORS[op],
                value: encodeValue(value),
              },
            })),
          },
        },
        limit,
        ...(keysOnly ? { select: { fields: [{ fieldPath: "__name__" }] } } : {}),
        ...(after
          ? {
              orderBy: [{ field: { fieldPath: "__name__" }, direction: "ASCENDING" }],
              startAt: { values: [{ referenceValue: after.ref.name }], before: false },
            }
          : {}),
      },
    })) as QueryRow[];
    const docs = rows.flatMap(({ document }) =>
      document
        ? [
            new DocumentSnapshot(
              new DocumentReference(document.name.slice(ROOT.length + 1)),
              document
            ),
          ]
        : []
    );
    return { docs, size: docs.length, empty: docs.length === 0 };
  }
}

export class CollectionReference extends Query {
  readonly path: string;

  constructor(path: string) {
    const separator = path.lastIndexOf("/");
    super({
      parent: separator < 0 ? ROOT : `${ROOT}/${path.slice(0, separator)}`,
      collectionId: path.slice(separator + 1),
      allDescendants: false,
      filters: [],
    });
    this.path = path;
  }

  get id() {
    return this.path.slice(this.path.lastIndexOf("/") + 1);
  }

  get parent() {
    const separator = this.path.lastIndexOf("/");
    return separator < 0 ? null : new DocumentReference(this.path.slice(0, separator));
  }

  doc(id: string = crypto.randomUUID().replaceAll("-", "").slice(0, 20)) {
    if (!id || id.includes("/")) throw new TypeError("Identificador de documento inválido.");
    return new DocumentReference(`${this.path}/${id}`);
  }
}

export class Transaction {
  private id = "";
  private opening: Promise<unknown> | null = null;
  private readonly writes: WireWrite[] = [];
  private readonly retryOf: string;

  constructor(retryOf: string) {
    this.retryOf = retryOf;
  }

  get transactionId() {
    return this.id;
  }

  async getAll(...refs: DocumentReference[]) {
    if (this.writes.length > 0) {
      throw new Error("Una transacción debe leer antes de escribir.");
    }

    if (this.opening) await this.opening;

    if (this.id) return (await batchGet(refs, { transaction: this.id })).snapshots;
    const opening = batchGet(refs, {
      newTransaction: { readWrite: this.retryOf ? { retryTransaction: this.retryOf } : {} },
    });
    this.opening = opening;
    const { transaction, snapshots } = await opening;

    if (!transaction) throw new Error("Firestore no abrió la transacción.");
    this.id = transaction;
    return snapshots;
  }

  async get(ref: DocumentReference) {
    return (await this.getAll(ref))[0];
  }

  create(ref: DocumentReference, data: DocumentData) {
    this.writes.push({ ...setWrite(ref, data, false), currentDocument: { exists: false } });
    return this;
  }

  set(ref: DocumentReference, data: DocumentData, options: { merge?: boolean } = {}) {
    this.writes.push(setWrite(ref, data, options.merge === true));
    return this;
  }

  update(ref: DocumentReference, data: DocumentData) {
    this.writes.push(updateWrite(ref, data));
    return this;
  }

  delete(ref: DocumentReference) {
    this.writes.push({ delete: ref.name });
    return this;
  }

  async finish() {
    if (this.id) await commit(this.writes, this.id);
    else if (this.writes.length > 0) await commit(this.writes);
  }

  async rollback() {
    if (this.id) {
      await call(`${ROOT}:rollback`, { transaction: this.id }).catch(() => undefined);
    }
  }
}

class BulkWriter {
  private readonly writes: WireWrite[] = [];

  update(ref: DocumentReference, data: DocumentData) {
    this.writes.push(updateWrite(ref, data));
  }

  delete(ref: DocumentReference) {
    this.writes.push({ delete: ref.name });
  }

  async close() {
    for (let index = 0; index < this.writes.length; index += BULK_WRITE_BATCH) {
      await commit(this.writes.slice(index, index + BULK_WRITE_BATCH));
    }
  }
}

function isContention(cause: unknown) {
  return cause instanceof FirestoreRestError && cause.status === "ABORTED";
}

export class Firestore {
  collection(id: string) {
    return new CollectionReference(id);
  }

  doc(path: string) {
    return new DocumentReference(path);
  }

  collectionGroup(collectionId: string) {
    return new Query({ parent: ROOT, collectionId, allDescendants: true, filters: [] });
  }

  async getAll(...args: (DocumentReference | { fieldMask: string[] })[]) {
    const refs = args.filter((arg) => arg instanceof DocumentReference);
    const mask = args.flatMap((arg) => (arg instanceof DocumentReference ? [] : arg.fieldMask));
    return (await batchGet(refs, mask.length > 0 ? { mask } : {})).snapshots;
  }

  bulkWriter() {
    return new BulkWriter();
  }

  async runTransaction<T>(operation: (transaction: Transaction) => Promise<T>): Promise<T> {
    let retryOf = "";

    for (let attempt = 1; ; attempt += 1) {
      const transaction = new Transaction(retryOf);

      try {
        const result = await operation(transaction);
        await transaction.finish();
        return result;
      } catch (cause) {
        await transaction.rollback();

        if (!isContention(cause) || attempt >= MAX_TRANSACTION_ATTEMPTS) throw cause;
        retryOf = transaction.transactionId;
        await new Promise((resolve) => setTimeout(resolve, 2 ** attempt * 50 * Math.random()));
      }
    }
  }
}

const database = new Firestore();

export function getFirestore() {
  return database;
}
