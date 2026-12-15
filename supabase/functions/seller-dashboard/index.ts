import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
const transitions: Record<string, string[]> = {
  paid: ["preparing"], preparing: ["ready_for_pickup", "out_for_delivery"],
  ready_for_pickup: ["completed"], out_for_delivery: ["completed"],
};

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (request.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const authorization = request.headers.get("Authorization");
  const url = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!authorization || !url || !anonKey || !serviceKey) return json({ error: "Sign in to continue." }, 401);

  const authClient = createClient(url, anonKey, { global: { headers: { Authorization: authorization } }, auth: { persistSession: false, autoRefreshToken: false } });
  const { data: { user }, error: authError } = await authClient.auth.getUser();
  if (authError || !user) return json({ error: "Your session has expired. Sign in again." }, 401);
  const db = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });

  try {
    const body = await request.json();
    const { data: profile } = await db.from("profiles").select("role").eq("id", user.id).maybeSingle();
    const isAdmin = profile?.role === "admin";
    const { data: memberships, error: memberError } = await db.from("pharmacy_members").select("pharmacy_id,member_role,pharmacies(id,name,phone,email,address,area,is_active)").eq("user_id", user.id);
    if (memberError) throw memberError;
    const member = memberships?.[0];
    const requestedPharmacyId = body.pharmacy_id;
    let pharmacyId = member?.pharmacy_id;
    let pharmacy = member?.pharmacies;
    let memberRole = member?.member_role || "staff";
    if (isAdmin && !pharmacyId) {
      const query = db.from("pharmacies").select("id,name,phone,email,address,area,is_active").order("name").limit(1);
      const { data: first } = await query.maybeSingle();
      pharmacy = first; pharmacyId = first?.id; memberRole = "admin";
    }
    if (requestedPharmacyId) {
      if (!isAdmin && !memberships?.some((item) => item.pharmacy_id === requestedPharmacyId)) return json({ error: "You do not have access to that pharmacy." }, 403);
      pharmacyId = requestedPharmacyId;
      if (isAdmin) {
        const { data: selected } = await db.from("pharmacies").select("id,name,phone,email,address,area,is_active").eq("id", pharmacyId).maybeSingle();
        pharmacy = selected; memberRole = "admin";
      } else {
        const match = memberships?.find((item) => item.pharmacy_id === pharmacyId);
        pharmacy = match?.pharmacies; memberRole = match?.member_role || "staff";
      }
    }

    if (body.action === "load") {
      if (!pharmacyId || !pharmacy) return json({ has_access: false, pharmacies: [], products: [], orders: [] });
      const [productResult, orderResult] = await Promise.all([
        db.from("products").select("id,pharmacy_id,name,description,category,sku,price_kes,stock_quantity,stock_status,requires_prescription,is_active,medicine_registry_id,updated_at").eq("pharmacy_id", pharmacyId).order("name").limit(500),
        db.from("orders").select("id,order_number,pharmacy_id,patient_name,patient_relationship,contact_phone,fulfilment,delivery_address,customer_note,status,currency,subtotal_kes,delivery_fee_kes,total_kes,pharmacy_note,confirmed_at,created_at,updated_at,order_items(id,product_id,product_name,quantity,unit_price_kes,line_total_kes)").eq("pharmacy_id", pharmacyId).order("created_at", { ascending: false }).limit(100),
      ]);
      if (productResult.error) throw productResult.error;
      if (orderResult.error) throw orderResult.error;
      const orderIds = (orderResult.data || []).map((order) => order.id);
      const registryIds = [...new Set((productResult.data || []).map((item) => item.medicine_registry_id).filter(Boolean))];
      const [paymentResult, eventResult, registryResult] = await Promise.all([
        orderIds.length ? db.from("payments").select("id,order_id,provider,status,amount_kes,phone,mpesa_receipt_number,created_at,updated_at").in("order_id", orderIds).order("created_at", { ascending: false }) : Promise.resolve({ data: [], error: null }),
        orderIds.length ? db.from("order_status_events").select("id,order_id,from_status,to_status,note,created_at").in("order_id", orderIds).order("created_at", { ascending: true }) : Promise.resolve({ data: [], error: null }),
        registryIds.length ? db.from("medicine_registry").select("id,registration_number,regulatory_status,register_view,expires_at,source_snapshot_at,source_url").in("id", registryIds) : Promise.resolve({ data: [], error: null }),
      ]);
      if (paymentResult.error) throw paymentResult.error;
      if (eventResult.error) throw eventResult.error;
      if (registryResult.error) throw registryResult.error;
      const payments = paymentResult.data || [];
      const eventsByOrder = new Map<string, unknown[]>();
      for (const event of eventResult.data || []) eventsByOrder.set(event.order_id, [...(eventsByOrder.get(event.order_id) || []), event]);
      const paymentByOrder = new Map<string, unknown>();
      for (const payment of payments) if (!paymentByOrder.has(payment.order_id)) paymentByOrder.set(payment.order_id, payment);
      const registryById = new Map((registryResult.data || []).map((row) => [row.id, row]));
      const products = (productResult.data || []).map((item) => ({ ...item, registry: registryById.get(item.medicine_registry_id) || null }));
      const orders = (orderResult.data || []).map((order) => ({ ...order, payment: paymentByOrder.get(order.id) || null, timeline: eventsByOrder.get(order.id) || [] }));
      return json({ has_access: true, pharmacy, member_role: memberRole, pharmacies: memberships?.map((item) => item.pharmacies) || [], products, orders, payments });
    }

    if (!pharmacyId || !pharmacy) return json({ error: "Your account is not assigned to a pharmacy." }, 403);
    if (body.action === "update-pharmacy") {
      if (memberRole !== "manager" && !isAdmin) return json({ error: "A pharmacy manager must update store details." }, 403);
      const email = typeof body.email === "string" ? body.email.trim().slice(0, 254) : "";
      const phone = typeof body.phone === "string" ? body.phone.trim().slice(0, 40) : "";
      const address = typeof body.address === "string" ? body.address.trim().slice(0, 240) : "";
      const area = typeof body.area === "string" ? body.area.trim().slice(0, 100) : "";
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ error: "Enter a valid store email address." }, 400);
      const { error: updateError } = await db.from("pharmacies").update({ email: email || null, phone: phone || null, address: address || null, area: area || null }).eq("id", pharmacyId);
      if (updateError) throw updateError;
      return json({ success: true });
    }
    if (body.action === "create-product") {
      if (memberRole !== "manager" && !isAdmin) return json({ error: "A pharmacy manager must add catalogue products." }, 403);
      const registryId = typeof body.medicine_registry_id === "string" ? body.medicine_registry_id : "";
      const sku = typeof body.sku === "string" ? body.sku.trim().slice(0, 100) : "";
      const price = Number(body.price_kes);
      const quantity = Number(body.stock_quantity);
      if (!registryId || !sku || !Number.isFinite(price) || price <= 0 || !Number.isInteger(quantity) || quantity < 0) return json({ error: "Choose a registered medicine and provide a valid SKU, price, and stock count." }, 400);
      const { data: medicine, error: medicineError } = await db.from("medicine_registry").select("id,product_name,registration_number,active_ingredients,dosage_form,strength,regulatory_status").eq("id", registryId).maybeSingle();
      if (medicineError) throw medicineError;
      if (!medicine) return json({ error: "That medicine could not be found in the public register." }, 404);
      const { data: created, error: createError } = await db.from("products").insert({
        pharmacy_id: pharmacyId, medicine_registry_id: medicine.id, name: medicine.product_name,
        description: typeof body.description === "string" && body.description.trim() ? body.description.trim().slice(0, 1000) : [medicine.strength, medicine.dosage_form, medicine.active_ingredients?.join(", ")].filter(Boolean).join(" · ") || null,
        category: typeof body.category === "string" ? body.category.trim().slice(0, 60) || "Medicine" : "Medicine",
        sku, price_kes: price, stock_quantity: quantity,
        stock_status: quantity > 0 ? "pharmacy_confirmed" : "out_of_stock",
        requires_prescription: body.requires_prescription === true, is_active: true,
      }).select("id").single();
      if (createError) throw createError;
      return json({ success: true, product_id: created.id });
    }
    if (body.action === "update-product") {
      if (typeof body.product_id !== "string") return json({ error: "Product is required." }, 400);
      const { data: product, error: productError } = await db.from("products").select("id,pharmacy_id").eq("id", body.product_id).eq("pharmacy_id", pharmacyId).maybeSingle();
      if (productError) throw productError;
      if (!product) return json({ error: "Product not found for this pharmacy." }, 404);
      const updates: Record<string, unknown> = {};
      if (Number.isInteger(Number(body.stock_quantity)) && Number(body.stock_quantity) >= 0) updates.stock_quantity = Number(body.stock_quantity);
      if (["unverified", "pharmacy_confirmed", "out_of_stock", "live"].includes(body.stock_status)) updates.stock_status = body.stock_status;
      if (memberRole === "manager" || isAdmin) {
        if (Number.isFinite(Number(body.price_kes)) && Number(body.price_kes) >= 0) updates.price_kes = Number(body.price_kes);
        if (typeof body.is_active === "boolean") updates.is_active = body.is_active;
        if (typeof body.name === "string" && body.name.trim()) updates.name = body.name.trim().slice(0, 180);
        if (typeof body.description === "string") updates.description = body.description.trim().slice(0, 1000) || null;
        if (typeof body.category === "string") updates.category = body.category.trim().slice(0, 60) || null;
        if (typeof body.sku === "string" && body.sku.trim()) updates.sku = body.sku.trim().slice(0, 100);
      }
      if (!Object.keys(updates).length) return json({ error: "No valid product changes were provided." }, 400);
      updates.updated_at = new Date().toISOString();
      const { error: updateError } = await db.from("products").update(updates).eq("id", product.id).eq("pharmacy_id", pharmacyId);
      if (updateError) throw updateError;
      return json({ success: true });
    }

    if (body.action === "save-order-note") {
      if (typeof body.order_id !== "string" || typeof body.note !== "string") return json({ error: "Order and note are required." }, 400);
      const note = body.note.trim().slice(0, 1000);
      const { data: updated, error: noteError } = await db.from("orders").update({ pharmacy_note: note || null, updated_at: new Date().toISOString() }).eq("id", body.order_id).eq("pharmacy_id", pharmacyId).select("id").maybeSingle();
      if (noteError) throw noteError;
      if (!updated) return json({ error: "Order not found for this pharmacy." }, 404);
      return json({ success: true });
    }

    if (body.action === "advance-order") {
      if (typeof body.order_id !== "string" || typeof body.status !== "string") return json({ error: "Order and next status are required." }, 400);
      const { data: order, error: orderError } = await db.from("orders").select("id,pharmacy_id,status,fulfilment").eq("id", body.order_id).eq("pharmacy_id", pharmacyId).maybeSingle();
      if (orderError) throw orderError;
      if (!order) return json({ error: "Order not found for this pharmacy." }, 404);
      if (!transitions[order.status]?.includes(body.status)) return json({ error: "That order status change is not allowed." }, 409);
      if (body.status === "ready_for_pickup" && order.fulfilment !== "pickup") return json({ error: "Delivery orders should be marked out for delivery." }, 409);
      if (body.status === "out_for_delivery" && order.fulfilment !== "delivery") return json({ error: "Pickup orders should be marked ready for pickup." }, 409);
      const { data: updated, error: updateError } = await db.from("orders").update({ status: body.status, updated_at: new Date().toISOString() }).eq("id", order.id).eq("pharmacy_id", pharmacyId).eq("status", order.status).select("id").maybeSingle();
      if (updateError) throw updateError;
      if (!updated) return json({ error: "Order changed while you were viewing it. Refresh and try again." }, 409);
      const { error: eventError } = await db.from("order_status_events").insert({ order_id: order.id, actor_id: user.id, from_status: order.status, to_status: body.status, note: null });
      if (eventError) throw eventError;
      return json({ success: true });
    }

    return json({ error: "Unsupported action." }, 400);
  } catch (error) {
    console.error("seller-dashboard error", error);
    return json({ error: "The request could not be completed. Please try again." }, 500);
  }
});
