import heroImage from "./assets/hero-izabel.png";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import Admin from "./Admin";
import { useAuth } from "./auth";
import { useShop } from "./shop";
import {
  fetchFaq,
  fetchContact,
  instagramUrl,
  fetchPublicReviews,
  fetchMyReview,
  submitReview,
  type Faq,
  type Contact,
  type PublicReview,
} from "./info";
import { supabase } from "./lib/supabase";
import {
  statusLabels,
  formatOrderNumber,
  formatCep,
  regionFromCep,
  lookupCep,
  fetchShippingRates,
  fetchStoreSettings,
  fetchSavedAddress,
  saveAddress,
  createOrder,
  fetchMyOrders,
  fetchOrder,
  cancelMyOrder,
  whatsappLink,
  emptyAddress,
  type Address,
  type Order,
  type ShippingRegion,
  type StoreSettings,
} from "./orders";
import {
  categoryLabels,
  conditionLabels,
  usageLabels,
  formatPrice,
  fetchCatalog,
  fetchProduct,
  fetchProductsByIds,
  type CatalogProduct,
} from "./catalog";

type Page =
  | "home"
  | "catalog"
  | "detail"
  | "cart"
  | "checkout"
  | "tracking"
  | "account"
  | "auth"
  | "admin"
  | "help";

type IconName =
  | "menu"
  | "heart"
  | "bag"
  | "search"
  | "sliders"
  | "arrow"
  | "user"
  | "close"
  | "plus"
  | "minus"
  | "check"
  | "chevron"
  | "truck"
  | "store"
  | "instagram"
  | "message";

const paths: Record<IconName, React.ReactNode> = {
  menu: (
    <>
      <path d="M4 7h16M4 12h16M4 17h16" />
    </>
  ),
  heart: (
    <path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8l1.1 1.1L12 21l7.8-7.5 1.1-1.1a5.5 5.5 0 0 0-.1-7.8Z" />
  ),
  bag: (
    <>
      <path d="M6 8h12l1 13H5L6 8Z" />
      <path d="M9 10V6a3 3 0 0 1 6 0v4" />
    </>
  ),
  search: (
    <>
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-4-4" />
    </>
  ),
  sliders: (
    <>
      <path d="M4 7h6M14 7h6M4 17h10M18 17h2" />
      <circle cx="12" cy="7" r="2" />
      <circle cx="16" cy="17" r="2" />
    </>
  ),
  arrow: (
    <>
      <path d="M5 12h14M14 7l5 5-5 5" />
    </>
  ),
  user: (
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21a8 8 0 0 1 16 0" />
    </>
  ),
  close: <path d="m6 6 12 12M18 6 6 18" />,
  plus: <path d="M12 5v14M5 12h14" />,
  minus: <path d="M5 12h14" />,
  check: <path d="m5 12 4 4L19 6" />,
  chevron: <path d="m9 18 6-6-6-6" />,
  truck: (
    <>
      <path d="M3 6h11v11H3zM14 10h4l3 3v4h-7z" />
      <circle cx="7" cy="19" r="2" />
      <circle cx="18" cy="19" r="2" />
    </>
  ),
  store: (
    <>
      <path d="M4 10v10h16V10M3 10l2-6h14l2 6" />
      <path d="M9 20v-6h6v6M3 10a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0" />
    </>
  ),
  instagram: (
    <>
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
    </>
  ),
  message: (
    <>
      <path d="M4 5h16v12H9l-5 4V5Z" />
      <path d="M8 10h8M8 13h5" />
    </>
  ),
};

function Icon({ name, size = 22 }: { name: IconName; size?: number }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {paths[name]}
    </svg>
  );
}

function ProductImage({
  tone,
  label,
  className = "",
}: {
  tone: string;
  label: string;
  className?: string;
}) {
  return (
    <div
      className={`product-image tone-${tone} ${className}`}
      role="img"
      aria-label={`Espaço reservado para foto de ${label}`}
    >
      <span className="hanger" aria-hidden="true"></span>
      <span className="image-label">FOTO DA PEÇA</span>
    </div>
  );
}

function Button({
  children,
  variant = "primary",
  icon,
  onClick,
  type = "button",
  className = "",
  disabled = false,
}: {
  children: React.ReactNode;
  variant?: "primary" | "secondary" | "ghost" | "light";
  icon?: IconName;
  onClick?: () => void;
  type?: "button" | "submit";
  className?: string;
  disabled?: boolean;
}) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={`button ${variant} ${className}`}
    >
      {children}
      {icon && <Icon name={icon} size={19} />}
    </button>
  );
}

function Header({ go, cartCount }: { go: (p: Page) => void; cartCount: number }) {
  const [open, setOpen] = useState(false);
  const { user, isAdmin } = useAuth();
  const accountPage: Page = user ? (isAdmin ? "admin" : "account") : "auth";
  return (
    <>
      <div className="notice">Moda com futuro.</div>
      <header className="header">
        <button
          className="icon-button mobile-only"
          aria-label="Abrir menu"
          onClick={() => setOpen(true)}
        >
          <Icon name="menu" />
        </button>
        <nav className="desktop-nav" aria-label="Navegação principal">
          <button onClick={() => go("catalog")}>Comprar</button>
        </nav>
        <button className="logo" onClick={() => go("home")} aria-label="Izabel, página inicial">
          Izabel <span></span>
        </button>
        <div className="header-actions">
          <button className="login-link" onClick={() => go(accountPage)}>
            {user ? "Minha conta" : "Entrar / Cadastrar"}
          </button>
          <button className="icon-button" aria-label="Favoritos" onClick={() => go("account")}>
            <Icon name="heart" />
          </button>
          <button
            className="icon-button bag-button"
            aria-label={`Carrinho com ${cartCount} item`}
            onClick={() => go("cart")}
          >
            <Icon name="bag" />
            {cartCount > 0 && <span>{cartCount}</span>}
          </button>
        </div>
      </header>
      {open && (
        <div className="drawer-backdrop" onClick={() => setOpen(false)}>
          <aside className="nav-drawer" onClick={(e) => e.stopPropagation()}>
            <div className="drawer-head">
              <strong>Izabel</strong>
              <button
                className="icon-button"
                onClick={() => setOpen(false)}
                aria-label="Fechar menu"
              >
                <Icon name="close" />
              </button>
            </div>
            <button
              onClick={() => {
                go("catalog");
                setOpen(false);
              }}
            >
              Comprar <Icon name="arrow" />
            </button>
            <button
              onClick={() => {
                go(accountPage);
                setOpen(false);
              }}
            >
              {user ? "Minha conta" : "Entrar / Cadastrar"} <Icon name="user" />
            </button>
          </aside>
        </div>
      )}
    </>
  );
}

function Footer({ go }: { go: (p: Page) => void }) {
  const [contact, setContact] = useState<Contact | null>(null);
  useEffect(() => {
    fetchContact().then(setContact).catch((e) => console.error("Erro ao ler contatos:", e));
  }, []);
  return (
    <footer className="footer">
      <div className="footer-top">
        <p>
          Uma escolha bonita
          <br />
          para você e o planeta.
        </p>
        <div className="footer-links">
          <button onClick={() => go("help")}>Perguntas frequentes</button>
          <a href="/politica-de-trocas.pdf" target="_blank" rel="noopener noreferrer">
            Trocas e devoluções
          </a>
          <button onClick={() => go("help")}>Contato</button>
          {contact?.instagram && (
            <a href={instagramUrl(contact.instagram)} target="_blank" rel="noopener noreferrer">
              <Icon name="instagram" size={18} /> Instagram
            </a>
          )}
        </div>
      </div>
      <div className="footer-brand">IZABEL</div>
    </footer>
  );
}

function ProductCard({
  product,
  go,
  open,
}: {
  product: CatalogProduct;
  go: (p: Page) => void;
  open: (id: string) => void;
}) {
  const { favoriteIds, toggleFavorite } = useShop();
  const liked = favoriteIds.has(product.id);
  return (
    <article className="product-card">
      <div className="product-visual" onClick={() => open(product.id)}>
        {product.photos[0] ? (
          <img
            src={product.photos[0]}
            alt={product.name}
            className="product-photo"
          />
        ) : (
          <ProductImage tone="cream" label={product.name} />
        )}
        <span className={`status ${product.reserved ? "reservada" : "disponível"}`}>
          {product.reserved ? "Indisponível" : "Disponível"}
        </span>
        <button
          className={`heart-float ${liked ? "liked" : ""}`}
          aria-label={liked ? "Remover dos favoritos" : "Adicionar aos favoritos"}
          onClick={async (e) => {
            e.stopPropagation();
            const result = await toggleFavorite(product.id);
            if (result === "login") go("auth");
          }}
        >
          <Icon name="heart" size={20} />
        </button>
      </div>
      <button className="product-copy" onClick={() => open(product.id)}>
        <span className="product-name">{product.name}</span>
        <span className="meta">
          {product.brand} · Tam. {product.size}
        </span>
        <strong>{formatPrice(product.price)}</strong>
      </button>
    </article>
  );
}

function Home({ go }: { go: (p: Page) => void }) {
  return (
    <main>
      <section className="hero">
        <div className="hero-copy">
          <div className="eyebrow">Brechó online · escolhas conscientes</div>
          <h1>
            Peças com história merecem uma <em>segunda chance.</em>
          </h1>
          <p>Descubra achados únicos, escolhidos com cuidado para circular por muito mais tempo.</p>
          <Button onClick={() => go("catalog")} icon="arrow">
            Explorar peças
          </Button>
        </div>
        <div className="hero-visual">
          <div className="hero-placeholder">
            <img
              className="hero-illustration"
              src={heroImage}
              alt="Ilustração de uma mulher segurando uma peça de roupa em um cabide"
            />
          </div>
          <button className="floating-chip buy" onClick={() => go("catalog")}>
            Comprar <Icon name="arrow" size={18} />
          </button>
        </div>
      </section>

      <section className="section cream">
        <div className="section-heading">
          <div>
            <span className="eyebrow">Escolha o seu caminho</span>
            <h2>Novidades</h2>
          </div>
          <p>
            Curadoria nova toda semana.
            <br />
            Quando gostou, não deixa passar.
          </p>
        </div>
        <div className="category-grid">
          {[
            ["Feminino", "sun"],
            ["Masculino", "forest"],
            ["Infantil", "aqua"],
          ].map(([name, tone], i) => (
            <button
              className={`category-card category-${i}`}
              key={name}
              onClick={() => go("catalog")}
            >
              <ProductImage tone={tone} label={`categoria ${name}`} />
              <span>
                {name}
                <Icon name="arrow" />
              </span>
            </button>
          ))}
        </div>
        <div className="center">
          <Button variant="secondary" onClick={() => go("catalog")} icon="arrow">
            Ver todas as peças
          </Button>
        </div>
      </section>

      <section className="unique-section">
        <div className="unique-copy">
          <span className="eyebrow">Garimpo de verdade</span>
          <h2>
            Peças únicas,
            <br />
            <em>estoque limitado.</em>
          </h2>
          <p>
            Cada peça é uma só. Formas, texturas e cores para encontrar o que combina com a sua
            história.
          </p>
          <div className="shape-buttons">
            <button aria-label="Explorar peças clássicas">
              <span className="square"></span>
            </button>
            <button aria-label="Explorar peças leves">
              <span className="circle"></span>
            </button>
            <button aria-label="Explorar peças marcantes">
              <span className="triangle"></span>
            </button>
          </div>
        </div>
        <div
          className="unique-image"
          role="img"
          aria-label="Espaço reservado para composição de peças únicas"
        >
          <span>CURADORIA IZABEL</span>
        </div>
      </section>
      <ReviewsSection />
    </main>
  );
}

type FilterState = {
  sizes: string[];
  categories: string[];
  brands: string[];
  types: string[];
  conditions: string[];
  maxPrice: number | null;
};
const emptyFilters: FilterState = {
  sizes: [],
  categories: [],
  brands: [],
  types: [],
  conditions: [],
  maxPrice: null,
};
const toggleIn = (list: string[], value: string) =>
  list.includes(value) ? list.filter((item) => item !== value) : [...list, value];

function Filters({
  products,
  value,
  onChange,
  close,
}: {
  products: CatalogProduct[];
  value: FilterState;
  onChange: (next: FilterState) => void;
  close?: () => void;
}) {
  const sizeOrder = ["PP", "P", "M", "G", "GG", "XG"];
  const unique = (list: string[]) => [...new Set(list.filter(Boolean))];
  const sizes = unique(products.map((p) => p.size)).sort((a, b) => {
    const ia = sizeOrder.indexOf(a);
    const ib = sizeOrder.indexOf(b);
    if (ia >= 0 && ib >= 0) return ia - ib;
    if (ia >= 0) return -1;
    if (ib >= 0) return 1;
    return Number(a) - Number(b);
  });
  const brands = unique(products.map((p) => p.brand)).sort((a, b) => a.localeCompare(b, "pt-BR"));
  const types = unique(products.map((p) => p.typeName)).sort((a, b) => a.localeCompare(b, "pt-BR"));
  const conditions = Object.keys(conditionLabels).filter((key) => products.some((p) => p.condition === key));
  const highest = Math.max(0, ...products.map((p) => p.price));
  const maxAvailable = Math.max(10, Math.ceil(highest / 10) * 10);
  const priceValue = value.maxPrice ?? maxAvailable;
  const groups: {
    title: string;
    field: "sizes" | "categories" | "brands" | "types" | "conditions";
    options: [string, string][];
  }[] = [
    { title: "Tamanho", field: "sizes", options: sizes.map((s) => [s, s]) },
    {
      title: "Categoria",
      field: "categories",
      options: Object.entries(categoryLabels) as [string, string][],
    },
    { title: "Tipo de peça", field: "types", options: types.map((t) => [t, t]) },
    { title: "Marca", field: "brands", options: brands.map((b) => [b, b]) },
    {
      title: "Condição",
      field: "conditions",
      options: conditions.map((c) => [c, conditionLabels[c]]),
    },
  ];
  return (
    <div className="filters">
      <div className="filter-mobile-head">
        <h2>Filtros</h2>
        {close && (
          <button className="icon-button" onClick={close}>
            <Icon name="close" />
          </button>
        )}
      </div>
      {groups
        .filter((group) => group.options.length > 0)
        .map((group) => (
          <fieldset key={group.title}>
            <legend>{group.title}</legend>
            {group.options.map(([optionValue, label]) => (
              <label key={optionValue}>
                <input
                  type="checkbox"
                  checked={value[group.field].includes(optionValue)}
                  onChange={() =>
                    onChange({ ...value, [group.field]: toggleIn(value[group.field], optionValue) })
                  }
                />{" "}
                <span>{label}</span>
              </label>
            ))}
          </fieldset>
        ))}
      <fieldset>
        <legend>Faixa de preço</legend>
        <input
          type="range"
          min="0"
          max={maxAvailable}
          step="5"
          value={priceValue}
          onChange={(e) => {
            const next = Number(e.target.value);
            onChange({ ...value, maxPrice: next >= maxAvailable ? null : next });
          }}
        />
        <div className="range-values">
          <span>R$ 0</span>
          <span>até {formatPrice(priceValue)}</span>
        </div>
      </fieldset>
      <Button variant="secondary" className="full" onClick={() => onChange(emptyFilters)}>
        Limpar filtros
      </Button>
      {close && (
        <Button className="full" onClick={close}>
          Ver resultados
        </Button>
      )}
    </div>
  );
}

function Catalog({ go, open }: { go: (p: Page) => void; open: (id: string) => void }) {
  const [filterOpen, setFilterOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState("recent");
  const [filters, setFilters] = useState<FilterState>(emptyFilters);
  const [products, setProducts] = useState<CatalogProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetchCatalog()
      .then((list) => {
        if (cancelled) return;
        setProducts(list);
        setLoading(false);
      })
      .catch((error) => {
        console.error("Erro ao carregar o catálogo:", error);
        if (cancelled) return;
        setFailed(true);
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const shown = useMemo(() => {
    const text = query.trim().toLowerCase();
    const list = products.filter(
      (p) =>
        `${p.name} ${p.brand}`.toLowerCase().includes(text) &&
        (!filters.sizes.length || filters.sizes.includes(p.size)) &&
        (!filters.categories.length || filters.categories.includes(p.categoryKey)) &&
        (!filters.brands.length || filters.brands.includes(p.brand)) &&
        (!filters.types.length || filters.types.includes(p.typeName)) &&
        (!filters.conditions.length || (p.condition !== null && filters.conditions.includes(p.condition))) &&
        (filters.maxPrice === null || p.price <= filters.maxPrice),
    );
    if (sort === "low") return [...list].sort((a, b) => a.price - b.price);
    if (sort === "high") return [...list].sort((a, b) => b.price - a.price);
    return [...list].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [products, query, sort, filters]);

  return (
    <main className="catalog-page">
      <div className="page-intro">
        <span className="eyebrow">Curadoria Izabel</span>
        <h1>Peças para continuar histórias</h1>
        <p>{loading ? "Carregando peças..." : `${shown.length} achados únicos esperando por você.`}</p>
      </div>
      <div className="catalog-tools">
        <label className="search-field">
          <Icon name="search" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar por peça ou marca"
            aria-label="Buscar por peça ou marca"
          />
        </label>
        <button className="filter-trigger mobile-only" onClick={() => setFilterOpen(true)}>
          <Icon name="sliders" /> Filtros
        </button>
        <label className="sort">
          Ordenar por{" "}
          <select value={sort} onChange={(e) => setSort(e.target.value)}>
            <option value="recent">Mais recentes</option>
            <option value="low">Menor preço</option>
            <option value="high">Maior preço</option>
          </select>
        </label>
      </div>
      <div className="catalog-layout">
        <aside className="filters-sidebar">
          <Filters products={products} value={filters} onChange={setFilters} />
        </aside>
        <section className="product-grid" aria-live="polite">
          {shown.map((product) => (
            <ProductCard key={product.id} product={product} go={go} open={open} />
          ))}
          {!loading && failed && (
            <div className="empty">
              <h2>Não foi possível carregar as peças</h2>
              <p>Atualize a página em alguns instantes.</p>
            </div>
          )}
          {!loading && !failed && shown.length === 0 && (
            <div className="empty">
              <h2>Nenhuma peça encontrada</h2>
              <p>Tente buscar com outras palavras ou limpar os filtros.</p>
            </div>
          )}
        </section>
      </div>
      {filterOpen && (
        <div className="drawer-backdrop" onClick={() => setFilterOpen(false)}>
          <aside className="filter-drawer" onClick={(e) => e.stopPropagation()}>
            <Filters
              products={products}
              value={filters}
              onChange={setFilters}
              close={() => setFilterOpen(false)}
            />
          </aside>
        </div>
      )}
    </main>
  );
}

function Detail({ go, id }: { go: (p: Page) => void; id: string | null }) {
  const { favoriteIds, cartIds, toggleFavorite, addToCart } = useShop();
  const [product, setProduct] = useState<CatalogProduct | null>(null);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!id) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    fetchProduct(id)
      .then((found) => {
        if (cancelled) return;
        setProduct(found);
        setLoading(false);
      })
      .catch((error) => {
        console.error("Erro ao carregar a peça:", error);
        if (cancelled) return;
        setProduct(null);
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [id]);

  if (loading) {
    return (
      <main className="simple-page">
        <p>Carregando peça...</p>
      </main>
    );
  }
  if (!product) {
    return (
      <main className="simple-page empty-cart">
        <h1>Esta peça não está mais disponível</h1>
        <p>Ela pode ter sido vendida ou retirada do catálogo.</p>
        <Button onClick={() => go("catalog")}>Explorar peças</Button>
      </main>
    );
  }

  const liked = favoriteIds.has(product.id);
  const inCart = cartIds.has(product.id);
  const specs: [string, string][] = [];
  if (product.typeName) specs.push(["Tipo de peça", product.typeName]);
  if (product.condition) specs.push(["Condição", conditionLabels[product.condition] ?? product.condition]);
  if (product.usage) specs.push(["Tempo de uso", usageLabels[product.usage] ?? product.usage]);
  if (product.measures) specs.push(["Medidas", product.measures]);
  specs.push(["Imperfeições", product.imperfections]);

  return (
    <main className="detail-page">
      <button className="breadcrumb" onClick={() => go("catalog")}>
        Comprar / {product.category}
        {product.typeName ? ` / ${product.typeName}` : ""}
      </button>
      <div className="detail-layout">
        <div className="gallery">
          {product.photos.length ? (
            product.photos.map((url, index) => (
              <div key={url} className={`product-image tone-cream ${index === 0 ? "main-photo" : ""}`}>
                <img
                  src={url}
                  alt={`${product.name}, foto ${index + 1}`}
                  style={{ width: "100%", height: "100%", objectFit: "contain", display: "block" }}
                />
              </div>
            ))
          ) : (
            <ProductImage tone="cream" label={product.name} className="main-photo" />
          )}
        </div>
        <div className="product-info">
          <span className={`status ${product.reserved ? "reservada" : "disponível"}`}>
            {product.reserved ? "Indisponível" : "Disponível"}
          </span>
          <h1>{product.name}</h1>
          <p className="detail-brand">
            {product.brand} · Tamanho {product.size}
          </p>
          <p className="detail-price">{formatPrice(product.price)}</p>
          {product.reserved && (
            <p style={{ margin: "0 0 16px", fontSize: 14 }}>
              Esta peça está temporariamente reservada. Consulte novamente em alguns minutos.
            </p>
          )}
          {notice && (
            <p role="alert" style={{ margin: "0 0 16px", fontSize: 14, color: "#8a1f1f" }}>
              {notice}
            </p>
          )}
          <div className="detail-actions">
            {!product.reserved && (
              <Button
                className="grow"
                icon="bag"
                onClick={async () => {
                  if (inCart) {
                    go("cart");
                    return;
                  }
                  setNotice(null);
                  const result = await addToCart(product.id);
                  if (result === "login") go("auth");
                  else if (result === "error") setNotice("Não foi possível adicionar ao carrinho. Tente novamente.");
                  else go("cart");
                }}
              >
                {inCart ? "Ver no carrinho" : "Adicionar ao carrinho"}
              </Button>
            )}
            <Button
              variant="secondary"
              onClick={async () => {
                const result = await toggleFavorite(product.id);
                if (result === "login") go("auth");
              }}
            >
              <Icon name="heart" /> {liked ? "Favoritado" : "Favoritar"}
            </Button>
          </div>
          <dl className="specs">
            {specs.map(([label, text]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{text}</dd>
              </div>
            ))}
          </dl>
          {product.description && (
            <div className="description">
              <h2>Sobre a peça</h2>
              <p>{product.description}</p>
            </div>
          )}
        </div>
      </div>
    </main>
  );
}

function Cart({ go }: { go: (p: Page) => void }) {
  const { user } = useAuth();
  const { cartIds, removeFromCart } = useShop();
  const [items, setItems] = useState<CatalogProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const idsKey = [...cartIds].sort().join(",");

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetchProductsByIds(idsKey ? idsKey.split(",") : [])
      .then((list) => {
        if (cancelled) return;
        setItems(list);
        setLoading(false);
      })
      .catch((error) => {
        console.error("Erro ao carregar o carrinho:", error);
        if (cancelled) return;
        setItems([]);
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [idsKey]);

  if (!user)
    return (
      <main className="simple-page empty-cart">
        <Icon name="bag" size={42} />
        <h1>Entre para ver o seu carrinho</h1>
        <p>O carrinho fica salvo na sua conta.</p>
        <Button onClick={() => go("auth")}>Entrar ou cadastrar</Button>
      </main>
    );
  if (!cartIds.size)
    return (
      <main className="simple-page empty-cart">
        <Icon name="bag" size={42} />
        <h1>Seu carrinho está vazio</h1>
        <p>Que tal encontrar uma peça única?</p>
        <Button onClick={() => go("catalog")}>Explorar peças</Button>
      </main>
    );
  const buyable = items.filter((item) => !item.reserved);
  const subtotal = buyable.reduce((sum, item) => sum + item.price, 0);
  const visibleIds = new Set(items.map((item) => item.id));
  const missing = [...cartIds].filter((cartId) => !visibleIds.has(cartId));
  return (
    <main className="simple-page">
      <div className="page-intro compact">
        <span className="eyebrow">Sua seleção</span>
        <h1>Carrinho</h1>
        <p>Colocar no carrinho não reserva a peça. A reserva de 30 minutos começa quando você finaliza o pedido.</p>
      </div>
      <div className="cart-layout">
        <section className="cart-items">
          {loading && <p>Carregando carrinho...</p>}
          {items.map((item) => (
            <article className="cart-item" key={item.id}>
              {item.photos[0] ? (
                <img
                  src={item.photos[0]}
                  alt={item.name}
                  style={{ width: 120, height: 150, objectFit: "cover", borderRadius: 12 }}
                />
              ) : (
                <ProductImage tone="cream" label={item.name} />
              )}
              <div>
                <span className={`status ${item.reserved ? "reservada" : "disponível"}`}>
                  {item.reserved ? "Indisponível" : "Disponível"}
                </span>
                <h2>{item.name}</h2>
                <p>
                  {item.brand} · Tam. {item.size}
                </p>
                <strong>{formatPrice(item.price)}</strong>
                <button onClick={() => removeFromCart(item.id)}>Remover</button>
              </div>
            </article>
          ))}
          {missing.map((missingId) => (
            <article className="cart-item" key={missingId}>
              <div>
                <span className="status reservada">Indisponível</span>
                <h2>Peça não está mais disponível</h2>
                <p>Ela foi vendida ou retirada do catálogo.</p>
                <button onClick={() => removeFromCart(missingId)}>Remover</button>
              </div>
            </article>
          ))}
        </section>
        <OrderSummary go={go} subtotal={subtotal} button="Finalizar compra" target="checkout" />
      </div>
    </main>
  );
}

function FavoritesList({ go, open }: { go: (p: Page) => void; open: (id: string) => void }) {
  const { favoriteIds } = useShop();
  const [items, setItems] = useState<CatalogProduct[]>([]);
  const idsKey = [...favoriteIds].sort().join(",");

  useEffect(() => {
    let cancelled = false;
    fetchProductsByIds(idsKey ? idsKey.split(",") : [])
      .then((list) => {
        if (!cancelled) setItems(list);
      })
      .catch((error) => console.error("Erro ao carregar favoritos:", error));
    return () => {
      cancelled = true;
    };
  }, [idsKey]);

  if (!favoriteIds.size) return <p>Você ainda não favoritou nenhuma peça.</p>;
  return (
    <div className="mini-grid">
      {items.map((product) => (
        <ProductCard key={product.id} product={product} go={go} open={open} />
      ))}
    </div>
  );
}

function OrderSummary({
  go,
  button,
  target,
  subtotal = 0,
  shipping = null,
}: {
  go: (p: Page) => void;
  button?: string;
  target?: Page;
  subtotal?: number;
  shipping?: number | null;
}) {
  return (
    <aside className="order-summary">
      <h2>Resumo</h2>
      <div>
        <span>Subtotal</span>
        <span>{formatPrice(subtotal)}</span>
      </div>
      <div>
        <span>Entrega</span>
        <span>{shipping === null ? "A calcular" : shipping === 0 ? "Grátis" : formatPrice(shipping)}</span>
      </div>
      <div className="total">
        <span>Total</span>
        <strong>{formatPrice(subtotal + (shipping ?? 0))}</strong>
      </div>
      {button && target && (
        <Button className="full" onClick={() => go(target)} icon="arrow">
          {button}
        </Button>
      )}
      <p>A reserva de 30 minutos começa quando você finaliza o pedido</p>
    </aside>
  );
}

function useReservation(reservedUntil: string | null) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  if (!reservedUntil) return { text: "--:--", expired: false };
  const left = Math.max(0, Math.floor((new Date(reservedUntil).getTime() - now) / 1000));
  const text = `${String(Math.floor(left / 60)).padStart(2, "0")}:${String(left % 60).padStart(2, "0")}`;
  return { text, expired: left === 0 };
}

function Checkout({
  go,
  openOrder,
}: {
  go: (p: Page) => void;
  openOrder: (id: string) => void;
}) {
  const { user, profile } = useAuth();
  const { cartIds, refresh } = useShop();
  const [delivery, setDelivery] = useState<"store" | "home">("store");
  const [step, setStep] = useState(0);
  const [address, setAddress] = useState<Address>(emptyAddress);
  const [addressError, setAddressError] = useState<string | null>(null);
  const [rates, setRates] = useState<Record<string, number>>({});
  const [settings, setSettings] = useState<StoreSettings>({ whatsapp: "", pickupNote: "" });
  const [items, setItems] = useState<CatalogProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [unavailable, setUnavailable] = useState<{ id: string; name: string }[]>([]);
  const [created, setCreated] = useState<Order | null>(null);
  const idsKey = [...cartIds].sort().join(",");

  useEffect(() => {
    if (!user) return;
    fetchShippingRates().then(setRates).catch((e) => console.error("Erro ao ler frete:", e));
    fetchStoreSettings().then(setSettings).catch((e) => console.error("Erro ao ler configurações:", e));
    fetchSavedAddress(user.id).then((saved) => saved && setAddress(saved));
  }, [user]);

  useEffect(() => {
    if (created) return;
    let cancelled = false;
    setLoading(true);
    fetchProductsByIds(idsKey ? idsKey.split(",") : [])
      .then((list) => {
        if (cancelled) return;
        setItems(list);
        setLoading(false);
      })
      .catch((e) => {
        console.error("Erro ao carregar o carrinho:", e);
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [idsKey, created]);

  const buyable = items.filter((item) => !item.reserved);
  const subtotal = buyable.reduce((sum, item) => sum + item.price, 0);
  const region: ShippingRegion | null = delivery === "store" ? "retirada" : regionFromCep(address.cep);
  const shipping = region ? (rates[region] ?? null) : null;

  const setField = (field: keyof Address, value: string) => setAddress((prev) => ({ ...prev, [field]: value }));

  const onCepBlur = async () => {
    const found = await lookupCep(address.cep);
    if (found) setAddress((prev) => ({ ...prev, ...found }));
  };

  const goToSummary = () => {
    if (delivery === "home") {
      if (!regionFromCep(address.cep)) return setAddressError("Informe um CEP válido com 8 números.");
      if (!address.street.trim() || !address.number.trim() || !address.city.trim() || !address.state.trim())
        return setAddressError("Preencha rua, número, cidade e estado.");
    }
    setAddressError(null);
    setStep(1);
  };

  const submit = async (acceptPartial: boolean) => {
    if (!user || !region) return;
    setSending(true);
    setError(null);
    const result = await createOrder(
      delivery === "home" ? "delivery" : "pickup",
      region,
      delivery === "home" ? address : null,
      acceptPartial,
    );
    if (!result.ok) {
      setSending(false);
      await refresh();
      if (result.reason === "unavailable") {
        setUnavailable(result.unavailable);
        setStep(1);
        return;
      }
      if (result.reason === "empty") {
        setError("Nenhuma das peças do carrinho está mais disponível.");
        return;
      }
      setError(result.message || "Não foi possível criar o pedido. Tente novamente.");
      return;
    }
    if (delivery === "home") await saveAddress(user.id, address);
    const order = await fetchOrder(result.orderId).catch(() => null);
    await refresh();
    setSending(false);
    if (order) {
      setCreated(order);
      window.open(whatsappLink(settings.whatsapp, order, profile?.full_name ?? ""), "_blank", "noopener,noreferrer");
    } else {
      go("account");
    }
  };

  if (!user)
    return (
      <main className="simple-page empty-cart">
        <h1>Entre para finalizar a compra</h1>
        <Button onClick={() => go("auth")}>Entrar ou cadastrar</Button>
      </main>
    );

  if (created)
    return (
      <Confirmation
        order={created}
        whatsappUrl={whatsappLink(settings.whatsapp, created, profile?.full_name ?? "")}
        go={go}
        openOrder={openOrder}
      />
    );

  if (!loading && !items.length)
    return (
      <main className="simple-page empty-cart">
        <Icon name="bag" size={42} />
        <h1>Seu carrinho está vazio</h1>
        <Button onClick={() => go("catalog")}>Explorar peças</Button>
      </main>
    );

  const steps = ["Entrega", "Resumo", "WhatsApp"];
  const message = `Pedido com ${buyable.length} peça(s) · total ${formatPrice(subtotal + (shipping ?? 0))}`;
  return (
    <main className="simple-page">
      <div className="page-intro compact">
        <span className="eyebrow">Quase lá</span>
        <h1>Finalizar compra</h1>
      </div>
      <ol className="checkout-stepper" aria-label="Etapas da finalização">
        {steps.map((label, index) => (
          <li className={index <= step ? "active" : ""} key={label}>
            <span>{index < step ? <Icon name="check" size={16} /> : index + 1}</span>
            <b>{label}</b>
          </li>
        ))}
      </ol>
      <div className="checkout-layout whatsapp-checkout">
        <div className="checkout-form">
          {step === 0 && (
            <section>
              <div className="number-title">
                <span>1</span>
                <div>
                  <h2>Entrega</h2>
                  <p>Como você quer receber a sua peça?</p>
                </div>
              </div>
              <div className="choice-grid">
                <label className={delivery === "store" ? "selected" : ""}>
                  <input
                    type="radio"
                    name="delivery"
                    checked={delivery === "store"}
                    onChange={() => setDelivery("store")}
                  />
                  <Icon name="store" />
                  <span>
                    <strong>Retirar na loja</strong>
                    <small>Grátis</small>
                  </span>
                </label>
                <label className={delivery === "home" ? "selected" : ""}>
                  <input
                    type="radio"
                    name="delivery"
                    checked={delivery === "home"}
                    onChange={() => setDelivery("home")}
                  />
                  <Icon name="truck" />
                  <span>
                    <strong>Receber em casa</strong>
                    <small>Frete fixo por região</small>
                  </span>
                </label>
              </div>
              {delivery === "home" && (
                <div className="field-grid">
                  <label>
                    CEP
                    <input
                      required
                      inputMode="numeric"
                      placeholder="00000-000"
                      value={address.cep}
                      onChange={(e) => setField("cep", formatCep(e.target.value))}
                      onBlur={onCepBlur}
                    />
                  </label>
                  <label>
                    Rua
                    <input required value={address.street} onChange={(e) => setField("street", e.target.value)} />
                  </label>
                  <label>
                    Número
                    <input required value={address.number} onChange={(e) => setField("number", e.target.value)} />
                  </label>
                  <label>
                    Complemento
                    <input
                      placeholder="Apto, bloco..."
                      value={address.complement}
                      onChange={(e) => setField("complement", e.target.value)}
                    />
                  </label>
                  <label>
                    Bairro
                    <input
                      value={address.neighborhood}
                      onChange={(e) => setField("neighborhood", e.target.value)}
                    />
                  </label>
                  <label>
                    Cidade
                    <input required value={address.city} onChange={(e) => setField("city", e.target.value)} />
                  </label>
                  <label>
                    Estado (UF)
                    <input
                      required
                      maxLength={2}
                      value={address.state}
                      onChange={(e) => setField("state", e.target.value.toUpperCase())}
                    />
                  </label>
                </div>
              )}
              {delivery === "store" && settings.pickupNote && (
                <div className="pickup">
                  <strong>Retirada</strong>
                  <p>{settings.pickupNote}</p>
                </div>
              )}
              {addressError && (
                <p role="alert" style={{ color: "#8a1f1f", fontSize: 14 }}>
                  {addressError}
                </p>
              )}
              <div className="checkout-navigation">
                <span></span>
                <Button onClick={goToSummary} icon="arrow">
                  Continuar para o resumo
                </Button>
              </div>
            </section>
          )}
          {step === 1 && (
            <section>
              <div className="number-title">
                <span>2</span>
                <div>
                  <h2>Resumo</h2>
                  <p>Confira os dados antes de enviar.</p>
                </div>
              </div>
              {unavailable.length > 0 && (
                <div role="alert" style={{ background: "#fff3e0", padding: 12, borderRadius: 12, margin: "0 0 16px" }}>
                  <p style={{ margin: 0, fontSize: 14 }}>
                    Estas peças não estão mais disponíveis e saíram do carrinho:{" "}
                    <strong>{unavailable.map((u) => u.name).join(", ")}</strong>. Quer continuar com as outras?
                  </p>
                </div>
              )}
              {buyable.map((item) => (
                <div className="checkout-item" key={item.id}>
                  {item.photos[0] ? (
                    <img
                      src={item.photos[0]}
                      alt={item.name}
                      style={{ width: 72, height: 90, objectFit: "cover", borderRadius: 10 }}
                    />
                  ) : (
                    <ProductImage tone="cream" label={item.name} />
                  )}
                  <div>
                    <strong>{item.name}</strong>
                    <span>
                      {item.brand} · Tam. {item.size}
                    </span>
                    <b>{formatPrice(item.price)}</b>
                  </div>
                </div>
              ))}
              {items.some((item) => item.reserved) && (
                <p style={{ fontSize: 14 }}>
                  Uma ou mais peças do carrinho estão reservadas por outra pessoa e não entram neste pedido.
                </p>
              )}
              <dl className="checkout-summary-list">
                <div>
                  <dt>Subtotal</dt>
                  <dd>{formatPrice(subtotal)}</dd>
                </div>
                <div>
                  <dt>Entrega</dt>
                  <dd>
                    {delivery === "store"
                      ? "Retirada na loja · Grátis"
                      : shipping === null
                        ? "A calcular"
                        : `Receber em casa · ${formatPrice(shipping)}`}
                  </dd>
                </div>
                <div>
                  <dt>Total</dt>
                  <dd>{formatPrice(subtotal + (shipping ?? 0))}</dd>
                </div>
              </dl>
              <div className="checkout-navigation">
                <Button variant="ghost" onClick={() => setStep(0)}>
                  Voltar
                </Button>
                <Button onClick={() => setStep(2)} icon="arrow" disabled={!buyable.length || shipping === null}>
                  Continuar
                </Button>
              </div>
            </section>
          )}
          {step === 2 && (
            <section className="whatsapp-step">
              <div className="number-title">
                <span>3</span>
                <div>
                  <h2>Pagamento pelo WhatsApp</h2>
                  <p>Você concluirá o pagamento diretamente com a loja.</p>
                </div>
              </div>
              <div className="whatsapp-info">
                <Icon name="message" size={28} />
                <p>
                  O pagamento é combinado pelo WhatsApp da loja. Ao enviar o pedido, a peça fica reservada por 30
                  minutos e você é levado ao WhatsApp com o resumo já escrito. A loja envia o link de pagamento
                  (cartão) ou a chave Pix.
                </p>
              </div>
              <div className="message-preview">
                <span>Resumo do pedido</span>
                <p>{message}</p>
              </div>
              {error && (
                <p role="alert" style={{ color: "#8a1f1f", fontSize: 14 }}>
                  {error}
                </p>
              )}
              <Button className="full whatsapp-button" disabled={sending} onClick={() => submit(unavailable.length > 0)}>
                <Icon name="message" /> {sending ? "Enviando..." : "Enviar pedido pelo WhatsApp"}
              </Button>
              <p className="card-safety">Nunca envie número de cartão por mensagem.</p>
              <div className="checkout-navigation">
                <Button variant="ghost" onClick={() => setStep(1)}>
                  Voltar
                </Button>
                <span></span>
              </div>
            </section>
          )}
        </div>
        <OrderSummary go={go} subtotal={subtotal} shipping={shipping} />
      </div>
    </main>
  );
}

function Confirmation({
  order,
  whatsappUrl,
  go,
  openOrder,
}: {
  order: Order;
  whatsappUrl: string;
  go: (p: Page) => void;
  openOrder: (id: string) => void;
}) {
  const { text, expired } = useReservation(order.reservedUntil);
  return (
    <main className={`confirmation ${expired ? "reservation-expired" : "reservation-active"}`}>
      <div className="success-mark">
        <Icon name={expired ? "close" : "check"} size={38} />
      </div>
      <span className="eyebrow">{expired ? "Reserva expirada" : "Pedido criado"}</span>
      <h1>
        {expired ? (
          "A reserva terminou."
        ) : (
          <>
            Agora é só concluir
            <br />
            pelo WhatsApp.
          </>
        )}
      </h1>
      {!expired && <span className="waiting-status">Aguardando pagamento</span>}
      <p>
        Pedido {formatOrderNumber(order.number)}
        {expired ? "." : (
          <>
            {" "}
            · Sua reserva termina em <strong>{text}</strong>.
          </>
        )}
      </p>
      <div className="confirmation-actions">
        {!expired && (
          <a className="button primary" href={whatsappUrl} target="_blank" rel="noopener noreferrer">
            <Icon name="message" /> Abrir o WhatsApp
          </a>
        )}
        <button className="text-link" onClick={() => openOrder(order.id)}>
          Acompanhar pedido
        </button>
        <button className="text-link" onClick={() => go("account")}>
          Ver meus pedidos
        </button>
      </div>
    </main>
  );
}

function Tracking({ go, id }: { go: (p: Page) => void; id: string | null }) {
  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { text } = useReservation(order?.status === "awaiting_payment" ? order.reservedUntil : null);

  const load = async () => {
    if (!id) return setLoading(false);
    try {
      setOrder(await fetchOrder(id));
    } catch (e) {
      console.error("Erro ao carregar o pedido:", e);
    }
    setLoading(false);
  };
  useEffect(() => {
    void load();
    const timer = window.setInterval(() => void load(), 30000);
    return () => window.clearInterval(timer);

  }, [id]);

  if (loading)
    return (
      <main className="simple-page">
        <p>Carregando pedido...</p>
      </main>
    );
  if (!order)
    return (
      <main className="simple-page empty-cart">
        <h1>Pedido não encontrado</h1>
        <Button onClick={() => go("account")}>Ver meus pedidos</Button>
      </main>
    );

  const cancelled = order.status === "cancelled";
  const pickup = order.deliveryMode === "pickup";
  const flow: [string, string][] = [
    ["awaiting_payment", "Pedido enviado · aguardando confirmação"],
    ["payment_confirmed", "A loja confirmou o pagamento"],
    ["preparing", "A peça está sendo separada"],
    [pickup ? "ready_for_pickup" : "shipped", pickup ? "Pode retirar na loja" : "Seu pedido foi enviado"],
    ["completed", "Pedido concluído"],
  ];
  const currentIndex = flow.findIndex(([key]) => key === order.status);

  return (
    <main className="simple-page tracking-page">
      <button className="breadcrumb" onClick={() => go("account")}>
        Minha conta / Pedidos
      </button>
      <div className="tracking-head">
        <div>
          <span className="eyebrow">Pedido {formatOrderNumber(order.number)}</span>
          <h1>Acompanhe seu pedido</h1>
          <p>{pickup ? "Retirada na loja" : "Entrega em casa"}</p>
        </div>
        <span className={`status ${cancelled ? "vendida" : "reservada"}`}>{statusLabels[order.status] ?? order.status}</span>
      </div>
      {order.status === "awaiting_payment" && (
        <div className="tracking-reservation">
          <div>
            <span className="pulse"></span>
            <p>
              Sua reserva termina em <strong>{text}</strong>.
            </p>
          </div>
          <Button
            variant="ghost"
            disabled={busy}
            onClick={async () => {
              if (!window.confirm("Cancelar este pedido? A peça volta para o catálogo.")) return;
              setBusy(true);
              const err = await cancelMyOrder(order.id);
              setBusy(false);
              if (err) setError(err);
              else await load();
            }}
          >
            Cancelar pedido
          </Button>
        </div>
      )}
      {error && (
        <p role="alert" style={{ color: "#8a1f1f", fontSize: 14 }}>
          {error}
        </p>
      )}
      {cancelled && (
        <p style={{ fontSize: 14 }}>
          {order.cancelReason ? `Motivo: ${order.cancelReason}. ` : ""}
          {order.refundStatus === "pending" && "O reembolso está pendente: a loja entrará em contato."}
          {order.refundStatus === "refunded" && "O reembolso foi realizado."}
        </p>
      )}
      {order.status === "completed" && <ReviewBox orderId={order.id} />}
      <div className="tracking-card">
        <div className="timeline">
          {flow.map(([key, text2], i) => {
            const active = !cancelled && currentIndex >= i;
            return (
              <div className={`timeline-item ${active ? "active" : ""}`} key={key}>
                <span className="timeline-dot">{active ? <Icon name="check" size={17} /> : i + 1}</span>
                <div>
                  <h2>{statusLabels[key]}</h2>
                  <p>{active ? text2 : "Em breve"}</p>
                </div>
              </div>
            );
          })}
        </div>
        <div className="tracking-aside">
          {order.items.map((item) => (
            <div key={item.productId}>
              <h3>{item.name}</h3>
              <p>{formatPrice(item.price)}</p>
            </div>
          ))}
          <hr />
          <p className="aside-line">
            <span>Subtotal</span>
            <span>{formatPrice(order.subtotal)}</span>
          </p>
          <p className="aside-line">
            <span>Frete</span>
            <span>{order.shippingCost > 0 ? formatPrice(order.shippingCost) : "Grátis"}</span>
          </p>
          <p className="aside-line total">
            <strong>Total</strong>
            <strong>{formatPrice(order.total)}</strong>
          </p>
          {order.address && (
            <p>
              {order.address.street}, {order.address.number}
              {order.address.complement ? ` · ${order.address.complement}` : ""} · {order.address.city}/
              {order.address.state}
            </p>
          )}
        </div>
      </div>
    </main>
  );
}

function OrdersList({ go, openOrder }: { go: (p: Page) => void; openOrder: (id: string) => void }) {
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    fetchMyOrders()
      .then(setOrders)
      .catch((e) => {
        console.error("Erro ao carregar pedidos:", e);
        setFailed(true);
      });
  }, []);
  if (failed) return <p>Não foi possível carregar os pedidos. Atualize a página.</p>;
  if (!orders) return <p>Carregando pedidos...</p>;
  if (!orders.length)
    return (
      <div>
        <p>Você ainda não fez nenhum pedido.</p>
        <Button onClick={() => go("catalog")}>Explorar peças</Button>
      </div>
    );
  return (
    <>
      {orders.map((order) => (
        <div className="account-order" key={order.id}>
          <div>
            <span className={`status ${order.status === "cancelled" ? "vendida" : "disponível"}`}>
              {statusLabels[order.status] ?? order.status}
            </span>
            <h2>Pedido {formatOrderNumber(order.number)}</h2>
            <p>
              {new Date(order.createdAt).toLocaleDateString("pt-BR")} · {order.items.length} peça
              {order.items.length === 1 ? "" : "s"} · {formatPrice(order.total)}
            </p>
          </div>
          <Button variant="secondary" onClick={() => openOrder(order.id)}>
            Acompanhar pedido
          </Button>
        </div>
      ))}
    </>
  );
}

function Account({
  go,
  open,
  openOrder,
}: {
  go: (p: Page) => void;
  open: (id: string) => void;
  openOrder: (id: string) => void;
}) {
  const [tab, setTab] = useState("Pedidos");
  const { profile, signOut } = useAuth();
  return (
    <main className="simple-page account-page">
      <div className="account-head">
        <div>
          <span className="eyebrow">
            {profile?.full_name ? `Olá, ${profile.full_name.split(" ")[0]}` : "Olá"}
          </span>
          <h1>Minha conta</h1>
        </div>
        <button
          onClick={async () => {
            await signOut();
            go("home");
          }}
        >
          Sair
        </button>
      </div>
      <div className="tabs" role="tablist">
        {["Pedidos", "Favoritos", "Dados pessoais"].map((t) => (
          <button
            role="tab"
            aria-selected={tab === t}
            className={tab === t ? "active" : ""}
            onClick={() => setTab(t)}
            key={t}
          >
            {t}
          </button>
        ))}
      </div>
      <section className="tab-panel">
        {tab === "Pedidos" && <OrdersList go={go} openOrder={openOrder} />}
        {tab === "Favoritos" && <FavoritesList go={go} open={open} />}
        {tab === "Dados pessoais" && <ProfileForm go={go} />}
      </section>
    </main>
  );
}

function Auth({ go }: { go: (p: Page) => void }) {
  const { user, profile, recovering, signIn, signUp, resetPassword, updatePassword } = useAuth();
  const [mode, setMode] = useState<"login" | "signup" | "forgot">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ type: "error" | "ok"; text: string } | null>(null);

  useEffect(() => {
    if (user && profile && !recovering) go(profile.role === "admin" ? "admin" : "account");
  }, [user, profile, recovering]);

  const switchMode = (next: "login" | "signup" | "forgot") => {
    setMode(next);
    setMsg(null);
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setMsg(null);
    const needsConfirm = mode === "signup" || recovering;
    if (needsConfirm && password.length < 8) {
      setMsg({ type: "error", text: "A senha precisa ter pelo menos 8 caracteres." });
      return;
    }
    if (needsConfirm && password !== confirm) {
      setMsg({ type: "error", text: "As senhas não conferem." });
      return;
    }
    setBusy(true);
    try {
      if (recovering) {
        const err = await updatePassword(password);
        if (err) {
          setMsg({ type: "error", text: "Não foi possível salvar a nova senha. Peça um novo link." });
        }
      } else if (mode === "login") {
        const err = await signIn(email, password);

        if (err) setMsg({ type: "error", text: "E-mail ou senha incorretos." });
      } else if (mode === "signup") {
        const result = await signUp(name, email, password);
        if (result.error) {
          setMsg({
            type: "error",
            text: result.error.toLowerCase().includes("already")
              ? "Este e-mail já está cadastrado. Tente entrar."
              : "Não foi possível concluir o cadastro. Confira os dados e tente novamente.",
          });
        } else if (result.needsConfirmation) {
          setMsg({
            type: "ok",
            text: "Enviamos um link de confirmação para o seu e-mail. Confirme para entrar.",
          });
        }
      } else {
        const err = await resetPassword(email);
        setMsg(
          err
            ? { type: "error", text: "Não foi possível enviar agora. Aguarde alguns minutos e tente de novo." }
            : { type: "ok", text: "Se o e-mail estiver cadastrado, enviamos um link para criar uma nova senha." },
        );
      }
    } finally {
      setBusy(false);
    }
  };

  const title = recovering
    ? "Criar nova senha"
    : mode === "login"
      ? "Entrar"
      : mode === "signup"
        ? "Criar sua conta"
        : "Recuperar senha";
  const subtitle = recovering
    ? "Escolha uma nova senha para a sua conta."
    : mode === "login"
      ? "Acesse sua conta Izabel."
      : mode === "signup"
        ? "Leva menos de um minuto."
        : "Informe o e-mail da sua conta para receber o link.";
  const submitLabel = recovering
    ? "Salvar nova senha"
    : mode === "login"
      ? "Entrar"
      : mode === "signup"
        ? "Cadastrar"
        : "Enviar link";

  return (
    <main className="auth-page">
      <div className="auth-art">
        <button className="logo auth-logo" onClick={() => go("home")}>
          Izabel <span>[LOGO]</span>
        </button>
        <div>
          <span className="eyebrow light">Bem-vinda de volta</span>
          <h1>
            Histórias boas
            <br />
            merecem circular.
          </h1>
          <p>Entre para acompanhar seus pedidos e guardar as peças favoritas.</p>
        </div>
      </div>
      <div className="auth-form-wrap">
        <button className="back-link" onClick={() => go("home")}>
          ← Voltar para a loja
        </button>
        <div className="auth-form">
          <h2>{title}</h2>
          <p>{subtitle}</p>
          <form onSubmit={submit}>
            {mode === "signup" && !recovering && (
              <label>
                Nome completo
                <input
                  required
                  autoComplete="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Seu nome"
                />
              </label>
            )}
            {!recovering && (
              <label>
                E-mail
                <input
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="voce@exemplo.com"
                />
              </label>
            )}
            {(mode !== "forgot" || recovering) && (
              <label>
                {recovering ? "Nova senha" : "Senha"}
                <input
                  type="password"
                  required
                  autoComplete={mode === "login" && !recovering ? "current-password" : "new-password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Mínimo de 8 caracteres"
                />
              </label>
            )}
            {(mode === "signup" || recovering) && (
              <label>
                Confirmação de senha
                <input
                  type="password"
                  required
                  autoComplete="new-password"
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  placeholder="Repita a senha"
                />
              </label>
            )}
            {mode === "login" && !recovering && (
              <button type="button" className="forgot" onClick={() => switchMode("forgot")}>
                Esqueci minha senha
              </button>
            )}
            {msg && (
              <p
                role="alert"
                style={{ margin: "0 0 12px", fontSize: 14, color: msg.type === "error" ? "#8a1f1f" : "#00382e" }}
              >
                {msg.text}
              </p>
            )}
            <Button type="submit" className="full">
              {busy ? "Aguarde..." : submitLabel}
            </Button>
          </form>
          {!recovering && (
            <div className="auth-switch">
              {mode === "login" ? "Ainda não tem uma conta?" : mode === "signup" ? "Já tem uma conta?" : "Lembrou a senha?"}{" "}
              <button onClick={() => switchMode(mode === "login" ? "signup" : "login")}>
                {mode === "login" ? "Cadastre-se" : "Entrar"}
              </button>
            </div>
          )}
        </div>
      </div>
    </main>
  );
}

function Stars({ value }: { value: number }) {
  return (
    <span aria-label={`${value} de 5 estrelas`}>
      {"★".repeat(value)}
      {"☆".repeat(5 - value)}
    </span>
  );
}

function Help() {
  const [open, setOpen] = useState(-1);
  const [faqs, setFaqs] = useState<Faq[] | null>(null);
  const [contact, setContact] = useState<Contact | null>(null);
  useEffect(() => {
    fetchFaq().then(setFaqs).catch((e) => {
      console.error("Erro ao ler FAQ:", e);
      setFaqs([]);
    });
    fetchContact().then(setContact).catch((e) => console.error("Erro ao ler contatos:", e));
  }, []);
  const hasContact = contact && (contact.whatsapp || contact.email || contact.phone || contact.instagram);
  return (
    <main className="returns-page">
      <section className="returns-hero">
        <span className="eyebrow light">Ajuda</span>
        <h1>
          Perguntas e
          <br />
          contato
        </h1>
        <p>Tire suas dúvidas ou fale com a loja.</p>
      </section>
      <section className="returns-content">
        <div>
          <span className="eyebrow">Fale com a gente</span>
          <h2>Contato</h2>
          {!contact && <p>Carregando...</p>}
          {contact && !hasContact && <p>Os canais de contato serão informados em breve.</p>}
          {contact?.whatsapp && (
            <p>
              WhatsApp:{" "}
              <a href={`https://wa.me/${contact.whatsapp.replace(/\D/g, "")}`} target="_blank" rel="noopener noreferrer">
                {contact.whatsapp}
              </a>
            </p>
          )}
          {contact?.email && (
            <p>
              E-mail: <a href={`mailto:${contact.email}`}>{contact.email}</a>
            </p>
          )}
          {contact?.phone && <p>Telefone: {contact.phone}</p>}
          {contact?.instagram && (
            <p>
              Instagram:{" "}
              <a href={instagramUrl(contact.instagram)} target="_blank" rel="noopener noreferrer">
                {contact.instagram}
              </a>
            </p>
          )}
          <p>
            <a href="/politica-de-trocas.pdf" target="_blank" rel="noopener noreferrer">
              Ver a política de trocas e devoluções (PDF)
            </a>
          </p>
        </div>
        <div className="faq">
          <span className="eyebrow">Dúvidas frequentes</span>
          <h2>FAQ</h2>
          {!faqs && <p>Carregando...</p>}
          {faqs && faqs.length === 0 && <p>As perguntas frequentes serão publicadas em breve.</p>}
          {faqs?.map((item, i) => (
            <div className="faq-item" key={item.id}>
              <button onClick={() => setOpen(open === i ? -1 : i)} aria-expanded={open === i}>
                {item.question}
                <Icon name={open === i ? "minus" : "plus"} />
              </button>
              {open === i && <p>{item.answer}</p>}
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}

function ReviewsSection() {
  const [reviews, setReviews] = useState<PublicReview[]>([]);
  useEffect(() => {
    fetchPublicReviews(6).then(setReviews).catch((e) => console.error("Erro ao ler avaliações:", e));
  }, []);
  if (!reviews.length) return null;
  const average = reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length;
  return (
    <section className="section cream">
      <div className="section-heading">
        <div>
          <span className="eyebrow">Quem já comprou</span>
          <h2>Avaliações</h2>
        </div>
        <p>
          Nota média {average.toFixed(1).replace(".", ",")} de 5
          <br />
          (últimas {reviews.length})
        </p>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 16 }}>
        {reviews.map((review) => (
          <blockquote key={review.id} style={{ margin: 0, padding: 20, background: "#fff", borderRadius: 20 }}>
            <Stars value={review.rating} />
            {review.comment && <p>“{review.comment}”</p>}
            <small>Compra verificada · {new Date(review.createdAt).toLocaleDateString("pt-BR")}</small>
          </blockquote>
        ))}
      </div>
    </section>
  );
}

function ReviewBox({ orderId }: { orderId: string }) {
  const { user } = useAuth();
  const [existing, setExisting] = useState<{ rating: number; comment: string } | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  useEffect(() => {
    fetchMyReview(orderId).then((r) => {
      setExisting(r);
      setLoaded(true);
    });
  }, [orderId]);
  if (!loaded || !user) return null;
  if (existing)
    return (
      <section className="review-box">
        <h2>Sua avaliação</h2>
        <Stars value={existing.rating} />
        {existing.comment && <p>“{existing.comment}”</p>}
        <small>Obrigada por avaliar!</small>
      </section>
    );
  return (
    <section className="review-box">
      <h2>Como foi a sua compra?</h2>
      <div role="radiogroup" aria-label="Nota de 1 a 5">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            role="radio"
            aria-checked={rating === n}
            aria-label={`${n} estrela${n > 1 ? "s" : ""}`}
            onClick={() => setRating(n)}
            style={{ background: "none", border: 0, fontSize: 32, cursor: "pointer", color: "#00382e" }}
          >
            {n <= rating ? "★" : "☆"}
          </button>
        ))}
      </div>
      <label style={{ display: "block", margin: "8px 0" }}>
        Comentário (opcional)
        <textarea
          value={comment}
          maxLength={500}
          onChange={(e) => setComment(e.target.value)}
          style={{ display: "block", width: "100%", minHeight: 80 }}
        />
      </label>
      {error && (
        <p role="alert" style={{ color: "#8a1f1f", fontSize: 14 }}>
          {error}
        </p>
      )}
      <Button
        disabled={!rating || sending}
        onClick={async () => {
          setSending(true);
          const err = await submitReview(orderId, user.id, rating, comment);
          setSending(false);
          if (err) return setError(err);
          setExisting({ rating, comment: comment.trim() });
        }}
      >
        Enviar avaliação
      </Button>
      <p style={{ fontSize: 13 }}>Depois de enviada, a avaliação não pode ser editada.</p>
    </section>
  );
}

function ProfileForm({ go }: { go: (p: Page) => void }) {
  const { user, profile, updateName, signOut } = useAuth();
  const [name, setName] = useState(profile?.full_name ?? "");
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <>
      <form
        className="profile-form field-grid"
        onSubmit={async (e: FormEvent) => {
          e.preventDefault();
          setBusy(true);
          const err = await updateName(name);
          setBusy(false);
          setMessage(err ? { ok: false, text: err } : { ok: true, text: "Dados salvos." });
        }}
      >
        <label>
          Nome completo
          <input value={name} onChange={(e) => setName(e.target.value)} required />
        </label>
        <label>
          E-mail
          <input value={user?.email ?? ""} readOnly />
        </label>
        <Button className="wide" type="submit" disabled={busy}>
          Salvar alterações
        </Button>
      </form>
      {message && (
        <p role="status" style={{ color: message.ok ? "#00382e" : "#8a1f1f", fontSize: 14 }}>
          {message.text}
        </p>
      )}
      <div className="danger-zone">
      <h2>Excluir conta</h2>
      <p>
        Sua conta, favoritos e carrinho serão apagados. Os pedidos ficam guardados pela loja, sem vínculo com a sua
        conta. Pedidos aguardando pagamento precisam ser cancelados antes.
      </p>
      <Button
        variant="ghost"
        disabled={busy}
        onClick={async () => {
          if (!window.confirm("Excluir a sua conta definitivamente? Esta ação não pode ser desfeita.")) return;
          setBusy(true);
          const { error } = await supabase.rpc("delete_my_account");
          setBusy(false);
          if (error) return setMessage({ ok: false, text: error.message });
          await signOut();
          go("home");
        }}
      >
        Excluir minha conta
      </Button>
      </div>
    </>
  );
}

export default function App() {
  const [page, setPage] = useState<Page>("home");
  const { cartCount } = useShop();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [orderId, setOrderId] = useState<string | null>(null);
  const { user, isAdmin, loading, recovering, signOut } = useAuth();
  const open = (id: string) => {
    setSelectedId(id);
    setPage("detail");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const openOrder = (id: string) => {
    setOrderId(id);
    setPage("tracking");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const go = (next: Page) => {
    setPage(next);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  useEffect(() => {
    document.title = "Izabel — Moda com futuro";
  }, []);

  useEffect(() => {
    if (recovering) setPage("auth");
  }, [recovering]);

  useEffect(() => {
    if (loading) return;
    if (page === "admin" && !isAdmin) setPage(user ? "account" : "auth");
    if ((page === "account" || page === "checkout" || page === "tracking") && !user) setPage("auth");
  }, [page, loading, isAdmin, user]);
  const fullBleed = page === "auth" || page === "admin";
  return (
    <div className="app">
      {!fullBleed && <Header go={go} cartCount={cartCount} />}
      {page === "home" && <Home go={go} />}
      {page === "catalog" && <Catalog go={go} open={open} />}
      {page === "detail" && <Detail go={go} id={selectedId} />}
      {page === "cart" && <Cart go={go} />}
      {page === "checkout" && <Checkout go={go} openOrder={openOrder} />}
      {page === "tracking" && <Tracking go={go} id={orderId} />}
      {page === "account" && <Account go={go} open={open} openOrder={openOrder} />}
      {page === "auth" && <Auth go={go} />}
      {page === "admin" && isAdmin && (
        <Admin
          onExit={() => go("home")}
          onLogout={async () => {
            await signOut();
            go("auth");
          }}
        />
      )}
      {page === "help" && <Help />}
      {!fullBleed && <Footer go={go} />}
    </div>
  );
}
