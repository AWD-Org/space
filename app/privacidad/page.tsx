import type { Metadata } from "next";
import { LegalPage } from "@/components/legal/legal-page";
import { SUPPORT_EMAIL } from "@/lib/site";

export const metadata: Metadata = {
  title: "Aviso de privacidad",
  description: "Qué datos recaba Space®, para qué los usa, con quién los comparte y cómo ejercer tus derechos ARCO.",
  alternates: { canonical: "/privacidad" },
};

export default function PrivacyPage() {
  return (
    <LegalPage title="Aviso de privacidad" updated="2 de diciembre de 2026">
      <p>
        Space® es un servicio de Amoxtli Tech (amoxtli.tech) para crear catálogos digitales y recibir pedidos por WhatsApp. Amoxtli Tech es responsable del tratamiento de los datos personales descritos aquí, conforme a la Ley Federal de Protección de Datos Personales en Posesión de los Particulares.
      </p>

      <h2>Responsable</h2>
      <p>
        Amoxtli Tech, con domicilio en Uhma 60-B, colonia Del Valle, alcaldía Benito Juárez, C.P. 03100, Ciudad de México. Contacto: {SUPPORT_EMAIL}.
      </p>

      <h2>Datos que recabamos</h2>
      <ul>
        <li>De quien abre una cuenta: nombre, correo electrónico y, si entra con Google, el identificador de su cuenta de Google. La contraseña la gestiona Firebase Authentication; Space no puede verla.</li>
        <li>De la tienda: nombre, link, frase, color, número de WhatsApp para pedidos, nota de entrega, formas de pago informativas, logo, productos, precios y fotos. Esta información es pública cuando la tienda se publica.</li>
        <li>De quien contrata un plan de pago: el estado de su suscripción (plan, fechas del periodo, si se cancela) y los identificadores de cliente y suscripción de Stripe. Los datos de la tarjeta los captura y guarda Stripe; Space no puede verlos.</li>
        <li>Contadores sin datos personales: visitas al catálogo, vistas de producto y pedidos enviados, por día.</li>
      </ul>

      <p>No recabamos datos personales sensibles.</p>

      <h2>Lo que no guardamos</h2>
      <p>
        Quien compra arma su pedido en su propio navegador y lo envía directamente por WhatsApp a la tienda. Space no almacena el nombre, la dirección ni la nota que el comprador escribe. La bolsa de compras se guarda solo en el dispositivo del comprador (almacenamiento local del navegador) y puede vaciarse en cualquier momento.
      </p>

      <h2>Para qué usamos los datos</h2>
      <ul>
        <li>Crear y mantener tu cuenta y tu catálogo.</li>
        <li>Mostrar tu catálogo a quien tenga tu link.</li>
        <li>Enviarte correos de la cuenta, como confirmar tu correo y restablecer tu contraseña.</li>
        <li>Cobrar y administrar tu suscripción, enviarte avisos de renovación y atender aclaraciones de cobro.</li>
        <li>Mostrarte estadísticas básicas de tu tienda y mejorar el servicio.</li>
      </ul>

      <h2>Cookies y almacenamiento local</h2>
      <p>
        Usamos una cookie técnica de sesión (necesaria para que permanezcas dentro de tu panel) y almacenamiento local para recordar la bolsa del comprador. No usamos cookies de publicidad.
      </p>
      <p>
        En la página de inicio y en el registro medimos las visitas de forma agregada (por ejemplo, de qué enlace llegas y si abres el registro) con PostHog, sin cookies ni almacenamiento en tu dispositivo y sin fines publicitarios. Los catálogos de las tiendas no cargan ninguna herramienta de análisis de terceros.
      </p>

      <h2>Con quién compartimos los datos</h2>
      <p>No vendemos datos personales. Para operar el servicio usamos proveedores que los procesan por cuenta de Amoxtli Tech:</p>
      <ul>
        <li>Google (Firebase Authentication y Firestore): cuentas y base de datos.</li>
        <li>Netlify: alojamiento del sitio.</li>
        <li>PostHog: analítica agregada de la página de inicio y del registro.</li>
        <li>Resend: envío de los correos de la cuenta.</li>
        <li>Stripe: cobro de las suscripciones y avisos de pago. Stripe trata los datos de pago como responsable independiente, bajo su propio aviso de privacidad.</li>
      </ul>
      <p>También podemos compartir datos si una autoridad competente lo requiere conforme a la ley.</p>

      <h2>Tus derechos ARCO</h2>
      <p>
        Puedes solicitar el acceso, la rectificación, la cancelación o la oposición al tratamiento de tus datos (derechos ARCO), escribiendo a {SUPPORT_EMAIL} desde el correo de tu cuenta. Responderemos en un máximo de 20 días hábiles. También puedes pausar tu tienda tú mismo desde Mi cuenta, en el panel. Para eliminar tu cuenta y tu catálogo, escríbenos y lo hacemos nosotros.
      </p>

      <h2>Autoridad</h2>
      <p>Si consideras que tu derecho a la protección de datos fue vulnerado, puedes acudir a la Secretaría Anticorrupción y Buen Gobierno, autoridad en la materia conforme a la ley vigente.</p>

      <h2>Cambios a este aviso</h2>
      <p>Si cambiamos este aviso, publicaremos la nueva versión en esta página con su fecha de actualización.</p>
    </LegalPage>
  );
}
