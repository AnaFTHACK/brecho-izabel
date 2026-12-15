import { useCallback, useEffect, useState } from "react";
import { supabase } from "./lib/supabase";
import { AIcon } from "./Admin";
import { formatPrice } from "./catalog";
import { ORDER_SELECT, toOrder, statusLabels, formatOrderNumber, type Order } from "./orders";

type AdminOrder = Order & { customerName: string };
type HistoryRow = { id: string; status: string; note: string | null; created_at: string };

const statusClass: Record<string, string> = {
  awaiting_payment: "aguardando-pagamento",
  payment_confirmed: "pago",
  preparing: "separado",
  shipped: "enviado",
  ready_for_pickup: "pronto",
  completed: "concluído",
  cancelled: "cancelado",
};

const filters: [string, string][] = [
  ["all", "Todos"],
  ["awaiting_payment", "Aguardando pagamento"],
  ["payment_confirmed", "Pago"],
  ["preparing", "Em preparação"],
  ["ready_for_pickup", "Pronto para retirada"],
  ["shipped", "Enviado"],
  ["completed", "Concluído"],
  ["cancelled", "Cancelado"],
];

function remainingText(until: string, now: number) {
  const left = Math.max(0, Math.floor((new Date(until).getTime() - now) / 1000));
  return `${String(Math.floor(left / 60)).padStart(2, "0")}:${String(left % 60).padStart(2, "0")}`;
}

function nextStep(order: Order): { status: string; label: string } | null {
  switch (order.status) {
    case "payment_confirmed":
      return { status: "preparing", label: "Marcar como em preparação" };
    case "preparing":
      return order.deliveryMode === "pickup"
        ? { status: "ready_for_pickup", label: "Marcar como pronto para retirada" }
        : { status: "shipped", label: "Marcar como enviado" };
    case "shipped":
    case "ready_for_pickup":
      return { status: "completed", label: "Concluir pedido" };
    default:
      return null;
  }
}

export function AdminOrders() {
  const [orders, setOrders] = useState<AdminOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [filter, setFilter] = useState("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [dialog, setDialog] = useState<{ kind: "pay" | "cancel"; id: string } | null>(null);
  const [snackbar, setSnackbar] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  const load = useCallback(async () => {
    await supabase.rpc("expire_reservations");
    const { data, error } = await supabase
      .from("orders")
      .select(`${ORDER_SELECT},profiles(full_name)`)
      .order("created_at", { ascending: false });
    if (error) {
      console.error("Erro ao carregar pedidos:", error.message);
      setFailed(true);
    } else {
      setFailed(false);

      setOrders((data ?? []).map((row: any) => ({ ...toOrder(row), customerName: row.profiles?.full_name || "Cliente" })));
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
    const refreshTimer = window.setInterval(() => void load(), 30000);
    const clockTimer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => {
      window.clearInterval(refreshTimer);
      window.clearInterval(clockTimer);
    };
  }, [load]);

  const run = async (action: () => PromiseLike<{ error: { message: string } | null }>, success: string) => {
    setBusy(true);
    const { error } = await action();
    setBusy(false);
    if (error) {
      setSnackbar({ ok: false, text: error.message });
    } else {
      setSnackbar({ ok: true, text: success });
      setDialog(null);
    }
    await load();
  };

  const setStatus = (id: string, status: string, success: string, note?: string) =>
    run(() => supabase.rpc("admin_set_order_status", { p_order: id, p_status: status, p_note: note ?? null }), success);
  const extend = (order: Order) =>
    run(
      () => supabase.rpc("admin_extend_reservation", { p_order: order.id, p_minutes: 30 }),
      "Reserva prorrogada por mais 30 minutos.",
    );
  const markRefunded = (id: string) =>
    run(() => supabase.rpc("admin_mark_refunded", { p_order: id }), "Reembolso registrado como realizado.");

  const selected = orders.find((o) => o.id === selectedId) ?? null;
  const shown = orders.filter((o) => filter === "all" || o.status === filter);

  const actions = (order: AdminOrder) => {
    const waiting = order.status === "awaiting_payment";
    const step = nextStep(order);
    const closed = order.status === "cancelled" || order.status === "completed";
    return (
      <div className="order-row-actions">
        {waiting && (
          <button className="confirm-payment" disabled={busy} onClick={() => setDialog({ kind: "pay", id: order.id })}>
            Confirmar pagamento
          </button>
        )}
        {waiting && (
          <button disabled={busy || order.extensionMinutes >= 30} onClick={() => extend(order)}>
            {order.extensionMinutes >= 30 ? "Prorrogada" : "Prorrogar reserva (+30 min)"}
          </button>
        )}
        {step && (
          <button
            className="confirm-payment"
            disabled={busy}
            onClick={() => setStatus(order.id, step.status, `Pedido atualizado: ${statusLabels[step.status]}.`)}
          >
            {step.label}
          </button>
        )}
        {order.status === "cancelled" && order.refundStatus === "pending" && (
          <button className="confirm-payment" disabled={busy} onClick={() => markRefunded(order.id)}>
            Marcar reembolso como realizado
          </button>
        )}
        {!closed && (
          <button className="cancel-order" disabled={busy} onClick={() => setDialog({ kind: "cancel", id: order.id })}>
            {waiting ? "Cancelar e liberar peça" : "Cancelar pedido"}
          </button>
        )}
      </div>
    );
  };

  let content;
  if (selected) {
    content = (
      <OrderDetailView order={selected} close={() => setSelectedId(null)} now={now} actions={actions(selected)} />
    );
  } else {
    content = (
      <div className="admin-view">
        <div className="admin-page-title">
          <div>
            <span className="admin-kicker">Vendas</span>
            <h2>Pedidos</h2>
            <p>Acompanhe e atualize cada etapa.</p>
          </div>
        </div>
        <div className="status-filters">
          {filters.map(([key, label]) => (
            <button className={filter === key ? "active" : ""} onClick={() => setFilter(key)} key={key}>
              {label}
            </button>
          ))}
        </div>
        {loading && <p>Carregando pedidos...</p>}
        {failed && <p role="alert">Não foi possível carregar os pedidos. Atualize a página.</p>}
        {!loading && !failed && shown.length === 0 && <p>Nenhum pedido nesta situação.</p>}
        {shown.length > 0 && (
          <div className="admin-table-wrap">
            <table className="admin-table orders-table">
              <thead>
                <tr>
                  <th>Pedido</th>
                  <th>Cliente</th>
                  <th>Peças</th>
                  <th>Total</th>
                  <th>Entrega</th>
                  <th>Status</th>
                  <th>Reserva expira em</th>
                  <th>Ações</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {shown.map((order) => (
                  <tr key={order.id}>
                    <td>
                      <strong>{formatOrderNumber(order.number)}</strong>
                    </td>
                    <td>{order.customerName}</td>
                    <td>
                      {order.items.length} peça{order.items.length === 1 ? "" : "s"}
                    </td>
                    <td>
                      <strong>{formatPrice(order.total)}</strong>
                    </td>
                    <td>{order.deliveryMode === "pickup" ? "Retirada" : "Entrega"}</td>
                    <td>
                      <span className={`admin-status ${statusClass[order.status] ?? ""}`}>
                        {statusLabels[order.status] ?? order.status}
                      </span>
                    </td>
                    <td>
                      {order.status === "awaiting_payment" ? (
                        <time className="admin-countdown">{remainingText(order.reservedUntil, now)}</time>
                      ) : (
                        <span className="muted-cell">—</span>
                      )}
                    </td>
                    <td>{actions(order)}</td>
                    <td>
                      <button className="table-link" onClick={() => setSelectedId(order.id)}>
                        Ver detalhes <AIcon name="arrow" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    );
  }

  const dialogOrder = dialog ? orders.find((o) => o.id === dialog.id) : null;
  return (
    <>
      {content}
      {dialog?.kind === "pay" && dialogOrder && (
        <PaymentDialog
          busy={busy}
          close={() => setDialog(null)}
          confirm={(note) => setStatus(dialogOrder.id, "payment_confirmed", "Pagamento confirmado. A peça foi marcada como vendida.", note)}
        />
      )}
      {dialog?.kind === "cancel" && dialogOrder && (
        <CancelDialog
          busy={busy}
          paid={dialogOrder.status !== "awaiting_payment"}
          close={() => setDialog(null)}
          confirm={(reason) =>
            run(
              () => supabase.rpc("admin_cancel_order", { p_order: dialogOrder.id, p_reason: reason }),
              "Pedido cancelado e peça liberada.",
            )
          }
        />
      )}
      {snackbar && (
        <div className="admin-snackbar" role="status" style={snackbar.ok ? undefined : { background: "#8a1f1f" }}>
          <AIcon name={snackbar.ok ? "check" : "close"} /> {snackbar.text}
          <button onClick={() => setSnackbar(null)} aria-label="Fechar mensagem">
            <AIcon name="close" />
          </button>
        </div>
      )}
    </>
  );
}

function PaymentDialog({
  close,
  confirm,
  busy,
}: {
  close: () => void;
  confirm: (note: string) => void;
  busy: boolean;
}) {
  const [method, setMethod] = useState("Cartão");
  const [note, setNote] = useState("");
  return (
    <div className="admin-dialog-backdrop" onClick={close}>
      <section className="admin-dialog" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        <span className="admin-kicker">Confirmar pagamento</span>
        <h2>Como foi pago?</h2>
        <div className="payment-methods">
          {["Cartão", "Pix"].map((item) => (
            <label className={method === item ? "selected" : ""} key={item}>
              <input type="radio" name="confirmedMethod" checked={method === item} onChange={() => setMethod(item)} />
              {item}
            </label>
          ))}
        </div>
        <label className="dialog-note">
          Observação
          <textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ex.: pagamento confirmado às 14h32." />
        </label>
        <div className="admin-dialog-actions">
          <button className="admin-secondary" onClick={close}>
            Voltar
          </button>
          <button className="admin-primary" disabled={busy} onClick={() => confirm(`Pago via ${method}${note.trim() ? ` · ${note.trim()}` : ""}`)}>
            Confirmar
          </button>
        </div>
      </section>
    </div>
  );
}

function CancelDialog({
  close,
  confirm,
  busy,
  paid,
}: {
  close: () => void;
  confirm: (reason: string) => void;
  busy: boolean;
  paid: boolean;
}) {
  const [reason, setReason] = useState("");
  return (
    <div className="admin-dialog-backdrop" onClick={close}>
      <section className="admin-dialog" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        <span className="admin-kicker">Cancelar pedido</span>
        <h2>Qual o motivo do cancelamento?</h2>
        <p>
          A peça volta para o catálogo.
          {paid && " Como o pagamento já foi confirmado, o reembolso ficará marcado como pendente."}
        </p>
        <label className="dialog-note">
          Justificativa (obrigatória)
          <textarea value={reason} onChange={(e) => setReason(e.target.value)} />
        </label>
        <div className="admin-dialog-actions">
          <button className="admin-secondary" onClick={close}>
            Voltar
          </button>
          <button className="admin-primary" disabled={busy || !reason.trim()} onClick={() => confirm(reason.trim())}>
            Cancelar pedido
          </button>
        </div>
      </section>
    </div>
  );
}

function OrderDetailView({
  order,
  close,
  now,
  actions,
}: {
  order: AdminOrder;
  close: () => void;
  now: number;
  actions: React.ReactNode;
}) {
  const [history, setHistory] = useState<HistoryRow[]>([]);
  useEffect(() => {
    supabase
      .from("order_status_history")
      .select("id,status,note,created_at")
      .eq("order_id", order.id)
      .order("created_at", { ascending: true })
      .then(({ data, error }) => {
        if (error) console.error("Erro ao ler histórico:", error.message);
        else setHistory(data ?? []);
      });
  }, [order.id, order.status, order.reservedUntil]);

  const cancelled = order.status === "cancelled";
  const pickup = order.deliveryMode === "pickup";
  const timeline = [
    "awaiting_payment",
    "payment_confirmed",
    "preparing",
    pickup ? "ready_for_pickup" : "shipped",
    "completed",
  ];
  const currentIndex = timeline.indexOf(order.status);
  return (
    <div className="admin-view">
      <button className="editor-back" onClick={close}>
        ← Voltar para pedidos
      </button>
      <div className="admin-page-title">
        <div>
          <span className="admin-kicker">Pedido</span>
          <h2>{formatOrderNumber(order.number)}</h2>
          <p>Realizado em {new Date(order.createdAt).toLocaleString("pt-BR")}</p>
        </div>
        <span className={`admin-status ${statusClass[order.status] ?? ""}`}>{statusLabels[order.status] ?? order.status}</span>
      </div>
      <div className="order-detail-grid">
        <section className="admin-panel order-update">
          <h3>Linha do tempo</h3>
          <div className="admin-order-timeline">
            {timeline.map((key, index) => {
              const active = !cancelled && index <= currentIndex;
              return (
                <div className={active ? "active" : ""} key={key}>
                  <span>{active ? <AIcon name="check" /> : index + 1}</span>
                  <div>
                    <strong>{statusLabels[key]}</strong>
                    <small>{index === currentIndex && !cancelled ? "Status atual" : active ? "Concluído" : "Aguardando"}</small>
                  </div>
                </div>
              );
            })}
          </div>
          {cancelled && (
            <p>
              <strong>Cancelado</strong>
              {order.cancelReason ? ` — ${order.cancelReason}` : ""}
              {order.refundStatus === "pending" && " · Reembolso pendente"}
              {order.refundStatus === "refunded" && " · Reembolso realizado"}
            </p>
          )}
          {order.status === "awaiting_payment" && (
            <div className="detail-reservation">
              <span>Reserva expira em</span>
              <strong>{remainingText(order.reservedUntil, now)}</strong>
            </div>
          )}
          {actions}
          {history.length > 0 && (
            <>
              <h3 style={{ marginTop: 24 }}>Histórico</h3>
              <ul style={{ paddingLeft: 18, fontSize: 14 }}>
                {history.map((h) => (
                  <li key={h.id}>
                    {new Date(h.created_at).toLocaleString("pt-BR")} · {statusLabels[h.status] ?? h.status}
                    {h.note ? ` — ${h.note}` : ""}
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
        <div>
          <section className="admin-panel customer-card">
            <span className="admin-kicker">Cliente</span>
            <h3>{order.customerName}</h3>
            <hr />
            <strong>{pickup ? "Retirada na loja" : "Entrega em domicílio"}</strong>
            {order.address && (
              <p>
                {order.address.street}, {order.address.number}
                {order.address.complement ? ` · ${order.address.complement}` : ""}
                <br />
                {order.address.neighborhood ? `${order.address.neighborhood} · ` : ""}
                {order.address.city} — {order.address.state}
                <br />
                CEP {order.address.cep}
              </p>
            )}
          </section>
          <section className="admin-panel order-item-card">
            <span className="admin-kicker">Itens do pedido</span>
            {order.items.map((item) => (
              <div key={item.productId}>
                <span>
                  <strong>{item.name}</strong>
                  <b>{formatPrice(item.price)}</b>
                </span>
              </div>
            ))}
            <hr />
            <p>
              <span>Subtotal</span>
              <strong>{formatPrice(order.subtotal)}</strong>
            </p>
            <p>
              <span>Frete</span>
              <strong>{order.shippingCost > 0 ? formatPrice(order.shippingCost) : "Grátis"}</strong>
            </p>
            <p>
              <span>Total</span>
              <strong>{formatPrice(order.total)}</strong>
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
