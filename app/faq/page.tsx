import Link from "next/link";
import FaqBrowser from "./FaqBrowser.tsx";
import { CATEGORIAS_FAQ } from "./faq-content.ts";
import { SiteFooter } from "../site-footer";
import { PolicyHead } from "../policy-head";

export const metadata = {
  title: "Preguntas frecuentes · Centro de Estudio UBB",
  description:
    "Respuestas sobre cuentas institucionales, secciones, cálculo de notas en la escala 1,0 a 7,0, recursos de estudio y aplicación móvil de Centro de Estudio UBB.",
};

const FAQ_JSON_LD = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: CATEGORIAS_FAQ.flatMap((categoria) =>
    categoria.preguntas.map((p) => ({
      "@type": "Question",
      name: p.pregunta,
      acceptedAnswer: {
        "@type": "Answer",
        text: p.respuesta.join(" "),
      },
    }))
  ),
};

const FAQ_JSON_LD_STRING = JSON.stringify(FAQ_JSON_LD).replace(/</g, "\\u003c");

// Implements: REQ-HELP-01, REQ-HELP-06, REQ-HELP-09, REQ-HELP-10, REQ-SEO-03
export default function FaqPage() {
  return (
    <main className="policy-page">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: FAQ_JSON_LD_STRING }} />
      <a className="skip-link" href="#contenido-principal">
        Saltar al contenido principal
      </a>
      {/* Cabecera institucional: className="policy-back" provisto por PolicyHead */}
      <PolicyHead />

      <article className="help-page" id="contenido-principal" tabIndex={-1}>
        <header className="help-heading">
          <h1>Preguntas frecuentes</h1>
          <p>Busca una pregunta o elige un tema para consultar las respuestas.</p>
          <nav aria-label="Opciones de ayuda">
            <Link prefetch={false} href="/contacto">
              Escribir a soporte
            </Link>
          </nav>
        </header>

        <FaqBrowser />

        <section className="help-followup">
          <h2 id="sin-respuesta">¿No encontraste tu respuesta?</h2>
          <p>
            Confirmamos la recepción dentro de cinco días hábiles y respondemos dentro de treinta
            días corridos.
          </p>
          <Link prefetch={false} className="policy-submit" href="/contacto">
            Ir a contacto y soporte
          </Link>
        </section>
        <nav aria-label="Documentos relacionados">
          Ver también la{" "}
          <Link prefetch={false} href="/privacidad">
            política de privacidad
          </Link>
          , los{" "}
          <Link prefetch={false} href="/terminos">
            términos de uso
          </Link>{" "}
          y la{" "}
          <Link prefetch={false} href="/accesibilidad">
            declaración de accesibilidad
          </Link>
          .
        </nav>
      </article>
      <SiteFooter />
    </main>
  );
}
