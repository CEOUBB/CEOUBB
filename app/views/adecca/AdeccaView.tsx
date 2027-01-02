"use client";

import { useCallback, useEffect, useState } from "react";
import { parseAsString, useQueryState } from "nuqs";
import { ArrowsClockwise, CaretRight, PlugsConnected } from "@phosphor-icons/react";
import { Fold } from "../../../components/Fold";
import { accessErrorMessage } from "../../../lib/access-errors";
import { requestAdecca } from "../../../lib/adecca/live-browser";
import {
  adeccaConnectionSchema,
  type AdeccaConnection,
  type AdeccaCourse,
} from "../../../lib/adecca/live-contract";
import { AdeccaAccessForm, type AdeccaCredentials } from "../../components/AdeccaAccessForm";
import { AdeccaSkeleton } from "../ViewSkeletons";
import { AdeccaCourseView } from "./AdeccaCourseView";
import { AdeccaDisconnectDialog } from "./AdeccaDisconnectDialog";
import { AdeccaError, AdeccaMessage, formatAdeccaDate } from "./adecca-parts";

const CONNECTION_PATH = "/api/adecca/connection";

function CourseList({
  courses,
  onOpen,
}: {
  courses: AdeccaCourse[];
  onOpen: (id: string) => void;
}) {
  return (
    <ul className="adecca-courses">
      {courses.map((course) => (
        <li key={course.id}>
          <button onClick={() => onOpen(course.id)} type="button">
            <span>
              <strong>{course.name}</strong>
              <small className="num">
                {[course.period, course.campus].filter(Boolean).join(", ")}
              </small>
            </span>
            <CaretRight aria-hidden="true" size={16} weight="bold" />
          </button>
        </li>
      ))}
    </ul>
  );
}

// Implements: REQ-ADECCA-21, REQ-ADECCA-25, REQ-ADECCA-28, REQ-ADECCA-30
export function AdeccaView() {
  const [connection, setConnection] = useState<AdeccaConnection | null>(null);
  const [error, setError] = useState("");
  const [syncing, setSyncing] = useState(false);
  const [reconnecting, setReconnecting] = useState(false);
  const [disconnecting, setDisconnecting] = useState(false);
  const [courseId, setCourseId] = useQueryState(
    "ramo",
    parseAsString.withDefault("").withOptions({ history: "push" })
  );

  const load = useCallback(async () => {
    try {
      setConnection(await requestAdecca(CONNECTION_PATH, adeccaConnectionSchema));
      setError("");
    } catch (cause) {
      console.error("[ADECCA]:", cause);
      setError(accessErrorMessage(cause));
    }
  }, []);

  useEffect(() => {
    let alive = true;
    void Promise.resolve().then(() => (alive ? load() : undefined));
    return () => {
      alive = false;
    };
  }, [load]);

  const expire = useCallback(() => void load(), [load]);

  async function connect(credentials: AdeccaCredentials) {
    setConnection(
      await requestAdecca(CONNECTION_PATH, adeccaConnectionSchema, "POST", credentials)
    );
    setReconnecting(false);
    setError("");
  }

  async function syncCourses() {
    setSyncing(true);
    setError("");

    try {
      setConnection(await requestAdecca("/api/adecca/courses", adeccaConnectionSchema, "POST"));
    } catch (cause) {
      await load();
      console.error("[ADECCA]:", cause);
      setError(accessErrorMessage(cause));
    } finally {
      setSyncing(false);
    }
  }

  if (!connection && !error) return <AdeccaSkeleton />;

  if (!connection) {
    return (
      <section className="adecca-view">
        <div className="page-head">
          <h1>ADECCA</h1>
        </div>
        <AdeccaMessage
          action={
            <button className="empty-state-action" onClick={() => void load()} type="button">
              Reintentar
            </button>
          }
          title="No pudimos abrir tu conexión"
        >
          {error}
        </AdeccaMessage>
      </section>
    );
  }

  if (connection.state === "unavailable") {
    return (
      <section className="adecca-view">
        <div className="page-head">
          <h1>ADECCA</h1>
        </div>
        <AdeccaMessage title="La conexión está en pausa">
          Por ahora no es posible usar ADECCA desde aquí. Tu cuenta y tus ramos de Centro de Estudio
          UBB funcionan como siempre.
        </AdeccaMessage>
      </section>
    );
  }

  if (connection.state === "disconnected") {
    return (
      <section className="adecca-view">
        <div className="page-head">
          <div>
            <h1>Conectar ADECCA</h1>
            {connection.eligible ? (
              <p>Mira tus ramos, contenidos y archivos de ADECCA sin salir de aquí.</p>
            ) : null}
          </div>
        </div>
        {connection.eligible ? (
          <div className="settings-panel">
            <AdeccaAccessForm
              buttonClass="primary-button"
              onSubmit={connect}
              submitLabel="Conectar"
            />
          </div>
        ) : (
          <AdeccaMessage title="Tu cuenta usa un correo externo">
            ADECCA solo puede conectarse a la cuenta que tiene el mismo correo institucional. Como
            entraste con una dirección de fuera de la universidad, no hay una cuenta de ADECCA que
            podamos asociar. Tu acceso con Google no cambia.
          </AdeccaMessage>
        )}
      </section>
    );
  }

  const connected = connection.state === "connected";

  if (courseId) {
    return (
      <AdeccaCourseView
        connected={connected}
        courseId={courseId}
        key={courseId}
        onBack={() => void setCourseId(null)}
        onExpired={expire}
      />
    );
  }

  const current = connection.courses.filter((course) => course.current);
  const previous = connection.courses.filter((course) => !course.current);

  return (
    <section className="adecca-view">
      <div className="page-head">
        <div>
          <h1>ADECCA</h1>
          {connection.syncedAt ? (
            <p className="num">Actualizado el {formatAdeccaDate(connection.syncedAt)}</p>
          ) : null}
        </div>
        {connected ? (
          <button
            className="secondary-button"
            disabled={syncing}
            onClick={() => void syncCourses()}
            type="button"
          >
            <ArrowsClockwise aria-hidden="true" size={18} />
            {syncing ? "Actualizando…" : "Actualizar ramos"}
          </button>
        ) : null}
      </div>

      {error && connected ? (
        <AdeccaError>{error} Ves lo último que se sincronizó.</AdeccaError>
      ) : null}

      {!connected && reconnecting ? (
        <section aria-labelledby="adecca-reconnect" className="settings-panel">
          <h2 id="adecca-reconnect">Volver a conectar</h2>
          <AdeccaAccessForm
            buttonClass="primary-button"
            consented={connection.consented}
            onCancel={() => setReconnecting(false)}
            onSubmit={connect}
            submitLabel="Conectar"
          />
        </section>
      ) : null}

      {!connected && !reconnecting ? (
        <AdeccaMessage
          action={
            <button
              className="empty-state-action"
              onClick={() => setReconnecting(true)}
              type="button"
            >
              <PlugsConnected aria-hidden="true" size={16} />
              Volver a conectar
            </button>
          }
          title="Tu sesión de ADECCA venció"
        >
          Lo que ya sincronizaste sigue aquí. Para actualizar o descargar, ingresa otra vez tu
          contraseña de ADECCA: no la guardamos.
        </AdeccaMessage>
      ) : null}

      {current.length ? (
        <CourseList courses={current} onOpen={(id) => void setCourseId(id)} />
      ) : (
        <AdeccaMessage title="Sin ramos actuales">
          ADECCA no muestra ramos en curso para tu cuenta. Cuando aparezcan, actualiza esta página.
        </AdeccaMessage>
      )}

      {previous.length ? (
        <Fold title="Ramos anteriores">
          <CourseList courses={previous} onOpen={(id) => void setCourseId(id)} />
        </Fold>
      ) : null}

      <div className="settings-actions">
        <button
          className="secondary-button settings-logout"
          onClick={() => setDisconnecting(true)}
          type="button"
        >
          Desconectar ADECCA
        </button>
      </div>

      {disconnecting ? (
        <AdeccaDisconnectDialog
          onClose={() => setDisconnecting(false)}
          onDisconnected={(next) => {
            setDisconnecting(false);
            setConnection(next);
            setReconnecting(false);
            setError("");
          }}
          path={CONNECTION_PATH}
        />
      ) : null}
    </section>
  );
}
