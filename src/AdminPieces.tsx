import { useCallback, useEffect, useState } from "react";
import { supabase } from "./lib/supabase";
import { AIcon } from "./Admin";

type Status = "draft" | "available" | "reserved" | "sold" | "archived";
type Named = { id: number; name: string };
type PhotoRow = { id: string; path: string; position: number };
type Piece = {
  id: string;
  name: string | null;
  category: string | null;
  type_id: number | null;
  brand_id: number | null;
  size: string | null;
  price: number | null;
  imperfections: string | null;
  measures: string | null;
  condition: string | null;
  usage_time: string | null;
  description: string | null;
  status: Status;
  brands: { name: string } | null;
  piece_types: { name: string } | null;
  product_photos: PhotoRow[];
};
type Message = { type: "error" | "ok"; text: string };

const BUCKET = "product-photos";
const SELECT =
  "id,name,category,type_id,brand_id,size,price,imperfections,measures,condition,usage_time,description,status,brands(name),piece_types(name),product_photos(id,path,position)";

const statusLabel: Record<Status, string> = {
  draft: "Rascunho",
  available: "Disponível",
  reserved: "Reservada",
  sold: "Vendida",
  archived: "Arquivada",
};
const categoryLabel: Record<string, string> = {
  feminino: "Feminino",
  masculino: "Masculino",
  infantil: "Infantil",
};
const conditionOptions: [string, string][] = [
  ["novo_com_etiquetas", "Novo com etiqueta"],
  ["otimo", "Ótimo"],
  ["bom", "Bom"],
  ["com_marcas_de_uso", "Com marcas de uso"],
];
const usageOptions: [string, string][] = [
  ["nunca_usado", "Nunca usado"],
  ["menos_6_meses", "Menos de 6 meses"],
  ["6_meses_a_1_ano", "De 6 meses a 1 ano"],
  ["1_a_2_anos", "De 1 a 2 anos"],
  ["mais_2_anos", "Mais de 2 anos"],
  ["nao_informado", "Não informado"],
];
const sizeOptions = ["PP", "P", "M", "G", "GG", "XG", ...Array.from({ length: 12 }, (_, i) => String(33 + i))];

const photoUrl = (path: string) => supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;

async function shrinkImage(file: File): Promise<File> {
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", 0.85));
    if (!blob || blob.size >= file.size) return blob && scale < 1 ? new File([blob], "foto.webp", { type: "image/webp" }) : file;
    return new File([blob], "foto.webp", { type: "image/webp" });
  } catch {
    return file;
  }
}
const byPosition = (a: PhotoRow, b: PhotoRow) => a.position - b.position;
const byName = (a: Named, b: Named) => a.name.localeCompare(b.name, "pt-BR");
const brl = (value: number | null) =>
  value == null ? "—" : value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

const parsePrice = (raw: string): number | null => {
  const text = raw.trim();
  if (!text) return null;
  const normalized = text.includes(",") ? text.replace(/\./g, "").replace(",", ".") : text;
  const value = Number(normalized);
  return Number.isFinite(value) && value >= 0 ? value : null;
};

const targetsFor = (status: Status): Status[] => {
  if (status === "draft") return ["draft", "available", "archived"];
  if (status === "available") return ["available", "draft", "archived"];
  if (status === "archived") return ["archived", "draft", "available"];
  return [status];
};
const optionLabel = (current: Status, target: Status) => {
  if (current === target) return statusLabel[current];
  if (target === "available") return "Publicar";
  if (target === "draft") return "Despublicar (rascunho)";
  return "Arquivar";
};

function Alert({ message }: { message: Message | null }) {
  if (!message) return null;
  return (
    <p
      role="alert"
      style={{ margin: "0 0 16px", fontSize: 14, color: message.type === "error" ? "#8a1f1f" : "#00382e" }}
    >
      {message.text}
    </p>
  );
}

export function Pieces() {
  const [items, setItems] = useState<Piece[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<Message | null>(null);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");
  const [category, setCategory] = useState("all");
  const [editor, setEditor] = useState<{ id: string | null } | null>(null);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    await supabase.rpc("expire_reservations");
    const { data, error } = await supabase
      .from("products")
      .select(SELECT)
      .order("created_at", { ascending: false });
    if (error) setMessage({ type: "error", text: error.message });
    else setItems((data as unknown as Piece[]) ?? []);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();

    const timer = window.setInterval(() => load(true), 15000);
    const onFocus = () => load(true);
    window.addEventListener("focus", onFocus);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", onFocus);
    };
  }, [load]);

  if (editor) {
    return (
      <PieceEditor
        id={editor.id}
        close={() => {
          setEditor(null);
          load();
        }}
      />
    );
  }

  const visible = items.filter(
    (item) =>
      (status === "all" || item.status === status) &&
      (category === "all" || item.category === category) &&
      (item.name ?? "").toLowerCase().includes(query.toLowerCase()),
  );

  const changeStatus = async (piece: Piece, next: Status) => {
    setMessage(null);
    const { error } = await supabase.from("products").update({ status: next }).eq("id", piece.id);
    if (error) setMessage({ type: "error", text: error.message });
    await load();
  };

  const remove = async (piece: Piece) => {
    if (!window.confirm("Excluir definitivamente esta peça? Isso não pode ser desfeito.")) return;
    setMessage(null);
    const paths = piece.product_photos.map((photo) => photo.path);
    const { error } = await supabase.from("products").delete().eq("id", piece.id);
    if (error) {
      setMessage({
        type: "error",
        text: error.message.toLowerCase().includes("foreign key")
          ? "Esta peça tem pedidos ou reservas associados. Arquive-a em vez de excluir."
          : error.message,
      });
      return;
    }
    if (paths.length) await supabase.storage.from(BUCKET).remove(paths);
    await load();
  };

  return (
    <div className="admin-view">
      <div className="admin-page-title">
        <div>
          <span className="admin-kicker">Acervo</span>
          <h2>Peças</h2>
          <p>{items.length} peças cadastradas no total.</p>
        </div>
        <button className="admin-primary" onClick={() => setEditor({ id: null })}>
          <AIcon name="plus" /> Cadastrar peça
        </button>
      </div>
      <Alert message={message} />
      <div className="admin-toolbar">
        <label className="admin-search">
          <AIcon name="search" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Buscar por nome..."
          />
        </label>
        <label>
          Status
          <select value={status} onChange={(event) => setStatus(event.target.value)}>
            <option value="all">Todos</option>
            {(Object.keys(statusLabel) as Status[]).map((key) => (
              <option key={key} value={key}>
                {statusLabel[key]}
              </option>
            ))}
          </select>
        </label>
        <label>
          Categoria
          <select value={category} onChange={(event) => setCategory(event.target.value)}>
            <option value="all">Todas</option>
            {Object.entries(categoryLabel).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="admin-table-wrap">
        <table className="admin-table">
          <thead>
            <tr>
              <th>Peça</th>
              <th>Categoria</th>
              <th>Tamanho</th>
              <th>Preço</th>
              <th>Status</th>
              <th>
                <span className="sr-only">Ações</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {visible.map((item) => {
              const main = [...item.product_photos].sort(byPosition)[0];
              return (
                <tr key={item.id}>
                  <td>
                    <div className="table-piece">
                      {main ? (
                        <img
                          src={photoUrl(main.path)}
                          alt=""
                          style={{ width: 44, height: 44, objectFit: "cover", borderRadius: 8 }}
                        />
                      ) : (
                        <span style={{ width: 44, height: 44, borderRadius: 8, background: "#e4e8cf" }} />
                      )}
                      <strong>{item.name || "(sem nome)"}</strong>
                    </div>
                  </td>
                  <td>{item.category ? categoryLabel[item.category] : "—"}</td>
                  <td>{item.size ?? "—"}</td>
                  <td>
                    <strong>{brl(item.price)}</strong>
                  </td>
                  <td>
                    <span className={`admin-status ${statusLabel[item.status].toLowerCase()}`}>
                      {statusLabel[item.status]}
                    </span>
                  </td>
                  <td>
                    <div className="row-actions">
                      <button title="Editar" onClick={() => setEditor({ id: item.id })}>
                        <AIcon name="edit" />
                      </button>
                      <select
                        aria-label={`Alterar situação de ${item.name ?? "peça"}`}
                        value={item.status}
                        disabled={item.status === "reserved" || item.status === "sold"}
                        onChange={(event) => changeStatus(item, event.target.value as Status)}
                      >
                        {targetsFor(item.status).map((target) => (
                          <option key={target} value={target}>
                            {optionLabel(item.status, target)}
                          </option>
                        ))}
                      </select>
                      {(item.status === "draft" || item.status === "archived") && (
                        <button title="Excluir peça" onClick={() => remove(item)}>
                          Excluir
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {loading && (
          <div className="admin-empty">
            <p>Carregando peças...</p>
          </div>
        )}
        {!loading && !visible.length && (
          <div className="admin-empty">
            <h3>Nenhuma peça encontrada</h3>
            <p>Cadastre uma peça ou revise a busca e os filtros.</p>
          </div>
        )}
      </div>
    </div>
  );
}

type Form = {
  name: string;
  category: string;
  type_id: string;
  brand_id: string;
  size: string;
  price: string;
  condition: string;
  usage_time: string;
  measures: string;
  imperfections: string;
  description: string;
};
const emptyForm: Form = {
  name: "",
  category: "",
  type_id: "",
  brand_id: "",
  size: "",
  price: "",
  condition: "",
  usage_time: "",
  measures: "",
  imperfections: "",
  description: "",
};

function PieceEditor({ id, close }: { id: string | null; close: () => void }) {
  const steps = ["Dados", "Fotos", "Preço", "Revisar e publicar"];
  const [step, setStep] = useState(0);
  const [loading, setLoading] = useState(Boolean(id));
  const [saving, setSaving] = useState(false);
  const [productId, setProductId] = useState<string | null>(id);
  const [form, setForm] = useState<Form>(emptyForm);
  const [photos, setPhotos] = useState<PhotoRow[]>([]);
  const [types, setTypes] = useState<Named[]>([]);
  const [brands, setBrands] = useState<Named[]>([]);
  const [newType, setNewType] = useState("");
  const [newBrand, setNewBrand] = useState("");
  const [message, setMessage] = useState<Message | null>(null);
  const [published, setPublished] = useState(false);

  const set = (field: keyof Form, value: string) => setForm((current) => ({ ...current, [field]: value }));

  useEffect(() => {
    (async () => {
      const [typesResult, brandsResult] = await Promise.all([
        supabase.from("piece_types").select("id,name"),
        supabase.from("brands").select("id,name"),
      ]);
      setTypes(((typesResult.data as Named[] | null) ?? []).sort(byName));
      setBrands(((brandsResult.data as Named[] | null) ?? []).sort(byName));
      if (!id) return;
      const { data, error } = await supabase.from("products").select(SELECT).eq("id", id).single();
      if (error || !data) {
        setMessage({ type: "error", text: error?.message ?? "Peça não encontrada." });
      } else {
        const piece = data as unknown as Piece;
        setForm({
          name: piece.name ?? "",
          category: piece.category ?? "",
          type_id: piece.type_id ? String(piece.type_id) : "",
          brand_id: piece.brand_id ? String(piece.brand_id) : "",
          size: piece.size ?? "",
          price: piece.price != null ? String(piece.price).replace(".", ",") : "",
          condition: piece.condition ?? "",
          usage_time: piece.usage_time ?? "",
          measures: piece.measures ?? "",
          imperfections: piece.imperfections ?? "",
          description: piece.description ?? "",
        });
        setPhotos([...piece.product_photos].sort(byPosition));
      }
      setLoading(false);
    })();
  }, [id]);

  const payload = () => ({
    name: form.name.trim() || null,
    category: form.category || null,
    type_id: form.type_id ? Number(form.type_id) : null,
    brand_id: form.brand_id ? Number(form.brand_id) : null,
    size: form.size || null,
    price: parsePrice(form.price),
    condition: form.condition || null,
    usage_time: form.usage_time || null,
    measures: form.measures.trim() || null,
    imperfections: form.imperfections.trim() || null,
    description: form.description.trim() || null,
  });

  const saveBase = async (): Promise<string | null> => {
    if (productId) {
      const { error } = await supabase.from("products").update(payload()).eq("id", productId);
      if (error) {
        setMessage({ type: "error", text: error.message });
        return null;
      }
      return productId;
    }
    const { data, error } = await supabase
      .from("products")
      .insert({ ...payload(), status: "draft" })
      .select("id")
      .single();
    if (error || !data) {
      setMessage({ type: "error", text: error?.message ?? "Não foi possível salvar." });
      return null;
    }
    const newId = (data as { id: string }).id;
    setProductId(newId);
    return newId;
  };

  const saveDraft = async () => {
    setMessage(null);
    setSaving(true);
    const pid = await saveBase();
    setSaving(false);
    if (pid) setMessage({ type: "ok", text: "Rascunho salvo." });
  };

  const missing = (): string[] => {
    const list: string[] = [];
    if (!form.name.trim()) list.push("nome");
    if (!form.category) list.push("categoria");
    if (!form.type_id) list.push("tipo de peça");
    if (!form.brand_id) list.push("marca");
    if (!form.size) list.push("tamanho");
    if (parsePrice(form.price) == null) list.push("preço");
    if (!form.imperfections.trim()) list.push("descrição das imperfeições");
    if (!photos.length) list.push("pelo menos 1 foto");
    return list;
  };

  const publish = async () => {
    setMessage(null);
    const lacking = missing();
    if (lacking.length) {
      setMessage({ type: "error", text: `Para publicar, falta preencher: ${lacking.join(", ")}.` });
      return;
    }
    setSaving(true);
    const pid = await saveBase();
    if (pid) {

      const { data, error } = await supabase
        .from("products")
        .update({ status: "available" })
        .eq("id", pid)
        .in("status", ["draft", "archived", "available"])
        .select("id");
      if (error) setMessage({ type: "error", text: error.message });
      else if (!data?.length)
        setMessage({
          type: "error",
          text: "Os dados foram salvos, mas esta peça está reservada ou vendida: o status dela só muda pelos pedidos.",
        });
      else setPublished(true);
    }
    setSaving(false);
  };

  const addNamed = async (
    table: "brands" | "piece_types",
    raw: string,
    list: Named[],
    setList: (next: Named[]) => void,
    field: "brand_id" | "type_id",
  ) => {
    const name = raw.trim();
    if (!name) return;
    const existing = list.find((item) => item.name.toLowerCase() === name.toLowerCase());
    if (existing) {
      set(field, String(existing.id));
      return;
    }
    const { data, error } = await supabase.from(table).insert({ name }).select("id,name").single();
    if (error || !data) {
      setMessage({ type: "error", text: error?.message ?? "Não foi possível adicionar." });
      return;
    }
    const row = data as Named;
    setList([...list, row].sort(byName));
    set(field, String(row.id));
  };

  const addPhotos = async (files: File[]) => {
    setMessage(null);
    const room = 5 - photos.length;
    if (room <= 0) {
      setMessage({ type: "error", text: "Cada peça pode ter no máximo 5 fotos." });
      return;
    }
    const allowed = files.filter(
      (file) => ["image/jpeg", "image/png", "image/webp"].includes(file.type) && file.size <= 25 * 1024 * 1024,
    );
    const valid = allowed.slice(0, room);
    if (valid.length < files.length) {
      setMessage({
        type: "error",
        text: "Algumas fotos foram ignoradas: use JPG, PNG ou WebP de até 25 MB, e no máximo 5 fotos por peça.",
      });
    }
    if (!valid.length) return;
    setSaving(true);
    const pid = await saveBase();
    if (!pid) {
      setSaving(false);
      return;
    }
    let next = [...photos];
    for (const original of valid) {
      const file = await shrinkImage(original);
      const extension = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
      const path = `${pid}/${crypto.randomUUID()}.${extension}`;
      const upload = await supabase.storage.from(BUCKET).upload(path, file, { contentType: file.type });
      if (upload.error) {
        setMessage({ type: "error", text: `Falha ao enviar a foto: ${upload.error.message}` });
        break;
      }
      let position = 1;
      while (next.some((photo) => photo.position === position)) position += 1;
      const inserted = await supabase
        .from("product_photos")
        .insert({ product_id: pid, path, position })
        .select("id,path,position")
        .single();
      if (inserted.error || !inserted.data) {
        await supabase.storage.from(BUCKET).remove([path]);
        setMessage({ type: "error", text: inserted.error?.message ?? "Falha ao registrar a foto." });
        break;
      }
      next = [...next, inserted.data as PhotoRow];
    }
    setPhotos(next.sort(byPosition));
    setSaving(false);
  };

  const removePhoto = async (photo: PhotoRow) => {
    setMessage(null);
    const { error } = await supabase.from("product_photos").delete().eq("id", photo.id);
    if (error) {
      setMessage({ type: "error", text: error.message });
      return;
    }
    await supabase.storage.from(BUCKET).remove([photo.path]);
    setPhotos(photos.filter((item) => item.id !== photo.id));
  };

  const makeMain = async (photo: PhotoRow) => {
    if (!productId) return;
    setMessage(null);
    const ordered = [photo, ...photos.filter((item) => item.id !== photo.id)];
    await supabase.from("product_photos").delete().eq("product_id", productId);
    const rows = ordered.map((item, index) => ({ product_id: productId, path: item.path, position: index + 1 }));
    const { data, error } = await supabase.from("product_photos").insert(rows).select("id,path,position");
    if (error) {
      setMessage({ type: "error", text: `Não foi possível reordenar: ${error.message}. Recarregue a peça.` });
      return;
    }
    setPhotos(((data as PhotoRow[]) ?? []).sort(byPosition));
  };

  if (loading) {
    return (
      <div className="admin-view">
        <p>Carregando peça...</p>
      </div>
    );
  }

  if (published) {
    return (
      <div className="admin-success">
        <span>
          <AIcon name="check" size={34} />
        </span>
        <div className="admin-kicker">Tudo certo</div>
        <h2>Peça publicada!</h2>
        <p>Ela já está disponível no catálogo da loja.</p>
        <button className="admin-primary" onClick={close}>
          Voltar para peças
        </button>
      </div>
    );
  }

  const lacking = missing();

  return (
    <div className="admin-view editor-view">
      <button className="editor-back" onClick={close}>
        ← Voltar para peças
      </button>
      <div className="admin-page-title">
        <div>
          <span className="admin-kicker">{productId ? "Editar peça" : "Nova peça"}</span>
          <h2>{form.name || "Cadastrar peça"}</h2>
        </div>
        <button className="admin-secondary" onClick={saveDraft} disabled={saving}>
          {saving ? "Salvando..." : "Salvar rascunho"}
        </button>
      </div>
      <ol className="admin-stepper">
        {steps.map((label, index) => (
          <li className={index <= step ? "active" : ""} key={label}>
            <span>{index < step ? <AIcon name="check" size={16} /> : index + 1}</span>
            <b>{label}</b>
          </li>
        ))}
      </ol>
      <section className="editor-card">
        <Alert message={message} />
        {step === 0 && (
          <div>
            <div className="editor-heading">
              <h3>Dados da peça</h3>
              <p>Conte tudo o que a cliente precisa saber. Campos com * são obrigatórios para publicar.</p>
            </div>
            <div className="admin-field-grid">
              <label className="wide">
                Nome da peça *
                <input
                  value={form.name}
                  onChange={(event) => set("name", event.target.value)}
                  placeholder="Ex.: Vestido midi floral"
                />
              </label>
              <label>
                Categoria *
                <select value={form.category} onChange={(event) => set("category", event.target.value)}>
                  <option value="">Selecione</option>
                  {Object.entries(categoryLabel).map(([key, label]) => (
                    <option key={key} value={key}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Tipo de peça *
                <select value={form.type_id} onChange={(event) => set("type_id", event.target.value)}>
                  <option value="">Selecione</option>
                  {types.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                </select>
                <span style={{ display: "flex", gap: 8, marginTop: 6 }}>
                  <input
                    value={newType}
                    onChange={(event) => setNewType(event.target.value)}
                    placeholder="Novo tipo"
                  />
                  <button
                    type="button"
                    className="admin-secondary"
                    onClick={async () => {
                      await addNamed("piece_types", newType, types, setTypes, "type_id");
                      setNewType("");
                    }}
                  >
                    Adicionar
                  </button>
                </span>
              </label>
              <label>
                Marca *
                <select value={form.brand_id} onChange={(event) => set("brand_id", event.target.value)}>
                  <option value="">Selecione</option>
                  {brands.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                </select>
                <span style={{ display: "flex", gap: 8, marginTop: 6 }}>
                  <input
                    value={newBrand}
                    onChange={(event) => setNewBrand(event.target.value)}
                    placeholder="Nova marca"
                  />
                  <button
                    type="button"
                    className="admin-secondary"
                    onClick={async () => {
                      await addNamed("brands", newBrand, brands, setBrands, "brand_id");
                      setNewBrand("");
                    }}
                  >
                    Adicionar
                  </button>
                </span>
              </label>
              <label>
                Tamanho *
                <select value={form.size} onChange={(event) => set("size", event.target.value)}>
                  <option value="">Selecione</option>
                  {sizeOptions.map((size) => (
                    <option key={size} value={size}>
                      {size}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Condição (opcional)
                <select value={form.condition} onChange={(event) => set("condition", event.target.value)}>
                  <option value="">Não informar</option>
                  {conditionOptions.map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Tempo de uso (opcional)
                <select value={form.usage_time} onChange={(event) => set("usage_time", event.target.value)}>
                  <option value="">Não informar</option>
                  {usageOptions.map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Medidas (opcional)
                <input
                  value={form.measures}
                  onChange={(event) => set("measures", event.target.value)}
                  placeholder="Ex.: busto 92 cm, comprimento 105 cm"
                />
              </label>
              <label className="wide">
                Imperfeições * (obrigatório, mesmo sem imperfeições)
                <textarea
                  value={form.imperfections}
                  onChange={(event) => set("imperfections", event.target.value)}
                  placeholder='Ex.: "Pequeno desgaste na barra" ou "Sem imperfeições aparentes"'
                />
              </label>
              <label className="wide">
                Descrição complementar (opcional)
                <textarea
                  value={form.description}
                  onChange={(event) => set("description", event.target.value)}
                  placeholder="Tecido, caimento e outros detalhes."
                />
              </label>
            </div>
          </div>
        )}
        {step === 1 && (
          <div>
            <div className="editor-heading">
              <h3>Fotos da peça</h3>
              <p>De 1 a 5 fotos reais, incluindo detalhes (etiqueta, tecido e imperfeições). A primeira é a principal.</p>
            </div>
            <label className="photo-drop">
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                multiple
                disabled={saving || photos.length >= 5}
                onChange={(event) => {
                  addPhotos(Array.from(event.target.files || []));
                  event.target.value = "";
                }}
              />
              <AIcon name="upload" size={30} />
              <strong>{saving ? "Enviando..." : "Arraste fotos ou clique para enviar"}</strong>
              <span>JPG, PNG ou WebP · até 8 MB por arquivo · {photos.length}/5 fotos</span>
            </label>
            <div className="photo-preview">
              {photos.map((photo, index) => (
                <span key={photo.id}>
                  <img src={photoUrl(photo.path)} alt={`Foto ${index + 1} da peça`} />
                  <b>{index === 0 ? "Foto principal" : `Foto ${index + 1}`}</b>
                  <span style={{ display: "flex", gap: 6, marginTop: 4 }}>
                    {index > 0 && (
                      <button type="button" className="admin-secondary" onClick={() => makeMain(photo)}>
                        Tornar principal
                      </button>
                    )}
                    <button type="button" className="admin-secondary" onClick={() => removePhoto(photo)}>
                      Remover
                    </button>
                  </span>
                </span>
              ))}
            </div>
          </div>
        )}
        {step === 2 && (
          <div>
            <div className="editor-heading">
              <h3>Preço</h3>
              <p>Defina um valor justo para a peça continuar circulando.</p>
            </div>
            <div className="price-fields">
              <label>
                Preço de venda *
                <div>
                  <span>R$</span>
                  <input
                    value={form.price}
                    onChange={(event) => set("price", event.target.value)}
                    inputMode="decimal"
                    placeholder="129,00"
                  />
                </div>
              </label>
            </div>
          </div>
        )}
        {step === 3 && (
          <div>
            <div className="editor-heading">
              <h3>Revise antes de publicar</h3>
              <p>Confira se todas as informações estão corretas.</p>
            </div>
            <div className="review-piece">
              {photos[0] ? (
                <img
                  src={photoUrl(photos[0].path)}
                  alt="Foto principal"
                  style={{ width: 120, height: 150, objectFit: "cover", borderRadius: 12 }}
                />
              ) : (
                <span style={{ width: 120, height: 150, borderRadius: 12, background: "#e4e8cf" }} />
              )}
              <div>
                <h4>{form.name || "(sem nome)"}</h4>
                <p>
                  {form.category ? categoryLabel[form.category] : "Sem categoria"} · Tamanho {form.size || "—"}
                </p>
                <strong>{brl(parsePrice(form.price))}</strong>
              </div>
            </div>
            <div className="review-checks">
              {lacking.length === 0 ? (
                <span>
                  <AIcon name="check" /> Tudo pronto para publicar
                </span>
              ) : (
                <span>Falta preencher: {lacking.join(", ")}.</span>
              )}
            </div>
          </div>
        )}
        <div className="editor-actions">
          <button className="admin-secondary" disabled={step === 0} onClick={() => setStep(step - 1)}>
            Voltar
          </button>
          {step < 3 ? (
            <button className="admin-primary" onClick={() => setStep(step + 1)}>
              Continuar <AIcon name="arrow" />
            </button>
          ) : (
            <button className="admin-primary" onClick={publish} disabled={saving}>
              <AIcon name="check" /> {saving ? "Publicando..." : "Confirmar e publicar"}
            </button>
          )}
        </div>
      </section>
    </div>
  );
}
