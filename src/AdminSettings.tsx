import { useCallback, useEffect, useState } from "react";
import { supabase } from "./lib/supabase";
import { AIcon } from "./Admin";
import { formatPrice } from "./catalog";
import { fetchFaq, type Faq } from "./info";

type ReviewRow = {
  id: string;
  rating: number;
  comment: string | null;
  hidden: boolean;
  created_at: string;
  profiles: { full_name: string } | null;
};

export function AdminReviews() {
  const [reviews, setReviews] = useState<ReviewRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data, error: err } = await supabase
      .from("reviews")
      .select("id,rating,comment,hidden,created_at,profiles(full_name)")
      .order("created_at", { ascending: false });
    if (err) setError(err.message);
    else setReviews((data as unknown as ReviewRow[]) ?? []);
    setLoading(false);
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  const toggle = async (review: ReviewRow) => {
    const { error: err } = await supabase.from("reviews").update({ hidden: !review.hidden }).eq("id", review.id);
    if (err) setError(err.message);
    else setError(null);
    await load();
  };

  return (
    <div className="admin-view">
      <div className="admin-page-title">
        <div>
          <span className="admin-kicker">Comunidade</span>
          <h2>Avaliações</h2>
          <p>Avaliações de pedidos concluídos. Você pode ocultar ou mostrar cada uma; o texto não pode ser alterado.</p>
        </div>
      </div>
      {error && <p role="alert" style={{ color: "#8a1f1f" }}>{error}</p>}
      {loading && <p>Carregando...</p>}
      {!loading && reviews.length === 0 && <p>Ainda não há avaliações.</p>}
      <div className="review-list">
        {reviews.map((review) => (
          <article className="admin-panel review-card" key={review.id}>
            <div className="review-meta">
              <span className="avatar">{(review.profiles?.full_name || "C").slice(0, 1)}</span>
              <div>
                <strong>{review.profiles?.full_name || "Cliente"}</strong>
                <span>Compra verificada · {new Date(review.created_at).toLocaleDateString("pt-BR")}</span>
              </div>
              <span className={`moderation ${review.hidden ? "oculta" : "aprovada"}`}>
                {review.hidden ? "Oculta" : "Visível"}
              </span>
            </div>
            <div className="review-stars">
              {"★".repeat(review.rating)}
              {"☆".repeat(5 - review.rating)}
            </div>
            {review.comment && <blockquote>“{review.comment}”</blockquote>}
            <div className="review-actions">
              <button onClick={() => toggle(review)}>{review.hidden ? "Mostrar no site" : "Ocultar do site"}</button>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}

const REGION_LABELS: Record<string, string> = {
  grande_sp: "Grande São Paulo",
  interior: "Interior do estado de SP",
  outros: "Outros estados",
};

export function AdminSettings() {
  const [tab, setTab] = useState("Contatos");
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [settings, setSettings] = useState({
    whatsapp_number: "",
    contact_email: "",
    contact_phone: "",
    instagram: "",
    pickup_note: "",
  });
  const [rates, setRates] = useState<Record<string, string>>({});
  const [faqs, setFaqs] = useState<Faq[]>([]);
  const [newQ, setNewQ] = useState("");
  const [newA, setNewA] = useState("");

  const loadAll = useCallback(async () => {
    const s = await supabase
      .from("store_settings")
      .select("whatsapp_number,contact_email,contact_phone,instagram,pickup_note")
      .eq("id", 1)
      .maybeSingle();
    if (s.data) setSettings(s.data);
    const r = await supabase.from("shipping_rates").select("region,price");
    if (r.data) setRates(Object.fromEntries(r.data.map((row) => [row.region, String(row.price)])));
    try {
      setFaqs(await fetchFaq());
    } catch (e) {
      console.error(e);
    }
  }, []);
  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const report = (err: { message: string } | null, ok: string) =>
    setMessage(err ? { ok: false, text: err.message } : { ok: true, text: ok });

  const saveSettings = async () => {
    setBusy(true);
    const digits = settings.whatsapp_number.replace(/\D/g, "");
    const { error } = await supabase
      .from("store_settings")
      .update({ ...settings, whatsapp_number: digits })
      .eq("id", 1);
    setBusy(false);
    if (!error) setSettings((prev) => ({ ...prev, whatsapp_number: digits }));
    report(error, "Alterações salvas.");
  };

  const saveRates = async () => {
    setBusy(true);
    for (const region of Object.keys(REGION_LABELS)) {
      const value = Number((rates[region] ?? "").replace(",", "."));
      if (!Number.isFinite(value) || value < 0) {
        setBusy(false);
        return setMessage({ ok: false, text: `Valor inválido para ${REGION_LABELS[region]}.` });
      }
      const { error } = await supabase.from("shipping_rates").update({ price: value }).eq("region", region);
      if (error) {
        setBusy(false);
        return report(error, "");
      }
    }
    setBusy(false);
    report(null, "Fretes salvos.");
  };

  const addFaq = async () => {
    if (!newQ.trim() || !newA.trim()) return setMessage({ ok: false, text: "Preencha a pergunta e a resposta." });
    setBusy(true);
    const position = faqs.length ? Math.max(...faqs.map((f) => f.position)) + 1 : 1;
    const { error } = await supabase.from("faq_items").insert({ question: newQ.trim(), answer: newA.trim(), position });
    setBusy(false);
    report(error, "Pergunta adicionada.");
    if (!error) {
      setNewQ("");
      setNewA("");
      await loadAll();
    }
  };
  const saveFaq = async (faq: Faq) => {
    const { error } = await supabase.from("faq_items").update({ question: faq.question, answer: faq.answer }).eq("id", faq.id);
    report(error, "Pergunta salva.");
  };
  const removeFaq = async (faq: Faq) => {
    if (!window.confirm("Excluir esta pergunta?")) return;
    const { error } = await supabase.from("faq_items").delete().eq("id", faq.id);
    report(error, "Pergunta excluída.");
    await loadAll();
  };
  const editFaq = (id: string, field: "question" | "answer", value: string) =>
    setFaqs((list) => list.map((f) => (f.id === id ? { ...f, [field]: value } : f)));

  const field = (key: keyof typeof settings, label: string, wide = false, placeholder = "") => (
    <label className={wide ? "wide" : ""}>
      {label}
      <input
        value={settings[key]}
        placeholder={placeholder}
        onChange={(e) => setSettings({ ...settings, [key]: e.target.value })}
      />
    </label>
  );

  return (
    <div className="admin-view">
      <div className="admin-page-title">
        <div>
          <span className="admin-kicker">Loja</span>
          <h2>Configurações</h2>
          <p>Atualize informações que aparecem para as clientes.</p>
        </div>
      </div>
      <div className="settings-layout">
        <nav>
          {["Contatos", "Retirada", "Frete", "Perguntas frequentes"].map((item) => (
            <button
              className={tab === item ? "active" : ""}
              onClick={() => {
                setTab(item);
                setMessage(null);
              }}
              key={item}
            >
              {item}
              <AIcon name="arrow" />
            </button>
          ))}
        </nav>
        <form
          className="settings-form"
          onSubmit={(e) => {
            e.preventDefault();
            if (tab === "Contatos" || tab === "Retirada") void saveSettings();
            if (tab === "Frete") void saveRates();
          }}
        >
          {tab === "Contatos" && (
            <>
              <div className="editor-heading">
                <h3>Contatos da loja</h3>
                <p>O WhatsApp é o número para onde os pedidos são enviados (com DDI e DDD, ex.: 5511999990000).</p>
              </div>
              <div className="admin-field-grid">
                {field("whatsapp_number", "WhatsApp", false, "5511999990000")}
                {field("contact_email", "E-mail")}
                {field("contact_phone", "Telefone")}
                {field("instagram", "Instagram", false, "@seuperfil")}
              </div>
            </>
          )}
          {tab === "Retirada" && (
            <>
              <div className="editor-heading">
                <h3>Retirada na loja</h3>
                <p>Texto exibido para a cliente que escolhe retirar o pedido.</p>
              </div>
              <label>
                Orientações de retirada
                <textarea
                  value={settings.pickup_note}
                  onChange={(e) => setSettings({ ...settings, pickup_note: e.target.value })}
                />
              </label>
            </>
          )}
          {tab === "Frete" && (
            <>
              <div className="editor-heading">
                <h3>Frete fixo por região</h3>
                <p>A região é definida pelo CEP da cliente. A retirada é sempre grátis.</p>
              </div>
              <div className="admin-field-grid">
                {Object.entries(REGION_LABELS).map(([region, label]) => (
                  <label key={region}>
                    {label} (R$)
                    <input
                      inputMode="decimal"
                      value={rates[region] ?? ""}
                      onChange={(e) => setRates({ ...rates, [region]: e.target.value })}
                    />
                    <small>Atual: {formatPrice(Number((rates[region] ?? "0").replace(",", ".")) || 0)}</small>
                  </label>
                ))}
              </div>
            </>
          )}
          {tab === "Perguntas frequentes" && (
            <>
              <div className="editor-heading">
                <h3>Perguntas frequentes</h3>
                <p>Aparecem na página de ajuda do site.</p>
              </div>
              {faqs.map((faq) => (
                <div key={faq.id} style={{ marginBottom: 20 }}>
                  <label>
                    Pergunta
                    <input value={faq.question} onChange={(e) => editFaq(faq.id, "question", e.target.value)} />
                  </label>
                  <label>
                    Resposta
                    <textarea value={faq.answer} onChange={(e) => editFaq(faq.id, "answer", e.target.value)} />
                  </label>
                  <div className="admin-dialog-actions">
                    <button type="button" className="admin-secondary" onClick={() => removeFaq(faq)}>
                      Excluir
                    </button>
                    <button type="button" className="admin-primary" onClick={() => saveFaq(faq)}>
                      Salvar pergunta
                    </button>
                  </div>
                </div>
              ))}
              <h4>Nova pergunta</h4>
              <label>
                Pergunta
                <input value={newQ} onChange={(e) => setNewQ(e.target.value)} />
              </label>
              <label>
                Resposta
                <textarea value={newA} onChange={(e) => setNewA(e.target.value)} />
              </label>
              <button type="button" className="admin-primary" disabled={busy} onClick={addFaq}>
                Adicionar pergunta
              </button>
            </>
          )}
          {tab !== "Perguntas frequentes" && (
            <div className="settings-save">
              <button className="admin-primary" type="submit" disabled={busy}>
                Salvar alterações
              </button>
            </div>
          )}
          {message && (
            <p role="status" style={{ color: message.ok ? "#00382e" : "#8a1f1f" }}>
              {message.ok && <AIcon name="check" />} {message.text}
            </p>
          )}
        </form>
      </div>
    </div>
  );
}
