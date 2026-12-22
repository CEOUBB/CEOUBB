"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import {
  Article,
  ArrowUpRight,
  CalendarBlank,
  CaretDown,
  ClipboardText,
  DownloadSimple,
  EyeSlash,
  File as FileIcon,
  FileDoc,
  FilePdf,
  FilePpt,
  FileXls,
  FileZip,
  ImageSquare,
  LinkSimple,
  WarningCircle,
  type Icon,
} from "@phosphor-icons/react";
import {
  classroomFileBlob,
  type ClassroomAttachment,
  type CoursePost,
} from "../../../lib/firebase-classroom-client";
import {
  FILE_KIND_LABELS,
  displayName,
  fileKind,
  filesOf,
  formatSchedule,
  type FileKind,
} from "../../../lib/course-page";
import { countdown, daysUntil, evaluationUrgency, formatBytes } from "../../../lib/portal-utils";
import { safeLinkDestination } from "../../../lib/rich-text-validate";
import { RichText } from "./RichText";

export type OpenAttachment = (file: { name: string; storagePath: string }) => void;

const FILE_ICONS: Record<FileKind, Icon> = {
  pdf: FilePdf,
  image: ImageSquare,
  archive: FileZip,
  slides: FilePpt,
  sheet: FileXls,
  document: FileDoc,
  file: FileIcon,
};

export function FileKindIcon({
  contentType,
  name,
  size,
}: {
  contentType: string;
  name: string;
  size: number;
}) {
  const KindIcon = FILE_ICONS[fileKind(contentType, name)];
  return <KindIcon aria-hidden="true" size={size} />;
}

function hostOf(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

// Implements: REQ-PAGE-02, REQ-PUB-09
export function FileRow({
  file,
  label,
  openAttachment,
}: {
  file: ClassroomAttachment;
  label: string;
  openAttachment: OpenAttachment;
}) {
  const kind = FILE_KIND_LABELS[fileKind(file.contentType, file.storagePath || file.name)];
  return (
    <button
      className="page-file"
      onClick={() => openAttachment(file)}
      title={`Descargar ${file.name} (${file.size > 0 ? `${kind}, ${formatBytes(file.size)}` : kind})`}
      type="button"
    >
      <FileKindIcon contentType={file.contentType} name={file.storagePath || file.name} size={24} />
      <strong>{label}</strong>
      <DownloadSimple aria-hidden="true" className="page-file-action" size={16} />
    </button>
  );
}

// Implements: REQ-PAGE-02, REQ-SEC-12
export function LinkRow({ item }: { item: CoursePost }) {
  const safePostLink = item.linkUrl ? safeLinkDestination(item.linkUrl) : null;
  if (!safePostLink) return null;
  const host = hostOf(safePostLink);
  return (
    <a
      className="page-file page-link"
      href={safePostLink}
      rel="noopener noreferrer"
      target="_blank"
      title={host}
    >
      <LinkSimple aria-hidden="true" size={24} />
      <strong>{item.title || host}</strong>
      <ArrowUpRight aria-hidden="true" className="page-file-action" size={16} />
    </a>
  );
}

const DUE_WINDOW_DAYS = 7;

// Implements: REQ-PAGE-02
function DueNote({ date }: { date: string }) {
  const days = daysUntil(date);
  if (days === null || days < 0 || days > DUE_WINDOW_DAYS) return null;
  return (
    <span className="page-due" data-urgency={evaluationUrgency(date)}>
      Vence {countdown(date).toLowerCase()}
    </span>
  );
}

type ImageState = { url: string; width: number; height: number; failed: boolean };

// Implements: REQ-PAGE-02, REQ-SEC-02
function ImageFigure({
  file,
  caption,
  openAttachment,
}: {
  file: ClassroomAttachment;
  caption: string;
  openAttachment: OpenAttachment;
}) {
  const [image, setImage] = useState<ImageState>({ url: "", width: 0, height: 0, failed: false });
  const frame = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const node = frame.current;
    if (!node) return;
    let url = "";
    let cancelled = false;
    const load = () =>
      classroomFileBlob(file.storagePath)
        .then(async (blob) => {
          if (cancelled) return;
          if (!blob) {
            setImage({ url: "", width: 0, height: 0, failed: true });
            return;
          }

          const bitmap = await createImageBitmap(blob);
          const { width, height } = bitmap;
          bitmap.close();
          if (cancelled) return;
          url = URL.createObjectURL(blob);
          setImage({ url, width, height, failed: false });
        })
        .catch(() => {
          if (!cancelled) setImage({ url: "", width: 0, height: 0, failed: true });
        });
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        observer.disconnect();
        void load();
      },
      { rootMargin: "600px 0px" }
    );
    observer.observe(node);
    return () => {
      cancelled = true;
      observer.disconnect();
      if (url) URL.revokeObjectURL(url);
    };
  }, [file.storagePath]);

  return (
    <figure className="page-image">
      <button
        aria-label={caption ? `Abrir imagen: ${caption}` : "Abrir imagen"}
        className="page-image-frame"
        data-state={image.url ? "ready" : image.failed ? "failed" : "loading"}
        onClick={() => openAttachment(file)}
        ref={frame}
        type="button"
      >
        {image.url ? (
          <Image alt="" height={image.height} src={image.url} unoptimized width={image.width} />
        ) : image.failed ? (
          <span className="page-image-fallback">
            <WarningCircle aria-hidden="true" size={18} />
            No se pudo cargar la imagen. Ábrela para descargarla.
          </span>
        ) : (
          <span aria-hidden="true" className="sk page-image-bone" />
        )}
      </button>
      {caption && <figcaption>{caption}</figcaption>}
    </figure>
  );
}

export function FileList({
  files,
  firstLabel,
  openAttachment,
}: {
  files: ClassroomAttachment[];
  firstLabel?: string;
  openAttachment: OpenAttachment;
}) {
  if (files.length === 0) return null;
  return (
    <div className="page-files">
      {files.map((file, index) => (
        <FileRow
          file={file}
          key={file.storagePath}
          label={index === 0 && firstLabel ? firstLabel : displayName(file.name)}
          openAttachment={openAttachment}
        />
      ))}
    </div>
  );
}

// Implements: REQ-PAGE-02
export function PageItemContent({
  item,
  expanded = false,
  open = false,
  openAttachment,
}: {
  item: CoursePost;
  expanded?: boolean;
  open?: boolean;
  openAttachment: OpenAttachment;
}) {
  const files = filesOf(item);

  if (item.itemType === "link") return <LinkRow item={item} />;
  if (item.itemType === "image") {
    const [image] = files;
    return image ? (
      <ImageFigure caption={item.title} file={image} openAttachment={openAttachment} />
    ) : null;
  }

  if (item.itemType === "file") {
    return <FileList files={files} firstLabel={item.title} openAttachment={openAttachment} />;
  }

  const content = (
    <>
      {item.body && <RichText body={item.body} />}
      {item.linkUrl && <LinkRow item={{ ...item, title: "" }} />}
      <FileList files={files} openAttachment={openAttachment} />
    </>
  );

  if (expanded || !item.title)
    return (
      <div className="page-text">
        {item.title && <h3>{item.title}</h3>}
        {content}
      </div>
    );

  const TextIcon = item.kind === "assessment" ? ClipboardText : Article;
  return (
    <details className="page-text" open={open}>
      <summary>
        <TextIcon aria-hidden="true" size={24} />
        <h3>{item.title}</h3>
        <DueNote date={item.dueDate} />
        <CaretDown aria-hidden="true" className="page-text-caret" size={16} />
      </summary>
      <div className="page-text-body">{content}</div>
    </details>
  );
}

// Implements: REQ-PAGE-05
export function VisibilityNote({
  hidden,
  publishAt,
  noun,
}: {
  hidden: boolean;
  publishAt: string;
  noun: "elemento" | "sección";
}) {
  if (!hidden) return null;
  const hiddenLabel = noun === "sección" ? "Oculta para estudiantes" : "Oculto para estudiantes";
  return (
    <p className="page-state">
      {publishAt ? (
        <>
          <CalendarBlank aria-hidden="true" size={14} />
          Se mostrará el <span className="num">{formatSchedule(publishAt)}</span>
        </>
      ) : (
        <>
          <EyeSlash aria-hidden="true" size={14} />
          {hiddenLabel}
        </>
      )}
    </p>
  );
}
