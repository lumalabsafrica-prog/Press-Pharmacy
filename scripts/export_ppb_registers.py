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
      const tables = [...document.querySelectorAll('table')].filter(t => t.querySelector('tbody'));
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
        visited_pages = []
        for _ in range(10000):
            data = await table_data(page)
            headers = data["headers"] or headers
            for row in data["rows"]:
                key = json.dumps(row, ensure_ascii=False)
                if key not in seen:
                    seen.add(key)
                    rows.append(row)

            # XCRUD rebuilds its pagination DOM after each AJAX response.
            # Determine the next offset and dispatch the click atomically so
            # the active page cannot change between detection and click.
            before_rows = data["rows"]
            before_url = page.url
            action = await page.evaluate("""() => {
              const roots = [...document.querySelectorAll('.pagination')];
              const root = roots.find(x => x.querySelectorAll('a.xcrud-action').length) ||
                           document.querySelector('.xcrud') || document.body;
              const active = root.querySelector('li.active span, li.active a, [aria-current="page"]');
              const current = parseInt((active?.innerText || '').trim(), 10) || 1;
              const links = [...root.querySelectorAll('a.xcrud-action')];
              const next = links.find(el => (el.innerText || '').trim() === String(current + 1));
              const maxPage = Math.max(0, ...links.map(el => parseInt((el.innerText || '').trim(),10)||0));
              const summary = {
                current, maxPage,
                nextText:(next?.innerText || '').trim(),
                nextStart:next?.getAttribute('data-start') || null,
                links:links.slice(0,12).map(el=>({text:el.innerText.trim(),start:el.getAttribute('data-start')})),
                allStarts:links.map(el=>parseInt(el.getAttribute('data-start'),10)).filter(Number.isFinite)
              };
              if (!next) return {...summary, clicked:false};
              next.click();
              return {...summary, clicked:true};
            }""")
            visited_pages.append(str(action.get("current", "unknown")))
            if not action.get("clicked"):
                # At the terminal XCRUD page, infer the exact row total from
                # the active page, page-size offset, and rows on that page.
                # Page number links carry the server's true row offsets.
                limit_candidates = []
                for link in action.get("links", []):
                    try:
                        page_no = int(link["text"])
                        start_no = int(link["start"])
                        if page_no > 1:
                            limit_candidates.append(start_no // (page_no - 1))
                    except Exception:
                        pass
                page_limit = next((n for n in limit_candidates if n > 0), None)
                if expected is None:
                    if page_limit and action.get("current", 1) > 1:
                        expected = (action["current"] - 1) * page_limit + len(data["rows"])
                    elif action.get("current", 1) == 1 and not action.get("maxPage"):
                        expected = len(data["rows"])
                break
            try:
                await page.wait_for_function(
                    """before => {
                      const t = [...document.querySelectorAll('table')].find(x => x.querySelector('tbody tr'));
                      const now = t ? [...t.querySelectorAll('tbody tr')].map(r => r.innerText).join('|') : '';
                      return now && now !== before;
                    }""",
                    arg="|".join(" ".join(map(str, row)) for row in before_rows),
                    timeout=25000
                )
            except Exception:
                await page.wait_for_timeout(900)
                after = await table_data(page)
                if after["rows"] == before_rows and page.url == before_url:
                    diag = await page.evaluate("""() => ({
                      url:location.href,
                      pagination:[...document.querySelectorAll('.dataTables_paginate,.pagination,ul.pagination,.pager,nav[aria-label*="pagination" i]')].map(x=>x.outerHTML.slice(0,5000)),
                      tableInfo:[...document.querySelectorAll('.dataTables_info,.table-info,.pagination-info')].map(x=>x.innerText)
                    })""")
                    raise RuntimeError("PPB pagination click did not advance the table: " + json.dumps(diag))
        if visited_pages:
            print(json.dumps({"register":name,"pages_visited":len(visited_pages),
                              "first_pages":visited_pages[:3],"last_pages":visited_pages[-3:]}))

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
    if expected is None:
        raise RuntimeError(f"{name}: could not verify the register total; refusing to mark complete")
    if len(rows) < expected:
        raise RuntimeError(f"{name}: incomplete export: {len(rows)} of {expected} filtered records")
    return result

async def main():
    results=[]
    async with async_playwright() as p:
        browser=await p.chromium.launch()
        page=await browser.new_page()
        request_count = {"n": 0}
        def log_request(req):
            if "products.pharmacyboardkenya.org/ppb_admin/xcrud/xcrud_ajax.php" not in req.url:
                return
            if req.method != "POST":
                return
            request_count["n"] += 1
            if request_count["n"] <= 12:
                fields = {}
                for key, value in parse_qsl(req.post_data or "", keep_blank_values=True):
                    if key == "xcrud[key]":
                        fields[key] = "[session-key-redacted]"
                    else:
                        fields[key] = value
                print("PPB_REQUEST " + json.dumps({
                    "url":req.url,"method":req.method,"type":req.resource_type,
                    "fields":fields
                }), flush=True)
        async def log_response(resp):
            if "products.pharmacyboardkenya.org/ppb_admin/xcrud/xcrud_ajax.php" not in resp.url:
                return
            if request_count["n"] <= 12:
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
