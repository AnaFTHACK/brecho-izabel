import { supabase } from "./lib/supabase";

export const categoryLabels: Record<string, string> = {
  feminino: "Feminino",
  masculino: "Masculino",
  infantil: "Infantil",
};

export const conditionLabels: Record<string, string> = {
  novo_com_etiquetas: "Novo com etiqueta",
  otimo: "Ótimo estado",
  bom: "Bom estado",
  com_marcas_de_uso: "Com marcas de uso",
};

export const usageLabels: Record<string, string> = {
  nunca_usado: "Nunca usado",
  menos_6_meses: "Menos de 6 meses",
  "6_meses_a_1_ano": "6 meses a 1 ano",
  "1_a_2_anos": "1 a 2 anos",
  mais_2_anos: "Mais de 2 anos",
  nao_informado: "Não informado",
};

export const formatPrice = (value: number) =>
  value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export type CatalogProduct = {
  id: string;
  name: string;
  categoryKey: string;
  category: string;
  typeName: string;
  brand: string;
  size: string;
  price: number;
  condition: string | null;
  usage: string | null;
  measures: string;
  imperfections: string;
  description: string;
  reserved: boolean;
  createdAt: string;
  photos: string[];
};

const BUCKET = "product-photos";
const SELECT =
  "id,name,category,size,price,imperfections,measures,condition,usage_time,description,status,created_at,brands(name),piece_types(name),product_photos(path,position)";

const photoUrl = (path: string) => supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;

function toProduct(row: any): CatalogProduct {
  const photos = [...(row.product_photos ?? [])]
    .sort((a: { position: number }, b: { position: number }) => a.position - b.position)
    .map((p: { path: string }) => photoUrl(p.path));
  return {
    id: row.id,
    name: row.name ?? "",
    categoryKey: row.category ?? "",
    category: categoryLabels[row.category] ?? "",
    typeName: row.piece_types?.name ?? "",
    brand: row.brands?.name ?? "",
    size: row.size ?? "",
    price: Number(row.price ?? 0),
    condition: row.condition ?? null,
    usage: row.usage_time ?? null,
    measures: row.measures ?? "",
    imperfections: row.imperfections ?? "",
    description: row.description ?? "",
    reserved: row.status === "reserved",
    createdAt: row.created_at ?? "",
    photos,
  };
}

async function expire() {
  const { error } = await supabase.rpc("expire_reservations");
  if (error) console.error("expire_reservations:", error.message);
}

export async function fetchCatalog(): Promise<CatalogProduct[]> {
  await expire();
  const { data, error } = await supabase
    .from("products")
    .select(SELECT)
    .in("status", ["available", "reserved"])
    .order("created_at", { ascending: false });
  if (error) throw error;
  return (data ?? []).map(toProduct);
}

export async function fetchProduct(id: string): Promise<CatalogProduct | null> {
  await expire();
  const { data, error } = await supabase
    .from("products")
    .select(SELECT)
    .eq("id", id)
    .in("status", ["available", "reserved"])
    .maybeSingle();
  if (error) throw error;
  return data ? toProduct(data) : null;
}

export async function fetchProductsByIds(ids: string[]): Promise<CatalogProduct[]> {
  if (!ids.length) return [];
  await expire();
  const { data, error } = await supabase
    .from("products")
    .select(SELECT)
    .in("id", ids)
    .in("status", ["available", "reserved"]);
  if (error) throw error;
  return (data ?? []).map(toProduct);
}
