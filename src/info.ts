import { supabase } from "./lib/supabase";

export type Faq = { id: string; question: string; answer: string; position: number };
export type Contact = { email: string; phone: string; whatsapp: string; instagram: string };
export type PublicReview = { id: string; rating: number; comment: string; createdAt: string };

export async function fetchFaq(): Promise<Faq[]> {
  const { data, error } = await supabase
    .from("faq_items")
    .select("id,question,answer,position")
    .order("position", { ascending: true });
  if (error) throw error;
  return data ?? [];
}

export async function fetchContact(): Promise<Contact> {
  const { data, error } = await supabase
    .from("store_settings")
    .select("whatsapp_number,contact_email,contact_phone,instagram")
    .eq("id", 1)
    .maybeSingle();
  if (error) throw error;
  return {
    email: data?.contact_email ?? "",
    phone: data?.contact_phone ?? "",
    whatsapp: data?.whatsapp_number ?? "",
    instagram: data?.instagram ?? "",
  };
}

export const instagramUrl = (value: string) =>
  value.startsWith("http") ? value : `https://instagram.com/${value.replace(/^@/, "")}`;

export async function fetchPublicReviews(limit = 6): Promise<PublicReview[]> {
  const { data, error } = await supabase
    .from("reviews")
    .select("id,rating,comment,created_at")
    .eq("hidden", false)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw error;
  return (data ?? []).map((r) => ({
    id: r.id as string,
    rating: Number(r.rating),
    comment: (r.comment as string | null) ?? "",
    createdAt: r.created_at as string,
  }));
}

export async function fetchMyReview(orderId: string): Promise<{ rating: number; comment: string } | null> {
  const { data, error } = await supabase.from("reviews").select("rating,comment").eq("order_id", orderId).maybeSingle();
  if (error) {
    console.error("Erro ao ler avaliação:", error.message);
    return null;
  }
  return data ? { rating: Number(data.rating), comment: data.comment ?? "" } : null;
}

export async function submitReview(orderId: string, userId: string, rating: number, comment: string): Promise<string | null> {
  const { error } = await supabase
    .from("reviews")
    .insert({ order_id: orderId, user_id: userId, rating, comment: comment.trim() || null });
  return error ? error.message : null;
}
