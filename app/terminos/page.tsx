import type { Metadata } from "next";
import { LegalPage } from "@/components/legal/legal-page";
import { SUPPORT_EMAIL } from "@/lib/site";

export const metadata: Metadata = {
  title: "Términos de uso",
  description: "Las reglas para usar Space®: tu cuenta, tu catálogo, el contenido que publicas y los límites del plan gratis.",
  alternates: { canonical: "/terminos" },
};

export default function TermsPage() {
  return (
    <LegalPage title="Términos de uso" updated="1 de diciembre de 2026">
      <p>Al crear una cuenta en Space® aceptas estos términos. Space® es un servicio de Amoxtli Tech (amoxtli.tech), quien lo opera y ofrece.</p>

      <h2>Qué es Space</h2>
      <p>
        Una herramienta para publicar un catálogo digital con un link propio. Los clientes arman su pedido en el catálogo y lo envían por WhatsApp al vendedor. Space no procesa los pagos de tus ventas, no cobra comisiones por venta y no interviene en la compra: el precio, el pago, la entrega y la garantía se acuerdan entre vendedor y comprador.
      </p>

      <h2>Tu cuenta</h2>
      <ul>
        <li>Debes dar datos verdaderos y mantener seguro tu acceso.</li>
        <li>Eres responsable de lo que se haga desde tu cuenta.</li>
        <li>Cada cuenta administra una tienda.</li>
      </ul>

      <h2>Tu contenido</h2>
      <p>
        Los productos, textos y fotos que publicas son tuyos. Nos autorizas a almacenarlos y mostrarlos para operar tu catálogo. Declaras que tienes derecho a usarlos y que no infringen derechos de terceros.
      </p>

      <h2>Usos no permitidos</h2>
      <ul>
        <li>Vender productos o servicios ilegales, falsificados o que pongan en riesgo a las personas.</li>
        <li>Publicar contenido engañoso, ofensivo o que viole derechos de otros.</li>
        <li>Intentar acceder a cuentas ajenas, vulnerar el servicio o inflar sus contadores.</li>
      </ul>
      <p>Podemos ocultar contenido o suspender cuentas que incumplan estas reglas.</p>

      <h2>Plan gratis y límites</h2>
      <p>
        El plan gratis incluye un número limitado de productos, fotos por producto y categorías. Los límites vigentes se muestran en tu panel y pueden cambiar con aviso previo.
      </p>

      <h2>Planes de pago y suscripción</h2>
      <p>
        Los planes Cohete y Estación son de pago y funcionan por suscripción, con pago mensual o anual a tu elección. Antes de pagar verás el plan, el monto y la periodicidad. Todos los precios están en pesos mexicanos (MXN) y los precios incluyen IVA y el monto que ves al pagar es el total que se cobra. Por ahora no emitimos facturas (CFDI); tu recibo de pago te llega por correo desde Stripe.
      </p>
      <ul>
        <li><strong>Cobro recurrente.</strong> Al suscribirte autorizas expresamente un cargo automático cada mes o cada año, según el periodo que elijas, a la tarjeta que registraste, por el monto del plan, en la misma fecha en que contrataste, hasta que canceles.</li>
        <li><strong>Pagos.</strong> Los procesa Stripe. Space no recibe ni guarda los datos de tu tarjeta.</li>
        <li><strong>Aviso de renovación.</strong> Te avisaremos por correo al menos 5 días naturales antes de cada renovación, para que puedas cancelar sin ningún cargo.</li>
        <li><strong>Cambio de plan.</strong> Puedes subir o bajar de plan en Mi cuenta, en «Administrar suscripción». Stripe calcula el ajuste y te lo muestra antes de confirmar.</li>
        <li><strong>Cancelación.</strong> Cancelas cuando quieras desde el mismo lugar, sin penalización y sin llamar a nadie. La cancelación se registra al momento y ya no se hacen más cargos; conservas tu plan hasta el cierre del periodo que ya pagaste. No se reembolsa el periodo en curso; si pagaste un año, conservas el plan hasta que termine ese año.</li>
        <li><strong>Al terminar el plan.</strong> Tu cuenta vuelve al plan gratis: conservas tus productos y tu catálogo, pero no podrás agregar más hasta estar dentro de los límites de ese plan.</li>
        <li><strong>Pago fallido.</strong> Si un cobro no se puede completar, Stripe lo reintentará durante unos días y te avisaremos. Si no se logra, tu cuenta vuelve al plan gratis.</li>
        <li><strong>Cambios de precio o de límites.</strong> Te avisaremos por correo con al menos 14 días de anticipación. Si no estás de acuerdo, puedes cancelar antes de que aplique y no se te cobrará el nuevo precio.</li>
      </ul>
      <p>
        Si algún cobro te parece incorrecto, escríbenos a {SUPPORT_EMAIL} con el correo de tu cuenta y lo revisamos. También puedes acudir a la Procuraduría Federal del Consumidor (Profeco).
      </p>

      <h2>Disponibilidad</h2>
      <p>Hacemos lo posible por mantener el servicio disponible, pero se ofrece tal cual y puede tener interrupciones. Te recomendamos conservar copia de tus fotos y datos.</p>

      <h2>Responsabilidad</h2>
      <p>
        Amoxtli Tech no es parte de las ventas entre vendedores y compradores y no responde por ellas. En la medida que la ley lo permita, nuestra responsabilidad se limita al valor que hayas pagado por el servicio en los 12 meses anteriores al hecho, que en el plan gratis es cero. Esto no limita los derechos que la Ley Federal de Protección al Consumidor te reconoce.
      </p>

      <h2>Cierre de cuenta</h2>
      <p>Puedes pedir que eliminemos tu cuenta y tu catálogo escribiendo a {SUPPORT_EMAIL}. El tratamiento de tus datos se describe en el Aviso de privacidad.</p>

      <h2>Cambios y ley aplicable</h2>
      <p>Podemos actualizar estos términos y publicaremos la versión vigente aquí. Se rigen por las leyes de los Estados Unidos Mexicanos; para cualquier controversia, las partes se someten a los tribunales competentes de la Ciudad de México, salvo que la ley te permita acudir a otro lugar o ante Profeco.</p>
    </LegalPage>
  );
}
