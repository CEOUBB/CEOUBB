import Link from "next/link";
import { SiteFooter } from "../site-footer";
import { PolicyHead } from "../policy-head";

export const metadata = {
  title: "Eliminar tu cuenta · Centro de Estudio UBB",
  description:
    "Cómo eliminar tu cuenta de Centro de Estudio UBB desde la app o la web, qué datos se borran y cuáles se conservan.",
};

export default function DeleteAccountPage() {
  return (
    <main className="policy-page" data-requirement="Implements: REQ-DATA-01">
      <a className="skip-link" href="#contenido-principal">
        Saltar al contenido principal
      </a>
      <PolicyHead />

      <article id="contenido-principal" tabIndex={-1}>
        <p className="privacy-date">
          Vigente desde el <time dateTime="2027-01-01">1 de enero de 2027</time>
        </p>
        <h1>Eliminar tu cuenta</h1>
        <p>
          Puedes eliminar tu cuenta de Centro de Estudio UBB, la aplicación publicada por CEOUBB, en
          cualquier momento y sin costo. El borrado es definitivo.
        </p>

        <ul className="policy-index">
          <li>
            <a href="#pasos">1. Eliminarla desde la app o la web</a>
          </li>
          <li>
            <a href="#sin-acceso">2. Pedirlo si no puedes entrar</a>
          </li>
          <li>
            <a href="#se-elimina">3. Qué se elimina</a>
          </li>
          <li>
            <a href="#se-conserva">4. Qué se conserva y por cuánto tiempo</a>
          </li>
        </ul>

        <h2 id="pasos">1. Eliminarla desde la app o la web</h2>
        <ol>
          <li>
            Inicia sesión en la app o en <Link href="/">ceoubb.com</Link>.
          </li>
          <li>
            Abre el menú de tu cuenta y entra a <strong>Configuración</strong>.
          </li>
          <li>
            Baja hasta <strong>Cuenta y seguridad</strong> y pulsa{" "}
            <strong>Eliminar mi cuenta</strong>.
          </li>
          <li>Escribe ELIMINAR para confirmar.</li>
        </ol>
        <p>
          Si figuras como docente a cargo de una sección, primero hay que reasignarla. Escríbenos y
          lo coordinamos contigo. La cuenta propietaria de la plataforma no se puede eliminar por
          esta vía.
        </p>

        <h2 id="sin-acceso">2. Pedirlo si no puedes entrar</h2>
        <p>
          Escribe a{" "}
          <a href="mailto:contacto@ceoubb.com?subject=Eliminar%20mi%20cuenta">
            contacto@ceoubb.com
          </a>{" "}
          desde el correo de tu cuenta con el asunto «Eliminar mi cuenta». Respondemos en un plazo
          máximo de 30 días corridos. También puedes pedir por ese medio que borremos solo una parte
          de tus datos, sin cerrar la cuenta.
        </p>

        <h2 id="se-elimina">3. Qué se elimina</h2>
        <p>Al confirmar, se borra de los sistemas activos:</p>
        <ul>
          <li>Tu acceso con Google y todas tus sesiones abiertas.</li>
          <li>Tu perfil: nombre, correo, rol y foto.</li>
          <li>Tu calendario personal, tus preferencias y el registro de avisos leídos.</li>
          <li>El identificador que usamos para enviarte notificaciones.</li>
          <li>Tus matrículas y tu avance en cada sección.</li>
          <li>Tu conexión con ADECCA y todo lo que trajiste desde ahí, si la usabas.</li>
          <li>Tus conversaciones como estudiante con el equipo docente.</li>
          <li>Los borradores de cuestionarios y el avance en actividades interactivas.</li>
        </ul>

        <h2 id="se-conserva">4. Qué se conserva y por cuánto tiempo</h2>
        <dl>
          <dt>Notas, evaluaciones rendidas, entregas e historial de puntajes</dt>
          <dd>
            Mientras la sección siga siendo consultable por sus participantes, o mientras una
            obligación legal o una disputa de calificación exijan conservarlos. Respaldan la
            corrección del docente y, en las entregas en equipo, el trabajo de tus compañeros.
          </dd>
          <dt>Material, avisos y mensajes enviados como parte del equipo docente</dt>
          <dd>Mientras la sección siga siendo consultable, porque pertenecen al curso.</dd>
          <dt>Solicitudes de soporte</dt>
          <dd>12 meses desde el envío, sin vínculo con la cuenta eliminada.</dd>
          <dt>Marca de cuenta cerrada</dt>
          <dd>
            Un identificador técnico, sin nombre ni correo, que impide que una sesión antigua vuelva
            a abrir la cuenta. Se conserva sin plazo de término.
          </dd>
        </dl>
        <p>
          Si quieres pedir que también borremos tus notas o entregas, escríbenos desde el correo de
          tu cuenta antes de eliminarla: después ya no podemos comprobar que son tuyas. Revisaremos
          el caso y te diremos qué se borró, qué se conserva y por qué.
        </p>

        <nav aria-label="Documentos relacionados">
          Ver también la{" "}
          <Link prefetch={false} href="/privacidad">
            política de privacidad
          </Link>{" "}
          y los{" "}
          <Link prefetch={false} href="/terminos">
            términos de uso
          </Link>
          .
        </nav>
      </article>
      <SiteFooter />
    </main>
  );
}
