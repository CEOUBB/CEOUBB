"use client";

import { useCallback, useEffect, useState } from "react";
import {
  ArrowLeft,
  ArrowsClockwise,
  CaretDown,
  DownloadSimple,
  FileText,
  FolderSimple,
  Link as LinkIcon,
} from "@phosphor-icons/react";
import { accessErrorMessage } from "../../../lib/access-errors";
import {
  AdeccaRequestError,
  downloadAdecca,
  requestAdecca,
} from "../../../lib/adecca/live-browser";
import {
  ADECCA_RESOURCE_ICON,
  adeccaCourseContentSchema,
  type AdeccaCourseContent,
  type AdeccaFile,
  type AdeccaNode,
} from "../../../lib/adecca/live-contract";
import { Line } from "../skeleton-bones";
import { AdeccaError, AdeccaMessage, formatAdeccaDate } from "./adecca-parts";

type Busy = { kind: "course" } | { kind: "module" | "file"; id: string } | null;

type TreeActions = {
  busy: Busy;
  connected: boolean;
  files: AdeccaCourseContent["files"];
  opened: ReadonlySet<string>;
  failure: { id: string; message: string } | null;
  onOpenModule: (id: string) => void;
  onDownload: (file: AdeccaFile) => void;
};

function FileRow({ file, actions }: { file: AdeccaFile; actions: TreeActions }) {
  const downloading = actions.busy?.kind === "file" && actions.busy.id === file.id;
  return (
    <li className="adecca-file">
      <FileText aria-hidden="true" size={20} />
      <span>
        <strong>{file.name}</strong>
        <small className="num">{[file.size, file.date].filter(Boolean).join(", ")}</small>
      </span>
      <button
        aria-label={downloading ? `Descargando ${file.name}` : `Descargar ${file.name}`}
        disabled={!actions.connected || actions.busy !== null}
        onClick={() => actions.onDownload(file)}
        type="button"
      >
        {downloading ? (
          <ArrowsClockwise aria-hidden="true" className="adecca-spin" size={20} />
        ) : (
          <DownloadSimple aria-hidden="true" size={20} />
        )}
      </button>
      {actions.failure?.id === file.id ? (
        <AdeccaError>{actions.failure.message}</AdeccaError>
      ) : null}
    </li>
  );
}

function ModuleFiles({ node, actions }: { node: AdeccaNode; actions: TreeActions }) {
  const files = actions.files[node.id] ?? [];
  const loading = actions.busy?.kind === "module" && actions.busy.id === node.id;
  const failed = actions.failure?.id === node.id;
  return (
    <div className="adecca-files">
      {failed ? <AdeccaError>{actions.failure?.message}</AdeccaError> : null}
      {files.length ? (
        <ul>
          {files.map((file) => (
            <FileRow actions={actions} file={file} key={file.id} />
          ))}
        </ul>
      ) : null}
      {loading && !files.length ? (
        <p role="status">
          <span className="sr-only">Buscando archivos…</span>
          <Line w="60%" />
        </p>
      ) : null}
      {!loading && !failed && !files.length ? (
        <p>
          {actions.opened.has(node.id)
            ? "Esta actividad no tiene archivos."
            : "Vuelve a conectar ADECCA para ver sus archivos."}
        </p>
      ) : null}
      {actions.connected && (failed || files.length > 0) ? (
        <button
          className="empty-state-action"
          disabled={actions.busy !== null}
          onClick={() => actions.onOpenModule(node.id)}
          type="button"
        >
          <ArrowsClockwise aria-hidden="true" size={16} />
          {loading ? "Actualizando…" : failed ? "Reintentar" : "Actualizar archivos"}
        </button>
      ) : null}
    </div>
  );
}

function TreeNode({ node, actions }: { node: AdeccaNode; actions: TreeActions }) {
  if (node.type === "folder") {
    return (
      <li>
        <details open>
          <summary>
            <FolderSimple aria-hidden="true" size={20} weight="fill" />
            <strong>{node.name}</strong>
            <CaretDown aria-hidden="true" size={16} weight="bold" />
          </summary>
          {node.children.length ? (
            <Tree actions={actions} nodes={node.children} />
          ) : (
            <p className="adecca-empty">Esta carpeta está vacía.</p>
          )}
        </details>
      </li>
    );
  }

  if (node.icon !== ADECCA_RESOURCE_ICON) {
    return (
      <li className="adecca-external">
        <LinkIcon aria-hidden="true" size={20} />
        <span>{node.name}</span>
        <small>Solo en ADECCA</small>
      </li>
    );
  }

  return (
    <li>
      <details
        onToggle={(event) => {
          if (
            event.currentTarget.open &&
            actions.connected &&
            !actions.files[node.id] &&
            !actions.opened.has(node.id)
          )
            actions.onOpenModule(node.id);
        }}
      >
        <summary>
          <FileText aria-hidden="true" size={20} />
          <span>{node.name}</span>
          <CaretDown aria-hidden="true" size={16} weight="bold" />
        </summary>
        <ModuleFiles actions={actions} node={node} />
      </details>
    </li>
  );
}

function Tree({ nodes, actions }: { nodes: AdeccaNode[]; actions: TreeActions }) {
  return (
    <ul className="adecca-tree">
      {nodes.map((node) => (
        <TreeNode actions={actions} key={`${node.type}-${node.id}`} node={node} />
      ))}
    </ul>
  );
}

// Implements: REQ-ADECCA-28, REQ-ADECCA-29, REQ-ADECCA-30
export function AdeccaCourseView({
  courseId,
  connected,
  onBack,
  onExpired,
}: {
  courseId: string;
  connected: boolean;
  onBack: () => void;
  onExpired: () => void;
}) {
  const path = `/api/adecca/courses/${encodeURIComponent(courseId)}`;
  const [content, setContent] = useState<AdeccaCourseContent | null>(null);
  const [busy, setBusy] = useState<Busy>({ kind: "course" });
  const [failure, setFailure] = useState<{ id: string; message: string } | null>(null);
  const [opened, setOpened] = useState<ReadonlySet<string>>(new Set());

  const attempt = useCallback(
    async (next: NonNullable<Busy>, run: () => Promise<void>) => {
      setBusy(next);
      setFailure(null);

      try {
        await run();
      } catch (cause) {
        console.error("[ADECCA]:", cause);
        setFailure({
          id: next.kind === "course" ? "" : next.id,
          message: accessErrorMessage(cause),
        });

        if (cause instanceof AdeccaRequestError && cause.code === "expired") onExpired();
      } finally {
        setBusy(null);
      }
    },
    [onExpired]
  );

  useEffect(() => {
    let alive = true;
    void Promise.resolve().then(() => {
      if (!alive) return;
      void attempt({ kind: "course" }, async () => {
        const stored = await requestAdecca(path, adeccaCourseContentSchema);

        if (!alive) return;
        setContent(stored);

        if (stored.tree !== null || !connected) return;
        const synced = await requestAdecca(path, adeccaCourseContentSchema, "POST");

        if (alive) setContent(synced);
      });
    });
    return () => {
      alive = false;
    };
  }, [attempt, connected, path]);

  const syncCourse = () =>
    attempt({ kind: "course" }, async () => {
      setContent(await requestAdecca(path, adeccaCourseContentSchema, "POST"));
    });

  const actions: TreeActions = {
    busy,
    connected,
    files: content?.files ?? {},
    opened,
    failure,
    onDownload: (file) => void attempt({ kind: "file", id: file.id }, () => downloadAdecca(file)),
    onOpenModule: (id) =>
      void attempt({ kind: "module", id }, async () => {
        setContent(
          await requestAdecca(
            `${path}/modules/${encodeURIComponent(id)}`,
            adeccaCourseContentSchema,
            "POST"
          )
        );
        setOpened((previous) => new Set(previous).add(id));
      }),
  };
  const loading = busy?.kind === "course";
  const tree = content?.tree ?? null;

  return (
    <section className="adecca-view">
      <button className="adecca-back" data-hardware-back onClick={onBack} type="button">
        <ArrowLeft aria-hidden="true" size={18} />
        Ramos de ADECCA
      </button>
      <div className="page-head">
        <div>
          <h1>{content?.course.name ?? "Ramo de ADECCA"}</h1>
          {content?.syncedAt ? (
            <p className="num">Actualizado el {formatAdeccaDate(content.syncedAt)}</p>
          ) : null}
        </div>
        {connected && tree ? (
          <button
            className="secondary-button"
            disabled={busy !== null}
            onClick={() => void syncCourse()}
            type="button"
          >
            <ArrowsClockwise aria-hidden="true" size={18} />
            {loading ? "Actualizando…" : "Actualizar contenido"}
          </button>
        ) : null}
      </div>

      {failure?.id === "" && tree ? (
        <AdeccaError>{failure.message} Ves lo último que se sincronizó.</AdeccaError>
      ) : null}

      {!connected && tree ? (
        <p className="settings-note">
          Tu sesión de ADECCA venció. Vuelve a conectarla desde la lista de ramos para actualizar o
          descargar.
        </p>
      ) : null}

      {connected && tree?.length ? (
        <p className="settings-note">
          Al abrir una actividad, ADECCA puede marcarla como visitada.
        </p>
      ) : null}

      {loading && !tree ? (
        <div className="adecca-sheet" role="status">
          <span className="sr-only">Leyendo el contenido en ADECCA…</span>
          <Line w="46%" />
          <Line quiet w="62%" />
          <Line quiet w="54%" />
        </div>
      ) : null}

      {!loading && !tree ? (
        <AdeccaMessage
          action={
            connected && content ? (
              <button
                className="empty-state-action"
                onClick={() => void syncCourse()}
                type="button"
              >
                Reintentar
              </button>
            ) : undefined
          }
          title="Aún no tenemos el contenido de este ramo"
        >
          {failure?.message ?? "Vuelve a conectar ADECCA para leerlo."}
        </AdeccaMessage>
      ) : null}

      {tree && !tree.length ? (
        <AdeccaMessage title="Este ramo no tiene contenidos">
          Cuando se publiquen en ADECCA, actualiza esta página para verlos.
        </AdeccaMessage>
      ) : null}

      {tree?.length ? (
        <div className="adecca-sheet">
          <Tree actions={actions} nodes={tree} />
        </div>
      ) : null}
    </section>
  );
}
