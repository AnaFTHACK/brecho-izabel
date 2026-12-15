import { useEffect, useMemo, useState } from "react";
import "./admin.css";
import { Pieces } from "./AdminPieces";
import { AdminOrders } from "./AdminOrders";
import { AdminReviews, AdminSettings } from "./AdminSettings";

type Section = "pieces" | "orders" | "reviews" | "settings";

type AdminIcon =
  | "grid"
  | "shirt"
  | "receipt"
  | "message"
  | "star"
  | "search"
  | "settings"
  | "menu"
  | "close"
  | "arrow"
  | "plus"
  | "edit"
  | "dots"
  | "bell"
  | "check"
  | "upload"
  | "logout";

const iconPaths: Record<AdminIcon, React.ReactNode> = {
  grid: (
    <>
      <rect x="3" y="3" width="7" height="7" rx="2" />
      <rect x="14" y="3" width="7" height="7" rx="2" />
      <rect x="3" y="14" width="7" height="7" rx="2" />
      <rect x="14" y="14" width="7" height="7" rx="2" />
    </>
  ),
  shirt: <path d="m8 4-5 3 3 5 2-1v9h8v-9l2 1 3-5-5-3a4 4 0 0 1-8 0Z" />,
  receipt: (
    <>
      <path d="M6 3h12v18l-3-2-3 2-3-2-3 2V3Z" />
      <path d="M9 8h6M9 12h6" />
    </>
  ),
  message: <path d="M4 5h16v12H9l-5 4V5Z" />,
  star: <path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9L12 3Z" />,
  search: (
    <>
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-4-4" />
    </>
  ),
  settings: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a2 2 0 0 0 .4 2.2l.1.1-2.6 2.6-.1-.1a2 2 0 0 0-2.2-.4 2 2 0 0 0-1.2 1.8V21h-3.6v-.2A2 2 0 0 0 9 19a2 2 0 0 0-2.2.4l-.1.1-2.6-2.6.1-.1A2 2 0 0 0 4.6 15a2 2 0 0 0-1.8-1.2H3v-3.6h.2A2 2 0 0 0 5 9a2 2 0 0 0-.4-2.2l-.1-.1 2.6-2.6.1.1A2 2 0 0 0 9 4.6a2 2 0 0 0 1.2-1.8V3h3.6v.2A2 2 0 0 0 15 5a2 2 0 0 0 2.2-.4l.1-.1 2.6 2.6-.1.1A2 2 0 0 0 19.4 9a2 2 0 0 0 1.8 1.2h.2v3.6h-.2A2 2 0 0 0 19.4 15Z" />
    </>
  ),
  menu: <path d="M4 7h16M4 12h16M4 17h16" />,
  close: <path d="m6 6 12 12M18 6 6 18" />,
  arrow: <path d="m9 18 6-6-6-6" />,
  plus: <path d="M12 5v14M5 12h14" />,
  edit: (
    <>
      <path d="m4 16-1 5 5-1L19 9l-4-4L4 16Z" />
      <path d="m13 7 4 4" />
    </>
  ),
  dots: (
    <>
      <circle cx="5" cy="12" r="1" fill="currentColor" />
      <circle cx="12" cy="12" r="1" fill="currentColor" />
      <circle cx="19" cy="12" r="1" fill="currentColor" />
    </>
  ),
  bell: (
    <>
      <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" />
      <path d="M10 21h4" />
    </>
  ),
  check: <path d="m5 12 4 4L19 6" />,
  upload: (
    <>
      <path d="M12 16V4M7 9l5-5 5 5" />
      <path d="M4 15v5h16v-5" />
    </>
  ),
  logout: (
    <>
      <path d="M10 4H4v16h6M14 8l4 4-4 4M8 12h10" />
    </>
  ),
};

export function AIcon({ name, size = 20 }: { name: AdminIcon; size?: number }) {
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
      {iconPaths[name]}
    </svg>
  );
}

const nav: { id: Section; label: string; icon: AdminIcon }[] = [
  { id: "pieces", label: "Peças", icon: "shirt" },
  { id: "orders", label: "Pedidos", icon: "receipt" },
  { id: "reviews", label: "Avaliações", icon: "star" },
  { id: "settings", label: "Configurações", icon: "settings" },
];

function SideNav({
  current,
  setCurrent,
  open,
  close,
  logout,
  onExit,
}: {
  current: Section;
  setCurrent: (s: Section) => void;
  open: boolean;
  close: () => void;
  logout: () => void;
  onExit: () => void;
}) {
  return (
    <>
      {open && (
        <button className="admin-nav-scrim" aria-label="Fechar menu" onClick={close}></button>
      )}
      <aside className={`admin-sidebar ${open ? "open" : ""}`}>
        <div className="admin-sidebar-head">
          <button className="admin-wordmark">
            Izabel <small>[LOGO]</small>
          </button>
          <button className="admin-icon tablet-close" onClick={close} aria-label="Fechar menu">
            <AIcon name="close" />
          </button>
        </div>
        <span className="admin-area-label">Painel administrativo</span>
        <nav aria-label="Seções administrativas">
          {nav.map((item) => (
            <button
              key={item.id}
              className={current === item.id ? "active" : ""}
              onClick={() => {
                setCurrent(item.id);
                close();
              }}
            >
              <AIcon name={item.icon} />
              <span>{item.label}</span>
            </button>
          ))}
        </nav>
        <button className="admin-store-link" onClick={onExit}>
          <AIcon name="arrow" />
          <span>Ver loja</span>
        </button>
        <div className="admin-profile">
          <span>IA</span>
          <div>
            <strong>Izabel Almeida</strong>
            <small>Administradora</small>
          </div>
          <button onClick={logout} aria-label="Sair">
            <AIcon name="logout" />
          </button>
        </div>
      </aside>
    </>
  );
}

function AdminHeader({
  title,
  menu,
  onExit,
}: {
  title: string;
  menu: () => void;
  onExit: () => void;
}) {
  return (
    <header className="admin-topbar">
      <button className="admin-icon admin-menu-button" onClick={menu} aria-label="Abrir menu">
        <AIcon name="menu" />
      </button>
      <div>
        <span>Izabel / Painel</span>
        <h1>{title}</h1>
      </div>
      <div className="admin-top-actions">
        <button className="admin-view-store" onClick={onExit}>
          Ver loja
        </button>
      </div>
    </header>
  );
}

function MiniPiece({ tone }: { tone: string }) {
  return (
    <span
      className={`admin-piece-photo tone-${tone}`}
      role="img"
      aria-label="Pré-visualização neutra da peça"
    >
      <i></i>
    </span>
  );
}

export default function Admin({ onExit, onLogout }: { onExit: () => void; onLogout: () => void }) {
  const [section, setSection] = useState<Section>("pieces");
  const [menuOpen, setMenuOpen] = useState(false);
  const title = nav.find((item) => item.id === section)?.label || "Painel";
  return (
    <div className="admin-shell">
      <SideNav
        current={section}
        setCurrent={setSection}
        open={menuOpen}
        close={() => setMenuOpen(false)}
        logout={onLogout}
        onExit={onExit}
      />
      <div className="admin-main">
        <AdminHeader title={title} menu={() => setMenuOpen(true)} onExit={onExit} />
        {section === "pieces" && <Pieces />}
        {section === "orders" && <AdminOrders />}
        {section === "reviews" && <AdminReviews />}
        {section === "settings" && <AdminSettings />}
      </div>
    </div>
  );
}
