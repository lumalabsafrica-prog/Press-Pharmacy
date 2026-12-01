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

    # Walk the public register's numbered pagination. The PPB page currently
    # exposes 10 rows per page and numbered links (1 ... 286); do not assume
    # DataTables is initialized or that a page-length selector exists.
    if not dt.get("available"):
        seen = set()
        for page_number in range(1, 10001):
            data = await table_data(page)
            headers = data["headers"] or headers
            for row in data["rows"]:
                key = json.dumps(row, ensure_ascii=False)
                if key not in seen:
                    seen.add(key)
                    rows.append(row)

            current = await page.evaluate("""() => {
              const active = document.querySelector(
                '.paginate_button.current, .pagination .active, [aria-current="page"], .current'
              );
              return active ? (parseInt((active.innerText || '').trim(), 10) || null) : null;
            }""")
            target = (current or page_number) + 1
            before = json.dumps(data["rows"], ensure_ascii=False)

            # Prefer an explicit Next control; otherwise click the next numbered
            # page link. PPB renders numbered pagination rather than a reliable
            # select[name$="_length"] control.
            clicked = await page.evaluate("""(target) => {
              const visible = el => !!(el.offsetWidth || el.offsetHeight || el.getClientRects().length);
              const candidates = [...document.querySelectorAll('a,button,[role="button"]')].filter(visible);
              const next = candidates.find(el =>
                /^(next|›|»|>)$/i.test((el.innerText || el.getAttribute('aria-label') || '').trim()) &&
                !el.disabled && el.getAttribute('aria-disabled') !== 'true' &&
                !el.classList.contains('disabled')
              );
              const numbered = candidates.find(el =>
                (el.innerText || '').trim() === String(target) &&
                !el.disabled && el.getAttribute('aria-disabled') !== 'true' &&
                !el.classList.contains('disabled')
              );
              const chosen = next || numbered;
              if (!chosen) return false;
              chosen.click();
              return true;
            }""", target)
            if not clicked:
                break
            try:
                await page.wait_for_function(
                    """before => {
                      const t = [...document.querySelectorAll('table')].find(x => x.querySelector('tbody'));
                      const now = t ? [...t.querySelectorAll('tbody tr')].map(r => r.innerText).join('|') : '';
                      return now && now !== before;
                    }""",
                    arg="|".join(" ".join(map(str, row)) for row in data["rows"]),
                    timeout=15000
                )
            except Exception:
                await page.wait_for_timeout(1000)
                after = await table_data(page)
                if after["rows"] == data["rows"]:
                    break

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
              "complete": expected is None or len(rows) >= expected}
    if expected is not None and len(rows) < expected:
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
