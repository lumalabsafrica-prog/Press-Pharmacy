import asyncio, csv, json, re
from urllib.parse import parse_qsl, unquote_plus
from datetime import datetime, timezone
from pathlib import Path
from playwright.async_api import async_playwright

REGISTERS = {
    "medicines_retained": "https://products.pharmacyboardkenya.org/ppb_admin/pages/public_view_retention_products.php",
    "medical_devices": "https://products.pharmacyboardkenya.org/ppb_admin/pages/public_view_md_retained.php",
}

async def table_data(page):
    return await page.evaluate("""() => {
      // PPB's live XCRUD result grid is table.xcrud-list. Do not select the
      // auxiliary/search tables that also exist in the page DOM.
      const tables = [...document.querySelectorAll('table.xcrud-list')];
      const t = tables.find(x => x.querySelectorAll('tbody tr').length) || tables[0];
      if (!t) return {headers: [], rows: []};
      const headers = [...t.querySelectorAll('thead tr:last-child th')].map(x => x.innerText.trim());
      const rows = [...t.querySelectorAll('tbody tr')].map(tr =>
        [...tr.querySelectorAll('td')].map(td => td.innerText.replace(/\\s+/g, ' ').trim())
      ).filter(r => r.length && r.some(Boolean));
      return {headers, rows};
    }""")

async def extract(page, name, url):
    response = await page.goto(url, wait_until="domcontentloaded", timeout=90000)
    await page.wait_for_load_state("networkidle", timeout=30000)
    await page.wait_for_timeout(1500)

    # Prefer the DataTables API: it exposes the true filtered/total counts and
    # can request every row instead of scraping only the first 10 visible rows.
    dt = await page.evaluate("""async () => {
      const $ = window.jQuery;
      if (!$ || !$.fn || !$.fn.dataTable) return {available:false};
      const tables = $.fn.dataTable.tables({ api:true });
      if (!tables || !tables.length) return {available:false};
      const api = tables[0];
      const info = api.page.info();
      const total = info.recordsDisplay;
      const all = api.page.len(-1);
      all.draw(false);
      await new Promise(resolve => setTimeout(resolve, 1200));
      const rows = all.rows({ search:'applied' }).data().toArray();
      return {available:true, total, recordsTotal:info.recordsTotal,
        rows: rows.map(row => Array.isArray(row) ? row.map(v => {
          const d = document.createElement('div'); d.innerHTML = String(v ?? '');
          return (d.textContent || '').replace(/\\s+/g,' ').trim();
        }) : Object.values(row).map(v => String(v ?? '').trim()))};
    }""")

    data = await table_data(page)
    headers = data["headers"]
    rows = dt.get("rows", []) if dt.get("available") else []
    expected = dt.get("total") if dt.get("available") else None
    if expected is None:
        expected = await page.evaluate("""() => {
          const texts = document.body.innerText;
          const m = texts.match(/Showing\\s+\\d+\\s+to\\s+\\d+\\s+of\\s+([\\d,]+)\\s+(?:entries|records|results)/i) ||
                    texts.match(/of\\s+([\\d,]+)\\s+(?:entries|records|results)/i);
          return m ? Number(m[1].replace(/,/g,'')) : null;
        }""")
        if expected is not None and expected <= 0:
            expected = None

    # PPB uses numbered pagination on retained medicines (286 pages) and a
    # page-size selector on medical devices (including an "All" option).
    if not dt.get("available"):
        # PPB exposes page-size controls as buttons, not select options.
        page_size_action = await page.evaluate("""() => {
          const els = [...document.querySelectorAll('button,a,[role="button"],input[type="button"],input[type="submit"]')];
          const all = els.find(el => (el.innerText || el.value || '').trim() === '1000') ||
                      els.find(el => (el.innerText || el.value || '').trim().toLowerCase() === 'all');
          if (!all) return null;
          const html = all.outerHTML;
          all.click();
          return html;
        }""")
        if page_size_action:
            print("PPB_PAGE_SIZE_ACTION " + page_size_action, flush=True)
            await page.wait_for_timeout(2500)

        seen = set()
        visited_offsets = [0]  # the register's initial page starts at row offset 0
        last_start = 0
        final_page_rows = 0
        for _ in range(10000):
            data = await table_data(page)
            headers = data["headers"] or headers
            final_page_rows = len(data["rows"])
            for row in data["rows"]:
                key = json.dumps(row, ensure_ascii=False)
                if key not in seen:
                    seen.add(key)
                    rows.append(row)

            # XCRUD exposes the current row offset and limit as hidden
            # fields. Use those values to request exactly the next contiguous
            # range; do not jump to the distant "last page" links around the
            # pagination ellipsis.
            before_rows = data["rows"]
            action = await page.evaluate("""() => {
              const roots = [...document.querySelectorAll('.pagination')];
              const root = roots.find(x => x.querySelectorAll('a.xcrud-action[data-start]').length) ||
                           document.body;
              const startInput = document.querySelector('input.xcrud-data[name="start"]');
              const limitInput = document.querySelector('input.xcrud-data[name="limit"]');
              const currentStart = parseInt(startInput?.value || '0', 10);
              const limit = parseInt(limitInput?.value || '0', 10);
              const nextStart = currentStart + limit;
              const links = [...root.querySelectorAll('a.xcrud-action[data-start]')];
              const next = links.find(el => parseInt(el.getAttribute('data-start'),10) === nextStart);
              const active = root.querySelector('li.active span, li.active a, [aria-current="page"]');
              const activePage = parseInt((active?.innerText || '').trim(),10) || 0;
              const numbers = links.map(el => parseInt((el.innerText || '').trim(),10)).filter(Number.isFinite);
              const maxPage = Math.max(activePage, ...numbers, 0);
              const currentPage = limit > 0 ? Math.floor(currentStart / limit) + 1 : 0;
              const summary = {
                currentStart, limit, nextStart, currentPage, maxPage,
                visibleStarts:links.map(el=>parseInt(el.getAttribute('data-start'),10)).filter(Number.isFinite),
                pagination:root.outerHTML.slice(0,5000)
              };
              if (!next) return {...summary, clicked:false, terminal:currentPage >= maxPage && maxPage > 0};
              next.click();
              return {...summary, clicked:true, terminal:false};
            }""")
            if not action.get("clicked"):
                if not action.get("terminal"):
                    raise RuntimeError("XCRUD is missing the next contiguous offset; refusing to skip pages: " +
                                       json.dumps(action))
                if expected is None:
                    expected = action["currentStart"] + len(data["rows"])
                break
            last_start = action["nextStart"]
            visited_offsets.append(last_start)
            try:
                await page.wait_for_function(
                    """before => {
                      const t = document.querySelector('table.xcrud-list');
                      const now = t ? [...t.querySelectorAll('tbody tr')].map(r => r.innerText).join('|') : '';
                      return now && now !== before;
                    }""",
                    arg="|".join(" ".join(map(str, row)) for row in data["rows"]),
                    timeout=25000
                )
            except Exception:
                await page.wait_for_timeout(900)
                after = await table_data(page)
                if after["rows"] == data["rows"]:
                    raise RuntimeError("PPB XCRUD offset " + str(last_start) +
                                       " was requested but visible table rows did not change.")

        if visited_offsets:
            print(json.dumps({"register":name,"pages_visited":len(visited_offsets),
                              "first_offsets":visited_offsets[:4],"last_offsets":visited_offsets[-4:],
                              "rows_collected":len(rows),"expected":expected}), flush=True)

    # Normalize and deduplicate without dropping records with distinct registration numbers.
    clean, seen = [], set()
    for row in rows:
        row = [re.sub(r"\\s+", " ", str(v)).strip() for v in row]
        if not any(row): continue
        key = json.dumps(row, ensure_ascii=False)
        if key not in seen:
            seen.add(key); clean.append(row)
    rows = clean

    out = Path("artifacts"); out.mkdir(exist_ok=True)
    if not headers and rows:
        headers = [f"column_{i+1}" for i in range(len(rows[0]))]
    with (out / f"{name}.csv").open("w", newline="", encoding="utf-8-sig") as f:
        writer = csv.writer(f); writer.writerow(headers); writer.writerows(rows)

    result = {"register":name, "source":url, "http_status":response.status if response else None,
              "columns":headers, "rows_exported":len(rows), "expected_filtered_records":expected,
              "complete": expected is not None and len(rows) >= expected}
    if expected is None or expected <= 0:
        raise RuntimeError(f"{name}: could not verify a positive register total; refusing to mark complete")
    if len(rows) < expected:
        raise RuntimeError(f"{name}: incomplete export: {len(rows)} of {expected} filtered records")
    return result

async def main():
    results=[]
    async with async_playwright() as p:
        browser=await p.chromium.launch()
        page=await browser.new_page()
        request_count = {"n": 0}
        seen_request_shapes = set()
        def log_request(req):
            if "products.pharmacyboardkenya.org/ppb_admin/xcrud/xcrud_ajax.php" not in req.url:
                return
            if req.method != "POST":
                return
            request_count["n"] += 1
            fields = {}
            for key, value in parse_qsl(req.post_data or "", keep_blank_values=True):
                fields[key] = "[session-key-redacted]" if key == "xcrud[key]" else value
            shape = (fields.get("xcrud[start]"), fields.get("xcrud[limit]"), fields.get("xcrud[task]"))
            if shape not in seen_request_shapes and len(seen_request_shapes) < 30:
                seen_request_shapes.add(shape)
                print("PPB_REQUEST " + json.dumps({
                    "url":req.url,"method":req.method,"type":req.resource_type,
                    "fields":fields
                }), flush=True)
        async def log_response(resp):
            if "products.pharmacyboardkenya.org/ppb_admin/xcrud/xcrud_ajax.php" not in resp.url:
                return
            if len(seen_request_shapes) <= 30:
                try:
                    body = await resp.text()
                    print("PPB_RESPONSE " + json.dumps({
                        "status":resp.status,"content_type":resp.headers.get("content-type"),
                        "bytes":len(body),"preview":body[:900]
                    }), flush=True)
                except Exception as e:
                    print("PPB_RESPONSE_READ_ERROR " + str(e), flush=True)
        page.on("request", log_request)
        page.on("response", log_response)
        for name,url in REGISTERS.items():
            try: results.append(await extract(page,name,url))
            except Exception as e: results.append({"register":name,"source":url,"error":str(e),"complete":False})
        await browser.close()
    Path("artifacts").mkdir(exist_ok=True)
    manifest={"source_authority":"Kenya Pharmacy and Poisons Board",
      "retrieved_at":datetime.now(timezone.utc).isoformat(),
      "warning":"Public regulatory register snapshot only; verify current status with PPB. Not pharmacy stock or availability.",
      "results":results}
    Path("artifacts/manifest.json").write_text(json.dumps(manifest,indent=2),encoding="utf-8")
    print(json.dumps(manifest,indent=2))
    if any(not x.get("complete",False) for x in results):
        raise SystemExit("One or more register exports are incomplete; refusing to label this run successful.")

asyncio.run(main())
