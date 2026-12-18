// Función programada de Netlify: una vez al día llama a la ruta que ajusta las cuentas con el cobro pendiente vencido.
// Necesita CRON_SECRET (el mismo valor en la app y aquí). Netlify solo corre las programadas en el deploy de producción.
export default async () => {
  const base = process.env.URL;
  const secret = process.env.CRON_SECRET;
  if (!base || !secret) return;
  const res = await fetch(`${base}/api/cron/plan-enforcement`, { headers: { authorization: `Bearer ${secret}` } });
  if (!res.ok) console.error("plan-enforcement", res.status);
};

export const config = { schedule: "0 12 * * *" };
