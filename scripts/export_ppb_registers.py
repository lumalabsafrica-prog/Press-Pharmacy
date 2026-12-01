import asyncio, csv, json, re
from datetime import datetime, timezone
from pathlib import Path
from playwright.async_api import async_playwright

REGISTERS = {
    "medicines_retained": "https://products.pharmacyboardkenya.org/ppb_admin/pages/public_view_retention_products.php",
    "medical_devices": "https://products.pharmacyboardkenya.org/ppb_admin/pages/system_reports_public.php",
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
        # First select the largest supported page size where available.
        size_select = page.locator("select").filter(has=page.locator("option"))
        for idx in range(await size_select.count()):
            sel = size_select.nth(idx)
            opts = await sel.locator("option").evaluate_all("(os) => os.map(o => ({value:o.value,text:o.textContent.trim()}))")
            all_opt = next((o for o in opts if o["text"].lower() == "all" or o["value"] == "-1"), None)
            if all_opt:
                await sel.select_option(all_opt["value"])
                await page.wait_for_timeout(1800)
                break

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

            # Read the actual live pagination element and click that exact DOM
            # node. This avoids a second, mismatched CSS locator (the previous
            # implementation found the link but then searched only some parents).
            state = await page.evaluate("""() => {
              const roots = [...document.querySelectorAll(
                '.dataTables_paginate, .pagination, ul.pagination, .pager, nav[aria-label*="pagination" i]'
              )];
              const root = roots.find(x => x.querySelectorAll('a,button,[role="button"]').length) ||
                           document.body;
              const active = root.querySelector(
                '.paginate_button.current, li.active a, li.active span, a[aria-current="page"], [aria-current="page"], .active'
              );
              const label = (active?.innerText || '').trim();
              const controls = [...root.querySelectorAll('a,button,[role="button"]')];
              const disabled = el => !el || el.disabled ||
                el.getAttribute('aria-disabled') === 'true' ||
                el.classList.contains('disabled') || !!el.closest('.disabled');
              const next = controls.find(el => /^(next|›|»|>)$/i.test(
                (el.innerText || el.getAttribute('aria-label') || el.getAttribute('title') || '').trim()
              ));
              const target = controls.find(el =>
                (el.innerText || '').trim() === String((parseInt(label,10)||1)+1)
              );
              const chosen = next && !disabled(next) ? next :
                (target && !disabled(target) ? target : null);
              const info = [...document.querySelectorAll(
                '.dataTables_info, .table-info, .pagination-info, .dataTables_length, .dt-info'
              )].map(x => x.innerText.trim()).filter(Boolean);
              return {
                label, hasNext:!!chosen,
                text:(chosen?.innerText || '').trim(),
                href:chosen?.getAttribute('href') || null,
                html:chosen?.outerHTML || null,
                info,
                pageText:root.innerText.slice(0,900)
              };
            }""")
            visited_pages.append(state.get("label") or f"unknown-{len(visited_pages)+1}")
            if not state["hasNext"]:
                break

            before_rows = data["rows"]
            before_url = page.url
            # Dispatch the click on the element discovered in the same DOM
            # evaluation. Browser navigation and AJAX/DataTables handlers both
            # receive their normal click event.
            clicked = await page.evaluate("""() => {
              const roots = [...document.querySelectorAll(
                '.dataTables_paginate, .pagination, ul.pagination, .pager, nav[aria-label*="pagination" i]'
              )];
              const root = roots.find(x => x.querySelectorAll('a,button,[role="button"]').length) ||
                           document.body;
              const active = root.querySelector(
                '.paginate_button.current, li.active a, li.active span, a[aria-current="page"], [aria-current="page"], .active'
              );
              const label = (active?.innerText || '').trim();
              const controls = [...root.querySelectorAll('a,button,[role="button"]')];
              const disabled = el => !el || el.disabled ||
                el.getAttribute('aria-disabled') === 'true' ||
                el.classList.contains('disabled') || !!el.closest('.disabled');
              const next = controls.find(el => /^(next|›|»|>)$/i.test(
                (el.innerText || el.getAttribute('aria-label') || el.getAttribute('title') || '').trim()
              ));
              const target = controls.find(el =>
                (el.innerText || '').trim() === String((parseInt(label,10)||1)+1)
              );
              const chosen = next && !disabled(next) ? next :
                (target && !disabled(target) ? target : null);
              if (!chosen) return false;
              chosen.click();
              return true;
            }""")
            if not clicked:
                raise RuntimeError("Pagination state reported a next page but no clickable control remained.")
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
    if expected is None:\n        raise RuntimeError(f"{name}: could not verify the register total; refusing to mark complete")\n    if len(rows) < expected:
        raise RuntimeError(f"{name}: incomplete export: {len(rows)} of {expected} filtered records")
    return result

async def main():
    results=[]
    async with async_playwright() as p:
        browser=await p.chromium.launch()
        page=await browser.new_page()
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
