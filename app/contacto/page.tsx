import Link from "next/link";
import ContactForm from "./ContactForm.tsx";
import { SiteFooter } from "../site-footer";
import { PolicyHead } from "../policy-head";

export const metadata = {
  title: "Contacto y soporte · Centro de Estudio UBB",
  description:
    "Canales oficiales, plazos de respuesta y formulario de soporte de Centro de Estudio UBB para estudiantes y docentes de la Universidad del Bío-Bío.",
};

// Implements: REQ-HELP-01, REQ-HELP-02, REQ-HELP-09, REQ-HELP-10
export default function ContactoPage() {
  return (
    <main className="policy-page">
      <a className="skip-link" href="#contenido-principal">
        Saltar al contenido principal
      </a>
      {/* Cabecera institucional: className="policy-back" provisto por PolicyHead */}
      <PolicyHead />

      <article className="help-page" id="contenido-principal" tabIndex={-1}>
        <header className="help-heading">
          <h1>Contacto y soporte</h1>
          <p>Cuéntanos qué ocurrió o qué te gustaría mejorar. Te responderemos por correo.</p>
          <nav aria-label="Opciones de ayuda">
            <Link prefetch={false} href="/faq">
              Preguntas frecuentes
            </Link>
            <a href="#canales">Canales y plazos</a>
          </nav>
        </header>
        <div className="help-layout">
          <section className="help-form" aria-labelledby="formulario">
            <h2 id="formulario">Escríbenos</h2>
            <p>Puedes usar cualquier correo, incluso si no logras entrar al portal.</p>
            <ContactForm />
            <p>
              Eliminamos tu mensaje a los <span className="num">12</span> meses. Consulta la{" "}
              <Link prefetch={false} href="/privacidad">
                política de privacidad
              </Link>
              .
            </p>
          </section>
          <aside className="help-aside">
            <section>
              <h2 id="canales">Canales y plazos</h2>
              <p>
                Si prefieres escribir directamente, el formulario y{" "}
                <a href="mailto:contacto@ceoubb.com">contacto@ceoubb.com</a> llegan al mismo equipo.
              </p>
              <dl>
                <dt>Acuse de recibo</dt>
                <dd>
                  Dentro de <span className="num">cinco</span> días hábiles.
                </dd>
                <dt>Respuesta</dt>
                <dd>
                  Dentro de <span className="num">treinta</span> días corridos. Los problemas de
                  acceso tienen prioridad.
                </dd>
              </dl>
            </section>
            <section>
              <h2 id="antes-de-escribir">Antes de escribir</h2>
              <p>
                Si no ves un ramo o tienes dudas sobre tus notas, revisa las{" "}
                <Link prefetch={false} href="/faq">
                  preguntas frecuentes
                </Link>
                .
              </p>
              <p>
                Para informar una{" "}
                <Link prefetch={false} href="/accesibilidad">
                  barrera de accesibilidad
                </Link>
                , indica la página y qué intentabas hacer. Se aplican los mismos plazos.
              </p>
              <p>
                También puedes solicitar el acceso, la rectificación o la eliminación de tus datos
                por este medio.
              </p>
            </section>
            <section>
              <h2 id="que-no-resolvemos">Trámites universitarios</h2>
              <p>
                CEOUBB es una plataforma estudiantil independiente y no representa a la Universidad
                del Bío-Bío. Para matrículas, actas, becas y trámites curriculares, usa los canales
                de la universidad.
              </p>
              <Link prefetch={false} href="/terminos">
                Términos de uso
              </Link>
            </section>
          </aside>
        </div>
      </article>
      <SiteFooter />
    </main>
  );
}
