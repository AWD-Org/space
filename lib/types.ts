export type Availability = "available" | "soldout" | "onrequest";
export type PaymentMethod = "efectivo" | "transferencia" | "tarjeta";
export type DeliveryMethod = "punto" | "domicilio" | "tienda";

export interface ImageRef {
  path: string;
  url: string;
}

export type SubscriptionStatus = "free" | "trial" | "active" | "past_due" | "canceled";

export interface Subscription {
  planName: string;
  status: SubscriptionStatus;
  /** Próxima renovación (ms). null: sin fecha. */
  renewsAt: number | null;
  /** Monto por periodo en centavos MXN, solo informativo. */
  amountCents: number | null;
  note: string;
  /** Periodo de cobro, solo informativo hasta conectar Stripe. */
  billing?: "monthly" | "annual";
  /** Cuenta de cortesía: plan sin cobro (no cuenta en el ingreso). */
  courtesy?: boolean;
  /** Ids de Stripe (solo si el cobro viene de Stripe). */
  stripeCustomerId?: string;
  stripeSubscriptionId?: string;
  /** La suscripción termina al cierre del periodo (el cliente ya canceló). */
  cancelAtPeriodEnd?: boolean;
  /** Desde cuándo está con pago pendiente (ms). Tras los días de gracia el plan de pago deja de contar. */
  pastDueSince?: number;
  updatedAt: number;
}

export interface Store {
  id: string; // = uid del dueño
  ownerId: string;
  ownerEmail: string | null;
  name: string;
  slug: string;
  tagline: string;
  whatsapp: string; // solo dígitos con lada de país, ej. 525512345678
  deliveryNote: string;
  paymentMethods: PaymentMethod[];
  /** Formas de entrega que el cliente puede elegir al pedir. Si falta (tiendas anteriores), se usan las de DEFAULT_DELIVERY. */
  deliveryMethods?: DeliveryMethod[];
  /** Redes sociales visibles en el catálogo (links https ya normalizados). */
  socials?: Partial<Record<"instagram" | "facebook" | "tiktok" | "youtube", string>>;
  accent: string; // color de acento del catálogo
  /** Cómo se ajustan las fotos a la tarjeta: "cover" llena y recorta, "contain" muestra la foto completa. Sin valor: "cover". */
  imageFit?: "cover" | "contain";
  /** Ocultar la tarjeta de Space del catálogo. Solo vale en planes de pago: con el plan gratis la tarjeta siempre se ve. */
  hideSpaceCard?: boolean;
  logo: ImageRef | null;
  isOpen: boolean;
  /** Pausa temporal pedida por el dueño (ms). Mientras no pase, el catálogo no toma pedidos. */
  pausedUntil?: number | null;
  status: "draft" | "published";
  plan: "free";
  /** Suscripción administrada a mano por el superadmin. Sin ella, la cuenta es gratis. */
  subscription?: Subscription;
  /** Límites especiales puestos a mano por el superadmin (vacío = el del plan). Se aplican en el servidor encima del plan. */
  limitOverrides?: { products?: number; categories?: number; imagesPerProduct?: number } | null;
  /** Plan a la medida (contrato aparte). Activa planes y cobro para esta tienda aunque el cobro general siga apagado; su plan no se cambia ni se cancela desde la cuenta. */
  customPlan?: "galaxia" | null;
  /** `locked` y `categoriesLocked`: productos y categorías fuera del plan (no cuentan contra el límite ni se muestran). */
  counts: { products: number; categories: number; locked?: number; categoriesLocked?: number };
  slugChangedAt: number | null;
  /** Tutorial del panel: qué pantallas ya vio la persona (se guarda en su cuenta, no en una cookie). */
  tutorial?: { enabled?: boolean; seen?: Record<string, number> };
  createdAt: number;
  updatedAt: number;
}

export interface Category {
  id: string;
  name: string;
  order: number;
  /** Quedó fuera del plan vigente: no se muestra en el catálogo ni cuenta contra el límite. */
  planLocked?: boolean;
}

/** Opciones de un producto (talla, tamaño, sabor…): nombre libre; la persona elige un valor de cada una. */
export const OPTION_SUGGESTIONS = ["Talla", "Tamaño", "Color", "Sabor", "Presentación"] as const;
export interface OptionValue {
  label: string;
  /** Precio extra en centavos (≥ 0) que suma este valor al precio base. */
  extra?: number;
  soldOut?: boolean;
  /** Unidades disponibles de este valor (solo cuando el producto tiene una única opción). Sin valor: no se lleva la cuenta. */
  stock?: number;
}
export interface ProductOption {
  name: string;
  values: OptionValue[];
}

export interface Product {
  id: string;
  name: string;
  slug: string;
  description: string;
  price: number | null; // centavos
  priceFrom: boolean;
  availability: Availability;
  visible: boolean;
  /** El plan vigente ya no alcanza para este producto: queda fuera del catálogo hasta que haya lugar o se mejore el plan. */
  planLocked?: boolean;
  categoryId: string | null;
  images: ImageRef[];
  /** Opciones a elegir al pedir; cada valor puede sumar un precio extra o marcarse agotado. */
  options?: ProductOption[];
  /** Unidades disponibles del producto (sin opciones, o con 2 o 3 opciones). null o ausente: no se lleva la cuenta. */
  stock?: number | null;
  order: number;
  createdAt: number;
  updatedAt: number;
}

/** Una venta registrada por el vendedor desde el panel. */
export interface Sale {
  id: string;
  productId: string;
  productName: string;
  /** Valor elegido cuando el producto tiene una única opción. */
  value?: string;
  qty: number;
  /** Precio por pieza al momento de la venta (centavos); null si el producto no tenía precio. */
  unitPrice: number | null;
  /** ¿Descontó del stock? Sirve para devolverlo al deshacer. */
  tracked: boolean;
  at: number;
  date: string; // AAAA-MM-DD
}

export interface DayStats {
  id: string; // AAAA-MM-DD
  date: string;
  views?: number;
  ordersSent?: number;
  productViews?: Record<string, number>;
}

export interface SessionUser {
  uid: string;
  email: string | null;
  name: string | null;
  emailVerified?: boolean;
}

export type ActionResult<T = undefined> = { ok: true; data?: T } | { ok: false; error: string };
