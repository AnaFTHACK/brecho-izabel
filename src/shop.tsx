import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { supabase } from "./lib/supabase";
import { useAuth } from "./auth";

export type ShopResult = "ok" | "login" | "error";

type ShopValue = {
  favoriteIds: Set<string>;
  cartIds: Set<string>;
  cartCount: number;
  toggleFavorite: (productId: string) => Promise<ShopResult>;
  addToCart: (productId: string) => Promise<ShopResult>;
  removeFromCart: (productId: string) => Promise<ShopResult>;
  refresh: () => Promise<void>;
};

const ShopContext = createContext<ShopValue | null>(null);

export function ShopProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const [favoriteIds, setFavoriteIds] = useState<Set<string>>(new Set());
  const [cartIds, setCartIds] = useState<Set<string>>(new Set());

  const refresh = useCallback(async () => {
    if (!userId) {
      setFavoriteIds(new Set());
      setCartIds(new Set());
      return;
    }
    const [fav, cart] = await Promise.all([
      supabase.from("favorites").select("product_id").eq("user_id", userId),
      supabase.from("cart_items").select("product_id").eq("user_id", userId),
    ]);
    if (fav.error) console.error("Erro ao ler favoritos:", fav.error.message);
    else setFavoriteIds(new Set(fav.data.map((r) => r.product_id as string)));
    if (cart.error) console.error("Erro ao ler carrinho:", cart.error.message);
    else setCartIds(new Set(cart.data.map((r) => r.product_id as string)));
  }, [userId]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const toggleFavorite = async (productId: string): Promise<ShopResult> => {
    if (!userId) return "login";
    const has = favoriteIds.has(productId);
    const query = has
      ? supabase.from("favorites").delete().eq("user_id", userId).eq("product_id", productId)
      : supabase.from("favorites").insert({ user_id: userId, product_id: productId });
    const { error } = await query;
    if (error) {
      console.error("Erro ao atualizar favoritos:", error.message);
      return "error";
    }
    setFavoriteIds((prev) => {
      const next = new Set(prev);
      if (has) next.delete(productId);
      else next.add(productId);
      return next;
    });
    return "ok";
  };

  const addToCart = async (productId: string): Promise<ShopResult> => {
    if (!userId) return "login";
    if (cartIds.has(productId)) return "ok";
    const { error } = await supabase.from("cart_items").insert({ user_id: userId, product_id: productId });
    if (error) {
      console.error("Erro ao adicionar ao carrinho:", error.message);
      return "error";
    }
    setCartIds((prev) => new Set(prev).add(productId));
    return "ok";
  };

  const removeFromCart = async (productId: string): Promise<ShopResult> => {
    if (!userId) return "login";
    const { error } = await supabase.from("cart_items").delete().eq("user_id", userId).eq("product_id", productId);
    if (error) {
      console.error("Erro ao remover do carrinho:", error.message);
      return "error";
    }
    setCartIds((prev) => {
      const next = new Set(prev);
      next.delete(productId);
      return next;
    });
    return "ok";
  };

  return (
    <ShopContext.Provider
      value={{ favoriteIds, cartIds, cartCount: cartIds.size, toggleFavorite, addToCart, removeFromCart, refresh }}
    >
      {children}
    </ShopContext.Provider>
  );
}

export function useShop() {
  const ctx = useContext(ShopContext);
  if (!ctx) throw new Error("useShop precisa estar dentro de <ShopProvider>");
  return ctx;
}
