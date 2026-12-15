import { useMemo, useState } from "react";

const money = (value) => `KES ${Number(value || 0).toLocaleString("en-KE")}`;
const dayKey = (date) => new Date(date).toLocaleDateString("en-CA");
const completedStatuses = new Set(["paid", "preparing", "ready_for_pickup", "out_for_delivery", "completed"]);
const prettyStatus = (status = "") => status.replaceAll("_", " ");

export function SellerHome({ data, canManage, onRefresh, onNavigate, onAddProduct, onSelectOrder }) {
  const orders = data.orders || [];
  const products = data.products || [];
  const today = new Date();
  const start = new Date(today); start.setDate(start.getDate() - 6); start.setHours(0, 0, 0, 0);
  const salesOrders = orders.filter((order) => completedStatuses.has(order.status));
  const sales30 = salesOrders.filter((order) => Date.now() - new Date(order.created_at).getTime() <= 30 * 86400000);
  const lowStock = products.filter((product) => product.is_active && Number(product.stock_quantity) <= 5);
  const pending = orders.filter((order) => order.status === "awaiting_pharmacy_confirmation");
  const salesByDay = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(start); date.setDate(start.getDate() + index);
    const key = dayKey(date);
    return { label: date.toLocaleDateString("en-KE", { weekday: "short" }), amount: salesOrders.filter((order) => dayKey(order.created_at) === key).reduce((sum, order) => sum + Number(order.total_kes || 0), 0) };
  });
  const bestSellers = new Map();
  for (const order of salesOrders) for (const item of order.order_items || []) {
    const current = bestSellers.get(item.product_name) || { name: item.product_name, quantity: 0, revenue: 0 };
    current.quantity += Number(item.quantity || 0); current.revenue += Number(item.line_total_kes || 0); bestSellers.set(item.product_name, current);
  }
  const leaders = [...bestSellers.values()].sort((a, b) => b.quantity - a.quantity).slice(0, 4);
  const statusGroups = [
    ["Needs review", "awaiting_pharmacy_confirmation", "amber"], ["Awaiting payment", "awaiting_payment", "blue"],
    ["Preparing", "preparing", "violet"], ["Ready / on route", ["ready_for_pickup", "out_for_delivery"], "green"], ["Completed", "completed", "slate"],
  ].map(([label, statuses, tone]) => ({ label, tone, count: orders.filter((order) => Array.isArray(statuses) ? statuses.includes(order.status) : order.status === statuses).length }));
  const maxSales = Math.max(1, ...salesByDay.map((item) => item.amount));
  return <>
    <div className="seller-page-heading"><div><div className="seller-eyebrow">PHARMACY COMMAND CENTRE</div><h1>Good {today.getHours() < 12 ? "morning" : "afternoon"}, <em>{data.pharmacy?.name || "team"}.</em></h1><p>A clear view of today’s orders, catalogue and stock.</p></div><button className="seller-secondary" onClick={onRefresh}>↻ <span>Refresh</span></button></div>
    <div className="seller-stat-grid seller-stat-grid-five">
      <Metric label="Sales · 30 days" value={money(sales30.reduce((sum, order) => sum + Number(order.total_kes || 0), 0))} hint={`${sales30.length} paid or fulfilled orders`} icon="↗" tone="green"/>
      <Metric label="Pending orders" value={pending.length} hint="Need pharmacy review" icon="◷" tone="amber" onClick={() => onNavigate("Orders")}/>
      <Metric label="Low stock items" value={lowStock.length} hint="5 units or fewer" icon="▥" tone="blue" onClick={() => onNavigate("Inventory")}/>
      <Metric label="Expiring medicines" value="—" hint="Expiry dates aren’t tracked yet" icon="◷" tone="amber"/>
      <Metric label="Payout balance" value="Not set up" hint="Settlement integration pending" icon="◇" tone="violet"/>
    </div>
    <div className="seller-chart-grid">
      <section className="seller-panel seller-chart-card"><div className="seller-panel-heading"><div><h2>Sales trend</h2><p>Paid and fulfilled orders · last 7 days</p></div><span className="seller-chart-period">7 days</span></div>
        {salesOrders.length ? <div className="seller-sales-chart" role="img" aria-label={`Sales trend for the last seven days. ${salesByDay.map((item) => `${item.label}: ${money(item.amount)}`).join("; ")}`}><div className="seller-chart-y"><span>{money(maxSales)}</span><span>{money(maxSales / 2)}</span><span>KES 0</span></div><div className="seller-chart-columns">{salesByDay.map((item) => <div className="seller-chart-column" key={item.label}><div className="seller-chart-bar-wrap"><i className={item.amount ? "has-value" : ""} style={{ height: `${Math.max(3, item.amount / maxSales * 100)}%` }} title={`${item.label}: ${money(item.amount)}`}/></div><small>{item.label}</small></div>)}</div></div> : <EmptyChart text="Sales will appear here after the first order is paid."/>}
      </section>
      <section className="seller-panel seller-chart-card"><div className="seller-panel-heading"><div><h2>Order status</h2><p>Current order queue</p></div></div>{orders.length ? <div className="seller-status-chart" role="img" aria-label={statusGroups.map((item) => `${item.label}: ${item.count}`).join("; ")}>{statusGroups.map((item) => <div className="seller-status-row" key={item.label}><span className={`seller-status-dot ${item.tone}`}/><span>{item.label}</span><div className="seller-status-track"><i className={item.tone} style={{ width: `${Math.max(0, item.count / orders.length * 100)}%` }}/></div><b>{item.count}</b></div>)}</div> : <EmptyChart text="New order requests will be summarized here."/>}</section>
    </div>
    <div className="seller-overview-grid seller-home-lower"><section className="seller-panel"><div className="seller-panel-heading"><div><h2>Recent orders</h2><p>Latest customer activity</p></div><button className="seller-text-button" onClick={() => onNavigate("Orders")}>View orders →</button></div>{orders.length ? <div className="seller-compact-orders">{orders.slice(0, 5).map((order) => <button className="seller-compact-order" key={order.id} onClick={() => onSelectOrder(order)}><span><b>{order.order_number}</b><small>{order.patient_name || "Customer"} · {order.order_items?.length || 0} items</small></span><strong>{money(order.total_kes)}</strong><span className={`seller-pill ${order.status === "awaiting_pharmacy_confirmation" ? "amber" : "good"}`}>{prettyStatus(order.status)}</span></button>)}</div> : <EmptyRows title="No orders yet" text="Customer requests will appear here when they arrive."/>}</section>
      <section className="seller-panel"><div className="seller-panel-heading"><div><h2>Best sellers</h2><p>By quantity · paid and fulfilled orders</p></div></div>{leaders.length ? leaders.map((item, index) => <div className="seller-best-seller" key={item.name}><span>{String(index + 1).padStart(2, "0")}</span><b>{item.name}</b><small>{item.quantity} sold</small></div>) : <EmptyRows title="Sales data will build here" text="Product rankings appear after completed sales."/>}</section></div>
    <section className="seller-quick-actions"><div><div className="seller-eyebrow">QUICK ACTIONS</div><h2>Keep the day moving</h2></div><button className="seller-primary" onClick={onAddProduct}>＋ Add product</button><button className="seller-secondary" onClick={() => onNavigate("Inventory")}>＋ Restock inventory</button><button className="seller-secondary" onClick={() => onNavigate("Messages")}>Respond to messages <span>→</span></button></section>
  </>;
}

export function ProductsPage({ products, search, setSearch, onAdd, onEdit, onDuplicate, canManage }) {
  const [filter, setFilter] = useState("All products"); const [page, setPage] = useState(0); const pageSize = 8;
  const filtered = products.filter((product) => {
    const queryMatch = `${product.name} ${product.category || ""} ${product.sku || ""}`.toLowerCase().includes(search.toLowerCase());
    const filterMatch = filter === "All products" || (filter === "Available" ? product.is_active && ["pharmacy_confirmed", "live"].includes(product.stock_status) && product.stock_quantity > 0 : filter === "Needs attention" ? !product.is_active || !["pharmacy_confirmed", "live"].includes(product.stock_status) || Number(product.stock_quantity) <= 5 : filter === "Prescription" ? product.requires_prescription : true);
    return queryMatch && filterMatch;
  });
  const pageCount = Math.ceil(filtered.length / pageSize); const rows = filtered.slice(page * pageSize, (page + 1) * pageSize);
  return <><PageHeading kicker="CATALOGUE MANAGEMENT" title="Products" description="Manage the medicines customers can find in your pharmacy." action={<button className="seller-primary" onClick={onAdd}>＋ Add product</button>}/>
    <section className="seller-panel"><div className="seller-order-tools seller-product-tools"><div><h2 className="seller-inline-title">{products.length} products</h2><p>Products link to the PPB reference register.</p></div><div className="seller-filter-tabs">{["All products", "Available", "Needs attention", "Prescription"].map((item) => <button key={item} className={filter === item ? "active" : ""} onClick={() => { setFilter(item); setPage(0); }}>{item}</button>)}</div><label className="seller-search"><span>⌕</span><input value={search} onChange={(event) => { setSearch(event.target.value); setPage(0); }} placeholder="Search products"/></label></div>
      <div className="seller-table-wrap"><table className="seller-table"><thead><tr><th>PRODUCT</th><th>CATEGORY</th><th>PRICE</th><th>STOCK</th><th>STATUS</th><th>TYPE</th><th>ACTIONS</th></tr></thead><tbody>{rows.map((product) => <tr key={product.id}><td><div className="seller-product-cell"><span className="seller-product-image" aria-hidden="true">✚</span><span><b>{product.name}</b><small>{product.sku || "No SKU"}</small></span></div></td><td>{product.category || "Medicine"}</td><td>{money(product.price_kes)}</td><td>{product.stock_quantity} units</td><td><ProductStatus product={product}/></td><td>{product.requires_prescription ? "Prescription" : "OTC"}</td><td><div className="seller-row-actions"><button className="seller-row-action" onClick={() => onEdit(product)}>Edit</button><button className="seller-row-action subtle" onClick={() => onDuplicate(product)}>Duplicate</button></div></td></tr>)}</tbody></table></div>{!rows.length && <EmptyRows title="No products match" text="Adjust your search or add a medicine from the PPB register."/>}
      <Pagination page={page} pageCount={pageCount} total={filtered.length} pageSize={pageSize} onChange={setPage}/>
      <div className="seller-product-tools-note"><span>CSV bulk upload</span><b>Not connected</b><small>Bulk imports need validation against each product’s PPB reference and SKU before they can safely update the live catalogue.</small></div>
    </section></>;
}

export function InventoryPage({ products, search, setSearch, onEdit }) {
  const [filter, setFilter] = useState("All stock"); const [page, setPage] = useState(0); const pageSize = 10;
  const attention = products.filter((item) => item.is_active && Number(item.stock_quantity) <= 5);
  const filtered = products.filter((item) => {
    const textMatch = `${item.name} ${item.sku || ""}`.toLowerCase().includes(search.toLowerCase());
    const statusMatch = filter === "All stock" || (filter === "Low stock" ? item.is_active && Number(item.stock_quantity) > 0 && Number(item.stock_quantity) <= 5 : filter === "Out of stock" ? Number(item.stock_quantity) === 0 : filter === "Unverified" ? item.stock_status === "unverified" : item.stock_status === "pharmacy_confirmed" || item.stock_status === "live");
    return textMatch && statusMatch;
  });
  const pageCount = Math.ceil(filtered.length / pageSize); const rows = filtered.slice(page * pageSize, (page + 1) * pageSize);
  return <><PageHeading kicker="STOCK CONTROL" title="Inventory" description="Track quantities and verification status across your catalogue." action={<button className="seller-secondary" onClick={() => downloadCsv(products)}>Export inventory ↓</button>}/>
    <div className="seller-inventory-alerts"><AlertCard count={attention.length} label="Low stock" detail="5 units or fewer" tone="amber"/><AlertCard count={products.filter((item) => Number(item.stock_quantity) === 0).length} label="Out of stock" detail="Quantity is zero" tone="red"/><AlertCard count="—" label="Expiring soon" detail="Expiry tracking not set up" tone="blue"/></div>
    <section className="seller-panel"><div className="seller-order-tools"><div><h2 className="seller-inline-title">Stock ledger</h2><p>Batch and expiry dates are not stored in the current inventory schema.</p></div><label className="seller-search"><span>⌕</span><input value={search} onChange={(event) => { setSearch(event.target.value); setPage(0); }} placeholder="Find an item"/></label></div>
      <div className="seller-order-tools seller-stock-filter">{["All stock", "Low stock", "Out of stock", "Unverified", "Verified"].map((item) => <button className={`seller-chip ${filter === item ? "active" : ""}`} key={item} onClick={() => { setFilter(item); setPage(0); }}>{item}</button>)}</div>
      <div className="seller-table-wrap"><table className="seller-table"><thead><tr><th>PRODUCT</th><th>CURRENT STOCK</th><th>EXPIRY DATE</th><th>BATCH NUMBER</th><th>STATUS</th><th>ALERT</th><th>ACTION</th></tr></thead><tbody>{rows.map((item) => <tr key={item.id}><td><b>{item.name}</b><small>{item.sku || "No SKU"}</small></td><td><b>{item.stock_quantity}</b> units</td><td><span className="seller-not-tracked">Not tracked</span></td><td><span className="seller-not-tracked">Not tracked</span></td><td><ProductStatus product={item}/></td><td>{Number(item.stock_quantity) === 0 ? <span className="seller-pill muted">Out of stock</span> : Number(item.stock_quantity) <= 5 ? <span className="seller-pill amber">Restock soon</span> : <span className="seller-pill good">Healthy</span>}</td><td><button className="seller-row-action" onClick={() => onEdit(item)}>Update stock</button></td></tr>)}</tbody></table></div>
      {!rows.length && <EmptyRows title="No stock items match" text="Try another filter or search term."/>}<Pagination page={page} pageCount={pageCount} total={filtered.length} pageSize={pageSize} onChange={setPage}/>
    </section>
    <section className="seller-stock-note"><b>Batch and expiry tracking</b><p>The current product records don’t include batch numbers or expiry dates. Add those fields before relying on expiry alerts, batch recalls, or exportable batch reports.</p><button className="seller-text-button" onClick={() => setSearch("")}>Clear inventory search</button></section>
  </>;
}

export function PaymentsPage({ payments }) {
  const rows = payments || [];
  const paid = rows.filter((payment) => payment.status === "paid");
  const pending = rows.filter((payment) => ["pending", "initiated"].includes(payment.status));
  return <><PageHeading kicker="PAYMENTS & SETTLEMENT" title="Payments" description="Review recorded payment attempts and settlement readiness."/>
    <div className="seller-stat-grid seller-payment-stats"><Metric label="Paid transactions" value={money(paid.reduce((sum, item) => sum + Number(item.amount_kes || 0), 0))} hint={`${paid.length} confirmed payment${paid.length === 1 ? "" : "s"}`} icon="✓" tone="green"/><Metric label="Pending payment" value={money(pending.reduce((sum, item) => sum + Number(item.amount_kes || 0), 0))} hint={`${pending.length} pending or initiated`} icon="◷" tone="amber"/><Metric label="Available payout" value="Not available" hint="No payout schedule is connected" icon="◇" tone="violet"/></div>
    <div className="seller-setup-banner"><span className="seller-setup-icon">◇</span><div><b>Seller payouts are not configured</b><p>Payment records can be reviewed here. Payout balances, settlement dates, and downloadable statements require a settlement account and payout ledger, which aren’t connected yet.</p></div></div>
    <section className="seller-panel"><div className="seller-panel-heading"><div><h2>Transactions</h2><p>Payment activity recorded against your pharmacy’s orders.</p></div><button className="seller-secondary" disabled title="Statements are not available until payout reporting is connected">Download statement ↓</button></div>
      {rows.length ? <div className="seller-table-wrap"><table className="seller-table"><thead><tr><th>DATE</th><th>ORDER</th><th>PROVIDER</th><th>AMOUNT</th><th>STATUS</th><th>RECEIPT</th></tr></thead><tbody>{rows.map((payment) => <tr key={payment.id}><td>{new Date(payment.created_at).toLocaleDateString("en-KE", { day: "numeric", month: "short", year: "numeric" })}</td><td><b>{payment.order_number || "—"}</b></td><td>{payment.provider === "daraja" ? "M-Pesa · Daraja" : payment.provider}</td><td><b>{money(payment.amount_kes)}</b></td><td><span className={`seller-pill ${payment.status === "paid" ? "good" : payment.status === "failed" || payment.status === "reversed" ? "muted" : "amber"}`}>{prettyStatus(payment.status)}</span></td><td>{payment.mpesa_receipt_number || "—"}</td></tr>)}</tbody></table></div> : <EmptyRows title="No payment transactions yet" text="Payment entries will appear when customers complete checkout."/>}
    </section>
  </>;
}

export function MessagesPage() {
  return <><PageHeading kicker="CUSTOMER COMMUNICATION" title="Messages" description="Keep order conversations and customer questions in one place."/><section className="seller-empty-module"><div className="seller-module-icon">✉</div><h2>Messaging isn’t connected yet</h2><p>The current system has order notes but no conversation or attachment service. Customer messages and prescription files won’t appear here until a secure messaging backend is added.</p><div className="seller-module-facts"><span><b>Inbox</b><small>Not available</small></span><span><b>Unread indicators</b><small>Not available</small></span><span><b>Attachments</b><small>Secure storage not configured</small></span></div></section></>;
}

export function CompliancePage({ products }) {
  const linked = products.filter((item) => item.medicine_registry_id);
  const unlinked = products.length - linked.length;
  const statuses = new Map();
  for (const item of linked) { const status = item.registry?.regulatory_status || "unknown"; statuses.set(status, (statuses.get(status) || 0) + 1); }
  return <><PageHeading kicker="PHARMACY & PRODUCT COMPLIANCE" title="Compliance" description="Review catalogue links to the PPB reference register and outstanding setup."/>
    <div className="seller-compliance-grid"><section className="seller-panel seller-compliance-card"><div className="seller-panel-heading"><div><h2>Seller requirements</h2><p>Business documentation and pharmacist details</p></div><span className="seller-pill amber">Setup needed</span></div>{[["Business licence", "Document upload not configured"], ["Pharmacy board certificate", "Document upload not configured"], ["Responsible pharmacist", "Details not captured"], ["Store registration", "Managed by Press Care"]].map(([label, state]) => <div className="seller-compliance-row" key={label}><span className="seller-compliance-check">—</span><div><b>{label}</b><small>{state}</small></div><span className="seller-not-tracked">Not on file</span></div>)}</section>
      <section className="seller-panel seller-compliance-card"><div className="seller-panel-heading"><div><h2>Product compliance</h2><p>PPB reference coverage for your active catalogue</p></div></div><div className="seller-compliance-number"><strong>{linked.length}</strong><span>products linked to a PPB reference</span></div><div className="seller-compliance-row"><span className="seller-compliance-check good">✓</span><div><b>Linked to register</b><small>Regulatory snapshot status: {statuses.size ? [...statuses.entries()].map(([key, count]) => `${prettyStatus(key)} (${count})`).join(" · ") : "No linked products"}</small></div></div><div className="seller-compliance-row"><span className="seller-compliance-check amber">!</span><div><b>Not linked</b><small>Products requiring a register reference</small></div><span className="seller-pill amber">{unlinked}</span></div><div className="seller-compliance-disclaimer">PPB data is a reference snapshot, not a live approval or substitute for pharmacy verification. Check the source and expiry before dispensing.</div></section></div>
    <section className="seller-flagged-panel"><div><div className="seller-eyebrow">RESTRICTED MEDICINES &amp; FLAGGED ITEMS</div><h2>Manual review remains required</h2><p>The current product schema has a prescription flag but no pharmacist approval, restricted-sale, license-validation, or regulator-notice workflow. Prescription products must be reviewed by qualified pharmacy staff.</p></div><span className="seller-pill muted">Workflow not connected</span></section>
  </>;
}

export function SettingsPage({ pharmacy, memberRole, email, storeForm, setStoreForm, onSave, saving, theme, onThemeChange, onSignOut }) {
  const canEdit = memberRole === "manager" || memberRole === "admin";
  return <><PageHeading kicker="PHARMACY PROFILE & SECURITY" title="Settings" description="Manage store contact details and seller portal preferences."/>
    <div className="seller-settings-grid"><form className="seller-panel seller-details-card" onSubmit={onSave}><div className="seller-panel-heading seller-settings-heading"><div><h2>Store profile</h2><p>Contact and location information customers rely on.</p></div><span className="seller-pill good">{memberRole || "Seller"}</span></div><label className="seller-store-field"><span>Pharmacy name</span><input value={pharmacy?.name || ""} disabled/></label>{[["Phone", "phone", "tel"], ["Email", "email", "email"], ["Address", "address", "text"], ["Area", "area", "text"]].map(([label, field, type]) => <label className="seller-store-field" key={field}><span>{label}</span><input type={type} value={storeForm[field]} disabled={!canEdit} onChange={(event) => setStoreForm({ ...storeForm, [field]: event.target.value })} placeholder={`Add ${label.toLowerCase()}`}/></label>)}{canEdit && <button className="seller-primary seller-store-save" disabled={saving}>{saving ? "Saving…" : "Save store details"}</button>}</form>
      <div className="seller-settings-stack"><section className="seller-panel seller-settings-card"><div className="seller-panel-heading"><div><h2>Appearance</h2><p>Choose a comfortable workspace theme.</p></div></div><div className="seller-theme-options">{["light", "dark"].map((choice) => <button key={choice} onClick={() => onThemeChange(choice)} className={theme === choice ? "selected" : ""}><span className={`seller-theme-swatch ${choice}`}/><span>{choice === "light" ? "Light" : "Dark"}</span>{theme === choice && <b>✓</b>}</button>)}</div></section>
      <section className="seller-panel seller-settings-card"><div className="seller-panel-heading"><div><h2>Sign-in &amp; security</h2><p>Passwordless access managed through Supabase.</p></div></div><div className="seller-security-row"><span>Signed in as</span><b>{typeof window !== "undefined" ? email || "Your email account" : "Your email account"}</b></div><div className="seller-security-row"><span>Access role</span><b className="capitalize">{memberRole || "Seller"}</b></div><button className="seller-reject seller-signout" type="button" onClick={onSignOut}>Sign out</button></section>
      <section className="seller-panel seller-settings-card"><div className="seller-panel-heading"><div><h2>Store branding</h2><p>Logo and banner imagery</p></div></div><div className="seller-unavailable-inline"><span>Not configured</span><small>Image upload and storage are not connected to the pharmacy profile.</small></div></section></div></div>
  </>;
}

function PageHeading({ kicker, title, description, action }) { return <div className="seller-page-heading"><div><div className="seller-eyebrow">{kicker}</div><h1>{title}</h1><p>{description}</p></div>{action}</div>; }
function Metric({ label, value, hint, icon, tone = "", onClick }) { const Tag = onClick ? "button" : "article"; return <Tag className={`seller-stat ${onClick ? "clickable" : ""}`} onClick={onClick}><div className={`seller-stat-icon ${tone}`}>{icon}</div><div className="seller-stat-label">{label}</div><strong>{value}</strong><small>{hint}</small></Tag>; }
function ProductStatus({ product }) { const verified = product.is_active && ["pharmacy_confirmed", "live"].includes(product.stock_status) && Number(product.stock_quantity) > 0; const label = !product.is_active ? "Hidden" : Number(product.stock_quantity) === 0 || product.stock_status === "out_of_stock" ? "Out of stock" : product.stock_status === "unverified" ? "Verify stock" : "Available"; return <span className={`seller-pill ${verified ? "good" : label === "Verify stock" ? "amber" : "muted"}`}>{label}</span>; }
function EmptyRows({ title, text }) { return <div className="seller-empty-rows"><span>◌</span><b>{title}</b><p>{text}</p></div>; }
function EmptyChart({ text }) { return <div className="seller-empty-chart"><span>⌁</span><p>{text}</p></div>; }
function AlertCard({ count, label, detail, tone }) { return <article className={`seller-alert-card ${tone}`}><span className="seller-alert-icon">{tone === "red" ? "!" : tone === "amber" ? "◷" : "◉"}</span><div><strong>{count}</strong><b>{label}</b><small>{detail}</small></div></article>; }
function Pagination({ page, pageCount, total, pageSize, onChange }) { if (pageCount <= 1) return null; return <div className="seller-pagination"><small>Showing {page * pageSize + 1}–{Math.min(total, (page + 1) * pageSize)} of {total}</small><div><button className="seller-secondary" disabled={page === 0} onClick={() => onChange(page - 1)}>← Previous</button><span>{page + 1} / {pageCount}</span><button className="seller-secondary" disabled={page + 1 >= pageCount} onClick={() => onChange(page + 1)}>Next →</button></div></div>; }
function downloadCsv(products) { const rows = [["SKU", "Name", "Category", "Price KES", "Stock", "Status", "Prescription required"], ...products.map((item) => [item.sku || "", item.name, item.category || "", item.price_kes, item.stock_quantity, item.stock_status, item.requires_prescription ? "yes" : "no"])]; const csv = rows.map((row) => row.map((value) => `"${String(value ?? "").replaceAll('"', '""')}"`).join(",")).join("\r\n"); const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" })); const link = document.createElement("a"); link.href = url; link.download = "press-care-inventory.csv"; link.click(); URL.revokeObjectURL(url); }
