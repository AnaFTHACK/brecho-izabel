import { supabase } from "./lib/supabase";
import { formatPrice } from "./catalog";

export type ShippingRegion = "grande_sp" | "interior" | "outros" | "retirada";

export const statusLabels: Record<string, string> = {
  awaiting_payment: "Aguardando pagamento",
  payment_confirmed: "Pagamento confirmado",
  preparing: "Em preparação",
  shipped: "Enviado",
  ready_for_pickup: "Pronto para retirada",
  completed: "Concluído",
  cancelled: "Cancelado",
};

export const formatOrderNumber = (n: number) => `IZ-${n}`;
export const onlyDigits = (value: string) => value.replace(/\D/g, "");
export const formatCep = (value: string) => {
  const d = onlyDigits(value).slice(0, 8);
  return d.length > 5 ? `${d.slice(0, 5)}-${d.slice(5)}` : d;
};

export function regionFromCep(cep: string): ShippingRegion | null {
  const d = onlyDigits(cep);
  if (d.length !== 8) return null;
  const n = Number(d);
  if (n >= 1000000 && n <= 9999999) return "grande_sp";
  if (n >= 10000000 && n <= 19999999) return "interior";
  return "outros";
}

export type Address = {
  cep: string;
  street: string;
  number: string;
  complement: string;
  neighborhood: string;
  city: string;
  state: string;
};
export const emptyAddress: Address = {
  cep: "",
  street: "",
  number: "",
  complement: "",
  neighborhood: "",
  city: "",
  state: "",
};

export async function lookupCep(cep: string): Promise<Partial<Address> | null> {
  const d = onlyDigits(cep);
  if (d.length !== 8) return null;
  try {
    const res = await fetch(`https://viacep.com.br/ws/${d}/json/`);
    if (!res.ok) return null;
    const data = await res.json();
    if (data.erro) return null;
    return {
      street: data.logradouro ?? "",
      neighborhood: data.bairro ?? "",
      city: data.localidade ?? "",
      state: data.uf ?? "",
    };
  } catch {
    return null;
  }
}

export async function fetchShippingRates(): Promise<Record<string, number>> {
  const { data, error } = await supabase.from("shipping_rates").select("region,price");
  if (error) throw error;
  const rates: Record<string, number> = {};
  for (const row of data ?? []) rates[row.region as string] = Number(row.price);
  return rates;
}

export type StoreSettings = { whatsapp: string; pickupNote: string };
export async function fetchStoreSettings(): Promise<StoreSettings> {
  const { data, error } = await supabase.from("store_settings").select("whatsapp_number,pickup_note").eq("id", 1).maybeSingle();
  if (error) throw error;
  return { whatsapp: data?.whatsapp_number ?? "", pickupNote: data?.pickup_note ?? "" };
}

export async function fetchSavedAddress(userId: string): Promise<Address | null> {
  const { data, error } = await supabase.from("addresses").select("*").eq("user_id", userId).maybeSingle();
  if (error || !data) return null;
  return {
    cep: data.cep ?? "",
    street: data.street ?? "",
    number: data.number ?? "",
    complement: data.complement ?? "",
    neighborhood: data.neighborhood ?? "",
    city: data.city ?? "",
    state: data.state ?? "",
  };
}

export async function saveAddress(userId: string, a: Address) {
  const { error } = await supabase.from("addresses").upsert({ user_id: userId, ...a });
  if (error) console.error("Erro ao salvar endereço:", error.message);
}

export type CreateOrderResult =
  | { ok: true; orderId: string; number: number; reservedUntil: string }
  | { ok: false; reason: "empty" | "unavailable" | "error"; unavailable: { id: string; name: string }[]; message?: string };

export async function createOrder(
  mode: "delivery" | "pickup",
  region: ShippingRegion,
  address: Address | null,
  acceptPartial: boolean,
): Promise<CreateOrderResult> {
  const { data, error } = await supabase.rpc("create_order", {
    p_delivery_mode: mode,
    p_region: region,
    p_address: address,
    p_accept_partial: acceptPartial,
  });
  if (error) {
    console.error("create_order:", error.message);
    if (error.message.includes("order_items_one_active_per_product"))
      return {
        ok: false,
        reason: "error",
        unavailable: [],
        message: "Uma das peças já está em outro pedido. Volte ao carrinho e atualize a página.",
      };
    return { ok: false, reason: "error", unavailable: [], message: error.message };
  }
  if (data?.ok) {
    return { ok: true, orderId: data.order_id, number: Number(data.number), reservedUntil: data.reserved_until };
  }
  return { ok: false, reason: data?.reason ?? "error", unavailable: data?.unavailable ?? [] };
}

export type OrderItem = { productId: string; name: string; price: number };
export type Order = {
  id: string;
  number: number;
  status: string;
  deliveryMode: "delivery" | "pickup";
  shippingRegion: string;
  shippingCost: number;
  subtotal: number;
  total: number;
  address: Address | null;
  reservedUntil: string;
  extensionMinutes: number;
  cancelReason: string | null;
  refundStatus: string;
  createdAt: string;
  items: OrderItem[];
};

export const ORDER_SELECT =
  "id,number,status,delivery_mode,shipping_region,shipping_cost,subtotal,total,address,reserved_until,extension_minutes,cancel_reason,refund_status,created_at,order_items(product_id,name_snapshot,price_snapshot)";

export function toOrder(row: any): Order {
  return {
    id: row.id,
    number: Number(row.number),
    status: row.status,
    deliveryMode: row.delivery_mode,
    shippingRegion: row.shipping_region,
    shippingCost: Number(row.shipping_cost),
    subtotal: Number(row.subtotal),
    total: Number(row.total),
    address: row.address ?? null,
    reservedUntil: row.reserved_until,
    extensionMinutes: Number(row.extension_minutes ?? 0),
    cancelReason: row.cancel_reason ?? null,
    refundStatus: row.refund_status ?? "none",
    createdAt: row.created_at,
    items: (row.order_items ?? []).map((i: { product_id: string; name_snapshot: string; price_snapshot: number }) => ({
      productId: i.product_id,
      name: i.name_snapshot,
      price: Number(i.price_snapshot),
    })),
  };
}

export async function fetchMyOrders(): Promise<Order[]> {
  await supabase.rpc("expire_reservations");
  const { data, error } = await supabase.from("orders").select(ORDER_SELECT).order("created_at", { ascending: false });
  if (error) throw error;
  return (data ?? []).map(toOrder);
}

export async function fetchOrder(id: string): Promise<Order | null> {
  await supabase.rpc("expire_reservations");
  const { data, error } = await supabase.from("orders").select(ORDER_SELECT).eq("id", id).maybeSingle();
  if (error) throw error;
  return data ? toOrder(data) : null;
}

export async function cancelMyOrder(id: string): Promise<string | null> {
  const { error } = await supabase.rpc("customer_cancel_order", { p_order: id });
  return error ? error.message : null;
}

export function whatsappLink(number: string, order: Order, customerName: string): string {
  const lines = [
    `Olá! Quero finalizar o pedido ${formatOrderNumber(order.number)}.`,
    ...order.items.map((i) => `• ${i.name} — ${formatPrice(i.price)}`),
    `Entrega: ${order.deliveryMode === "pickup" ? "retirada" : "envio"}${order.shippingCost > 0 ? ` (frete ${formatPrice(order.shippingCost)})` : ""}`,
    `Total: ${formatPrice(order.total)}`,
    customerName ? `Nome: ${customerName}` : "",
  ].filter(Boolean);
  return `https://wa.me/${onlyDigits(number)}?text=${encodeURIComponent(lines.join("\n"))}`;
}
