import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "./supabase.js";
import { SellerHome, ProductsPage, InventoryPage, PaymentsPage, MessagesPage, CompliancePage, SettingsPage } from "./SellerScreens.jsx";
import "./seller.css";

const money = (value) => `KES ${Number(value || 0).toLocaleString("en-KE")}`;
const date = (value) => value ? new Date(value).toLocaleString("en-KE", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "—";
const statusName = (value) => (value || "").replaceAll("_", " ");
const nextSteps = {
  paid: ["preparing", "Start preparing"],
  preparing: ["ready_for_pickup", "Ready for pickup"],
  ready_for_pickup: ["completed", "Mark collected"],
  out_for_delivery: ["completed", "Mark delivered"],
};

export default function SellerApp() {
  const [session, setSession] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const [email, setEmail] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [tab, setTab] = useState("Dashboard");
  const [filter, setFilter] = useState("All orders");
  const [selected, setSelected] = useState(null);
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState(null);
  const [adding, setAdding] = useState(false);
  const [medicineQuery, setMedicineQuery] = useState("");
  const [medicineResults, setMedicineResults] = useState([]);
  const [selectedMedicine, setSelectedMedicine] = useState(null);
  const [newProduct, setNewProduct] = useState({ price_kes: "", stock_quantity: "0", category: "Medicine", sku: "", description: "", requires_prescription: false });
  const [storeForm, setStoreForm] = useState({ phone: "", email: "", address: "", area: "" });
  const [theme, setTheme] = useState(() => { try { return localStorage.getItem("press-care-seller-theme") || "light"; } catch { return "light"; } });

  useEffect(() => { document.title = "Seller Portal | Press Care"; return () => { document.title = "Press Care | Care when it matters"; }; }, []);
  useEffect(() => { try { localStorage.setItem("press-care-seller-theme", theme); } catch {} }, [theme]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: result }) => { setSession(result.session); setAuthReady(true); if (result.session) { try { localStorage.removeItem("press-care-auth-portal"); } catch {} } });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, value) => { setSession(value); if (value) { try { localStorage.removeItem("press-care-auth-portal"); } catch {} } });
    return () => subscription.unsubscribe();
  }, []);

  const call = useCallback(async (body) => {
  const { data: result, error: invokeError } = await supabase.functions.invoke("seller-dashboard", { body });
    if (invokeError) throw invokeError;
    if (result?.error) throw new Error(result.error);
    return result;
  }, []);

  const load = useCallback(async () => {
    if (!session) return;
    setBusy(true); setError("");
    try { setData(await call({ action: "load" })); }
    catch (err) { setError(err.message || "Could not load seller data."); }
    finally { setBusy(false); }
  }, [session, call]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { if (data?.pharmacy) setStoreForm({ phone: data.pharmacy.phone || "", email: data.pharmacy.email || "", address: data.pharmacy.address || "", area: data.pharmacy.area || "" }); }, [data]);
  useEffect(() => {
    const term = medicineQuery.trim();
    if (!adding || term.length < 2) { setMedicineResults([]); return; }
    let active = true;
    const timer = setTimeout(async () => {
      const { data: result } = await supabase.rpc("search_public_medicines", { search_term: term });
      if (active) setMedicineResults(result || []);
    }, 250);
    return () => { active = false; clearTimeout(timer); };
  }, [medicineQuery, adding]);

  const pharmacy = data?.pharmacy;
  const orders = data?.orders || [];
  const products = data?.products || [];
  const payments = data?.payments || [];
  const filteredOrders = useMemo(() => orders.filter((order) => {
    const matchFilter = filter === "All orders" || (filter === "Needs review" ? order.status === "awaiting_pharmacy_confirmation" : order.status === filter);
    const q = search.trim().toLowerCase();
    return matchFilter && (!q || `${order.order_number} ${order.patient_name || ""} ${order.contact_phone || ""}`.toLowerCase().includes(q));
  }), [orders, filter, search]);

  async function signIn(event) {
    event.preventDefault(); setBusy(true); setNotice(""); setError("");
    try { localStorage.setItem("press-care-auth-portal", "seller"); } catch {}
    const { error: authError } = await supabase.auth.signInWithOtp({ email: email.trim(), options: { emailRedirectTo: `${window.location.origin}/seller`, shouldCreateUser: false } });
    if (authError) { try { localStorage.removeItem("press-care-auth-portal"); } catch {} }
    setBusy(false); setNotice(authError ? "Unable to send sign-in link. Check the email and try again." : "Check your inbox for a secure sign-in link.");
  }
  async function saveChanges(event) {
    event.preventDefault(); if (!editing) return;
    setSaving(true); setError("");
    try {
      await call({ action: "update-product", product_id: editing.id, name: editing.name, description: editing.description, category: editing.category, sku: editing.sku, price_kes: Number(editing.price_kes), stock_quantity: Number(editing.stock_quantity), stock_status: editing.stock_status, is_active: editing.is_active });
      setEditing(null); await load();
    } catch (err) { setError(err.message || "Changes could not be saved."); }
    finally { setSaving(false); }
  }
  async function createProduct(event) {
    event.preventDefault(); if (!selectedMedicine) return;
    setSaving(true); setError("");
    try {
      await call({ action: "create-product", medicine_registry_id: selectedMedicine.id, sku: newProduct.sku || selectedMedicine.registration_number, category: newProduct.category, description: newProduct.description, price_kes: Number(newProduct.price_kes), stock_quantity: Number(newProduct.stock_quantity), requires_prescription: newProduct.requires_prescription });
      setAdding(false); setSelectedMedicine(null); setMedicineQuery(""); setNewProduct({ price_kes: "", stock_quantity: "0", category: "Medicine", sku: "", description: "", requires_prescription: false }); await load();
    } catch (err) { setError(err.message || "Product could not be added."); }
    finally { setSaving(false); }
  }
  async function saveStore(event) {
    event.preventDefault(); setSaving(true); setError("");
    try { await call({ action: "update-pharmacy", ...storeForm }); await load(); }
    catch (err) { setError(err.message || "Store details could not be saved."); }
    finally { setSaving(false); }
  }
  async function saveOrderNote(order) {
    setSaving(true); setError("");
    try { await call({ action: "save-order-note", order_id: order.id, note: order.pharmacy_note || "" }); await load(); setSelected(null); }
    catch (err) { setError(err.message || "Internal note could not be saved."); }
    finally { setSaving(false); }
  }

  async function updateOrder(order, action) {
    setSaving(true); setError("");
    try {
      if (action === "confirm" || action === "reject") {
        const { error: invokeError } = await supabase.functions.invoke("pharmacy-review-order", { body: { order_id: order.id, action, items: order.order_items.map((item) => ({ order_item_id: item.id, unit_price_kes: item.unit_price_kes })), delivery_fee_kes: order.delivery_fee_kes || 0, pharmacy_note: order.pharmacy_note || "" } });
        if (invokeError) throw invokeError;
      } else {
        await call({ action: "advance-order", order_id: order.id, status: action });
      }
      setSelected(null); await load();
    } catch (err) { setError(err.message || "Order could not be updated."); }
    finally { setSaving(false); }
  }

  function duplicateProduct(product) {
    if (!product.registry?.id) { setError("This product has no PPB link, so it cannot be duplicated through the medicine catalogue."); return; }
    setSelectedMedicine({ ...product.registry, product_name: product.name });
    setMedicineQuery(product.name);
    setNewProduct({ sku: `${product.sku || product.registry.registration_number}-COPY`, price_kes: String(product.price_kes || ""), stock_quantity: "0", category: product.category || "Medicine", description: product.description || "", requires_prescription: product.requires_prescription });
    setAdding(true);
  }

  const screenView = tab === "Dashboard" ? <SellerHome data={data || {}} canManage={data?.member_role === "manager" || data?.member_role === "admin"} onRefresh={load} onNavigate={setTab} onAddProduct={() => setAdding(true)} onSelectOrder={setSelected}/> :
    tab === "Products" ? <ProductsPage products={products} search={search} setSearch={setSearch} onAdd={() => setAdding(true)} onEdit={setEditing} onDuplicate={duplicateProduct} canManage={data?.member_role === "manager" || data?.member_role === "admin"}/> :
    tab === "Inventory" ? <InventoryPage products={products} search={search} setSearch={setSearch} onEdit={setEditing}/> :
    tab === "Payments" ? <PaymentsPage payments={payments}/> :
    tab === "Messages" ? <MessagesPage/> :
    tab === "Compliance" ? <CompliancePage products={products}/> :
    tab === "Settings" ? <SettingsPage pharmacy={pharmacy} memberRole={data?.member_role} email={session?.user?.email} storeForm={storeForm} setStoreForm={setStoreForm} onSave={saveStore} saving={saving} theme={theme} onThemeChange={setTheme} onSignOut={() => supabase.auth.signOut()}/> : null;

  if (!authReady) return <div className="seller-loading">Press Care <span>Checking secure session…</span></div>;
  if (!session) return <main className="seller-auth"><a className="seller-wordmark" href="/">PRESS <b>CARE</b><small>PHARMACY PARTNER PORTAL</small></a><section className="seller-auth-card"><div className="seller-eyebrow">SELLER WORKSPACE</div><h1>Your pharmacy,<br/><em>in good hands.</em></h1><p>Sign in with your registered pharmacy team email to manage orders, stock and store details.</p><form onSubmit={signIn}><label htmlFor="seller-email">Work email</label><input id="seller-email" type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@pharmacy.co.ke"/><button className="seller-primary" disabled={busy}>{busy ? "Sending link…" : "Email me a sign-in link"}</button></form>{notice && <div className="seller-notice">{notice}</div>}{error && <div className="seller-error">{error}</div>}<small>Access is limited to pharmacy team members invited by an administrator.</small></section><a className="seller-back" href="/">← Back to Press Care</a></main>;

  return <div className={`seller-app ${theme === "dark" ? "theme-dark" : ""}`}>
    <aside className="seller-sidebar"><a className="seller-wordmark" href="/">PRESS <b>CARE</b><small>SELLER PORTAL</small></a><div className="seller-store-tag"><span className="seller-store-mark">{pharmacy?.name?.slice(0, 1) || "P"}</span><div><b>{pharmacy?.name || "Your pharmacy"}</b><small>{data?.member_role || "Seller workspace"}</small></div><span className="seller-chevron">⌄</span></div><div className="seller-nav-label">WORKSPACE</div><nav>{["Dashboard", "Products", "Inventory", "Orders", "Payments", "Messages", "Compliance", "Settings"].map((name) => <button key={name} onClick={() => { setTab(name); setSearch(""); }} className={tab === name ? "active" : ""}><span className="seller-nav-icon">{ { Dashboard: "\u25ab", Products: "\u25a6", Inventory: "\u25a3", Orders: "\u2261", Payments: "$", Messages: "\u2709", Compliance: "\u2713", Settings: "\u2699" }[name]}</span>{name}{name === "Orders" && orders.filter((order) => order.status === "awaiting_pharmacy_confirmation").length > 0 && <i>{orders.filter((order) => order.status === "awaiting_pharmacy_confirmation").length}</i>}</button>)}</nav><div className="seller-sidebar-bottom"><div className="seller-live-dot"/> Your store is online<button onClick={() => supabase.auth.signOut()}>Sign out</button></div></aside>
    <main className="seller-main"><header className="seller-topbar"><div><span className="seller-crumb">{pharmacy?.name || "Pharmacy"}</span><span className="seller-crumb-sep">/</span><b>{tab}</b></div><div className="seller-user"><span className="seller-live-label"><i/> Live store</span><span className="seller-avatar">{session.user.email?.slice(0, 1).toUpperCase()}</span><span>{session.user.email}</span><button aria-label="Sign out" onClick={() => supabase.auth.signOut()}>↗</button></div></header>
      <div className="seller-content">
      {!data?.has_access ? <section className="seller-empty-access"><div className="seller-empty-icon">⌂</div><div className="seller-eyebrow">SELLER ACCESS</div><h1>This account isn’t linked<br/>to a pharmacy yet.</h1><p>Ask your Press Care administrator to add your account to a pharmacy team. Once assigned, orders and inventory will appear here.</p><button className="seller-secondary" onClick={load}>Check access again</button><small>Signed in as {session.user.email}</small></section> : <>
      {error && <div className="seller-banner-error">{error}<button onClick={() => setError("")}>×</button></div>}
      {screenView}
      {tab === "OverviewLegacy" && <>
        <div className="seller-page-heading"><div><div className="seller-eyebrow">STORE OVERVIEW</div><h1>Good {new Date().getHours() < 12 ? "morning" : "afternoon"}, <em>{pharmacy?.name || "team"}.</em></h1><p>Here’s what’s happening with your pharmacy today.</p></div><button className="seller-secondary" onClick={load}>↻ <span>Refresh</span></button></div>
        <div className="seller-stat-grid"><Stat label="Orders today" value={orders.filter((order) => new Date(order.created_at).toDateString() === new Date().toDateString()).length} hint="All order activity" icon="▤"/><Stat label="Needs review" value={orders.filter((order) => order.status === "awaiting_pharmacy_confirmation").length} hint="Waiting for your team" icon="◷" tone="amber"/><Stat label="In progress" value={orders.filter((order) => ["paid", "preparing", "ready_for_pickup", "out_for_delivery"].includes(order.status)).length} hint="Confirmed orders" icon="↗" tone="blue"/><Stat label="Active products" value={products.filter((item) => item.is_active).length} hint={`${products.filter((item) => Number(item.stock_quantity) <= 5).length} running low`} icon="◉" tone="green"/></div>
        <div className="seller-overview-grid"><section className="seller-panel"><div className="seller-panel-heading"><div><h2>Recent orders</h2><p>Latest activity from your customers</p></div><button className="seller-text-button" onClick={() => setTab("Orders")}>View all orders →</button></div><OrdersTable rows={orders.slice(0, 5)} onSelect={setSelected}/>{!orders.length && <EmptyRows title="No orders yet" text="New customer requests will appear here."/>}</section><section className="seller-panel seller-quick-panel"><div className="seller-panel-heading"><div><h2>Stock health</h2><p>Products that may need attention</p></div></div>{products.filter((item) => item.is_active).slice(0, 5).map((item) => <div className="seller-stock-row" key={item.id}><span className="seller-stock-pip"/><div><b>{item.name}</b><small>{item.stock_quantity} units available</small></div><strong className={Number(item.stock_quantity) <= 5 ? "low" : ""}>{Number(item.stock_quantity) <= 5 ? "Low stock" : "In stock"}</strong></div>)}{!products.length && <EmptyRows title="No products listed" text="Add products to make them available to customers."/>}<button className="seller-text-button seller-inventory-link" onClick={() => setTab("Inventory")}>Manage inventory →</button></section></div>
      </>}
      {tab === "Orders" && <><div className="seller-page-heading"><div><div className="seller-eyebrow">CUSTOMER FULFILMENT</div><h1>Orders</h1><p>Review requests and keep every order moving.</p></div><button className="seller-secondary" onClick={load}>↻ <span>Refresh</span></button></div><section className="seller-panel"><div className="seller-order-tools"><div className="seller-filter-tabs">{["All orders", "Needs review", "paid", "preparing", "ready_for_pickup", "out_for_delivery"].map((name) => <button className={filter === name ? "active" : ""} key={name} onClick={() => setFilter(name)}>{name === "ready_for_pickup" ? "Ready for pickup" : name === "out_for_delivery" ? "Out for delivery" : name === "paid" ? "Paid" : name === "preparing" ? "Preparing" : name}</button>)}</div><label className="seller-search"><span>⌕</span><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search orders"/></label></div><OrdersTable rows={filteredOrders} onSelect={setSelected} showCustomer/>{filteredOrders.length === 0 && <EmptyRows title="No matching orders" text="Try another filter or check back when a new order arrives."/>}</section></>}
      {tab === "InventoryLegacy" && <><div className="seller-page-heading"><div><div className="seller-eyebrow">CATALOGUE MANAGEMENT</div><h1>Inventory</h1><p>Keep your product availability and pricing up to date.</p></div><div className="seller-heading-actions"><button className="seller-secondary" onClick={load}>↻ <span>Refresh</span></button>{(data?.member_role === "manager" || data?.member_role === "admin") && <button className="seller-primary" onClick={() => setAdding(true)}>＋ Add product</button>}</div></div><section className="seller-panel"><div className="seller-order-tools"><div><h2 className="seller-inline-title">{products.length} products</h2><p>Changes update your live catalogue.</p></div><label className="seller-search"><span>⌕</span><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Find a product"/></label></div><div className="seller-table-wrap"><table className="seller-table"><thead><tr><th>PRODUCT</th><th>PRICE</th><th>STOCK</th><th>AVAILABILITY</th><th/></tr></thead><tbody>{products.filter((item) => item.name.toLowerCase().includes(search.toLowerCase())).map((item) => <tr key={item.id}><td><b>{item.name}</b><small>{item.sku || item.category || "Pharmacy product"}</small></td><td>{money(item.price_kes)}</td><td>{item.stock_quantity} units</td><td><span className={`seller-pill ${item.is_active && Number(item.stock_quantity) > 0 ? "good" : "muted"}`}>{item.is_active && Number(item.stock_quantity) > 0 ? "Available" : "Unavailable"}</span></td><td><button className="seller-row-action" onClick={() => setEditing({ ...item })}>Edit</button></td></tr>)}</tbody></table></div>{!products.length && <EmptyRows title="No products yet" text="Your pharmacy catalogue will appear here."/>}</section></>}
      {tab === "Store details" && <><div className="seller-page-heading"><div><div className="seller-eyebrow">PHARMACY PROFILE</div><h1>Store details</h1><p>Information customers use to find and contact your pharmacy.</p></div></div><form className="seller-panel seller-details-card" onSubmit={saveStore}><h2>{pharmacy?.name}</h2><p>Keep customer contact and location information current.</p>{[["Phone", "phone", "tel"], ["Email", "email", "email"], ["Address", "address", "text"], ["Area", "area", "text"]].map(([label, field, type]) => <label className="seller-store-field" key={field}><span>{label}</span><input type={type} value={storeForm[field]} disabled={data?.member_role !== "manager" && data?.member_role !== "admin"} onChange={(event) => setStoreForm({ ...storeForm, [field]: event.target.value })} placeholder={`Add ${label.toLowerCase()}`}/></label>)}<div className="seller-details-footer">Team role <span>{data?.member_role || "Seller"}</span></div>{(data?.member_role === "manager" || data?.member_role === "admin") && <button className="seller-primary seller-store-save" disabled={saving}>{saving ? "Saving…" : "Save store details"}</button>}</form></>}
      </>}
      </div>
    </main>
    {selected && <div className="seller-modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && setSelected(null)}><section className="seller-order-drawer"><div className="seller-drawer-head"><div><div className="seller-eyebrow">ORDER DETAILS</div><h2>{selected.order_number}</h2></div><button onClick={() => setSelected(null)}>×</button></div><div className="seller-drawer-status"><span className={`seller-pill ${selected.status === "awaiting_pharmacy_confirmation" ? "amber" : "good"}`}>{statusName(selected.status)}</span><small>{date(selected.created_at)}</small></div><div className="seller-drawer-section"><h3>Customer</h3><b>{selected.patient_name || "Customer"}</b><a href={`tel:${selected.contact_phone}`}>{selected.contact_phone || "No phone number"}</a>{selected.patient_relationship && <small>Ordering for: {selected.patient_relationship}</small>}</div><div className="seller-drawer-section"><h3>Fulfilment</h3><b>{selected.fulfilment === "pickup" ? "Customer pickup" : "Delivery"}</b>{selected.delivery_address && <p>{selected.delivery_address}</p>}{selected.customer_note && <p className="seller-customer-note">“{selected.customer_note}”</p>}</div><div className="seller-drawer-section"><h3>Payment</h3><b>{selected.payment ? `${selected.payment.provider === "daraja" ? "M-Pesa" : selected.payment.provider} ? ${statusName(selected.payment.status)}` : "No payment record"}</b>{selected.payment?.mpesa_receipt_number && <small>Receipt: {selected.payment.mpesa_receipt_number}</small>}</div><div className="seller-drawer-section"><h3>Internal notes</h3><textarea className="seller-internal-note" maxLength="1000" value={selected.pharmacy_note || ""} onChange={(event) => setSelected({ ...selected, pharmacy_note: event.target.value })} placeholder="Add a note for your pharmacy team"/><button className="seller-secondary seller-note-save" disabled={saving} onClick={() => saveOrderNote(selected)}>{saving ? "Saving?" : "Save internal note"}</button></div><div className="seller-drawer-section"><h3>Order timeline</h3>{(selected.timeline || []).length ? selected.timeline.map((event) => <div className="seller-timeline-row" key={event.id}><i/><span><b>{statusName(event.to_status)}</b><small>{date(event.created_at)}{event.note ? ` ? ${event.note}` : ""}</small></span></div>) : <small>No status history recorded yet.</small>}</div><div className="seller-drawer-section"><h3>Items &amp; quote</h3>{(selected.order_items || []).map((item) => <div className="seller-line-item" key={item.id}><span>{item.quantity} × {item.product_name}{selected.status === "awaiting_pharmacy_confirmation" && <input aria-label={`Unit price for ${item.product_name}`} className="seller-quote-input" min="0" step="0.01" type="number" value={item.unit_price_kes ?? ""} onChange={(event) => setSelected({ ...selected, order_items: selected.order_items.map((row) => row.id === item.id ? { ...row, unit_price_kes: event.target.value, line_total_kes: Number(event.target.value || 0) * row.quantity } : row) })}/>}</span><b>{money(item.line_total_kes)}</b></div>)}{selected.status === "awaiting_pharmacy_confirmation" && <label className="seller-fee-input">Delivery fee (KES)<input min="0" step="1" type="number" value={selected.delivery_fee_kes ?? 0} onChange={(event) => setSelected({ ...selected, delivery_fee_kes: Number(event.target.value) })}/></label>}<div className="seller-total"><span>Order total</span><b>{money((selected.order_items || []).reduce((sum, item) => sum + Number(item.unit_price_kes || 0) * Number(item.quantity), 0) + Number(selected.delivery_fee_kes || 0))}</b></div></div>{selected.status === "awaiting_pharmacy_confirmation" && <div className="seller-drawer-actions"><button className="seller-reject" disabled={saving} onClick={() => updateOrder(selected, "reject")}>Decline</button><button className="seller-primary" disabled={saving} onClick={() => updateOrder(selected, "confirm")}>Send quote &amp; confirm</button></div>}<button className="seller-secondary seller-print-invoice" onClick={() => window.print()}>Print invoice</button>{nextSteps[selected.status] && <button className="seller-primary seller-next-step" disabled={saving} onClick={() => updateOrder(selected, selected.status === "preparing" ? (selected.fulfilment === "pickup" ? "ready_for_pickup" : "out_for_delivery") : nextSteps[selected.status][0])}>{selected.status === "preparing" && selected.fulfilment === "delivery" ? "Mark out for delivery" : nextSteps[selected.status][1]}</button>}</section></div>}
    {editing && <div className="seller-modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && setEditing(null)}><form className="seller-edit-modal" onSubmit={saveChanges}><div className="seller-drawer-head"><div><div className="seller-eyebrow">PRODUCT DETAILS</div><h2>Edit product</h2></div><button type="button" onClick={() => setEditing(null)}>×</button></div><label>Product name<input disabled={data?.member_role !== "manager" && data?.member_role !== "admin"} value={editing.name || ""} onChange={(event) => setEditing({ ...editing, name: event.target.value })}/></label><label>Description<input disabled={data?.member_role !== "manager" && data?.member_role !== "admin"} value={editing.description || ""} onChange={(event) => setEditing({ ...editing, description: event.target.value })}/></label><label>Category<input disabled={data?.member_role !== "manager" && data?.member_role !== "admin"} value={editing.category || ""} onChange={(event) => setEditing({ ...editing, category: event.target.value })}/></label><label>SKU<input disabled={data?.member_role !== "manager" && data?.member_role !== "admin"} value={editing.sku || ""} onChange={(event) => setEditing({ ...editing, sku: event.target.value })}/></label><label>Price (KES)<input min="0" step="0.01" type="number" disabled={data?.member_role !== "manager" && data?.member_role !== "admin"} value={editing.price_kes ?? 0} onChange={(event) => setEditing({ ...editing, price_kes: event.target.value })}/></label><label>Units in stock<input min="0" step="1" type="number" value={editing.stock_quantity ?? 0} onChange={(event) => setEditing({ ...editing, stock_quantity: event.target.value })}/></label><label>Stock verification<select value={editing.stock_status} onChange={(event) => setEditing({ ...editing, stock_status: event.target.value })}><option value="unverified">Not verified</option><option value="pharmacy_confirmed">Pharmacy confirmed</option><option value="out_of_stock">Out of stock</option><option value="live">Live</option></select></label><label className="seller-toggle"><input type="checkbox" disabled={data?.member_role !== "manager" && data?.member_role !== "admin"} checked={editing.is_active} onChange={(event) => setEditing({ ...editing, is_active: event.target.checked })}/> Available in customer catalogue</label><div className="seller-drawer-actions"><button type="button" className="seller-reject" onClick={() => setEditing(null)}>Cancel</button><button className="seller-primary" disabled={saving}>{saving ? "Saving…" : "Save changes"}</button></div></form></div>}
    {adding && <div className="seller-modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && setAdding(false)}><form className="seller-edit-modal seller-add-modal" onSubmit={createProduct}><div className="seller-drawer-head"><div><div className="seller-eyebrow">PHARMACY CATALOGUE</div><h2>Add product</h2></div><button type="button" onClick={() => setAdding(false)}>×</button></div><label>Search registered medicine<input required value={medicineQuery} onChange={(event) => { setMedicineQuery(event.target.value); setSelectedMedicine(null); }} placeholder="Product name or PPB registration"/></label><div className="seller-registry-results">{medicineResults.slice(0, 6).map((result) => <button type="button" key={result.id} className={selectedMedicine?.id === result.id ? "selected" : ""} onClick={() => { setSelectedMedicine(result); setNewProduct({ ...newProduct, sku: result.registration_number || "" }); }}><b>{result.product_name}</b><small>{result.registration_number} · {result.dosage_form || "Registered medicine"}</small></button>)}{medicineQuery.trim().length >= 2 && !medicineResults.length && <small>No matching medicines found in the register.</small>}</div>{selectedMedicine && <div className="seller-selected-registry"><b>{selectedMedicine.product_name}</b><small>PPB reference: {selectedMedicine.registration_number}</small></div>}{selectedMedicine && <><label>SKU<input required value={newProduct.sku} onChange={(event) => setNewProduct({ ...newProduct, sku: event.target.value })}/></label><div className="seller-two-fields"><label>Price (KES)<input required min="0.01" step="0.01" type="number" value={newProduct.price_kes} onChange={(event) => setNewProduct({ ...newProduct, price_kes: event.target.value })}/></label><label>Stock units<input required min="0" step="1" type="number" value={newProduct.stock_quantity} onChange={(event) => setNewProduct({ ...newProduct, stock_quantity: event.target.value })}/></label></div><label>Category<input value={newProduct.category} onChange={(event) => setNewProduct({ ...newProduct, category: event.target.value })}/></label><label>Description<input maxLength="1000" value={newProduct.description} onChange={(event) => setNewProduct({ ...newProduct, description: event.target.value })} placeholder="Strength, dosage form, or product details"/></label><label className="seller-toggle"><input type="checkbox" checked={newProduct.requires_prescription} onChange={(event) => setNewProduct({ ...newProduct, requires_prescription: event.target.checked })}/> Prescription required</label><div className="seller-drawer-actions"><button type="button" className="seller-reject" onClick={() => setAdding(false)}>Cancel</button><button className="seller-primary" disabled={saving}>{saving ? "Adding…" : "Add to catalogue"}</button></div></>}</form></div>}
  </div>;
}

function Stat({ label, value, hint, icon, tone = "" }) { return <article className="seller-stat"><div className={`seller-stat-icon ${tone}`}>{icon}</div><div className="seller-stat-label">{label}</div><strong>{value}</strong><small>{hint}</small></article>; }
function EmptyRows({ title, text }) { return <div className="seller-empty-rows"><span>◌</span><b>{title}</b><p>{text}</p></div>; }
function OrdersTable({ rows, onSelect, showCustomer = false }) { return <div className="seller-table-wrap"><table className="seller-table"><thead><tr><th>ORDER</th>{showCustomer && <th>CUSTOMER</th>}<th>FULFILMENT</th><th>DATE</th><th>TOTAL</th><th>STATUS</th></tr></thead><tbody>{rows.map((order) => <tr className="seller-order-row" key={order.id} onClick={() => onSelect(order)}><td><b>{order.order_number}</b><small>{(order.order_items || []).length} item{(order.order_items || []).length === 1 ? "" : "s"}</small></td>{showCustomer && <td>{order.patient_name || "Customer"}<small>{order.contact_phone}</small></td>}<td>{order.fulfilment === "pickup" ? "Pickup" : "Delivery"}</td><td>{date(order.created_at)}</td><td><b>{money(order.total_kes)}</b></td><td><span className={`seller-pill ${order.status === "awaiting_pharmacy_confirmation" ? "amber" : order.status === "rejected" || order.status === "cancelled" ? "muted" : "good"}`}>{statusName(order.status)}</span></td></tr>)}</tbody></table></div>; }
