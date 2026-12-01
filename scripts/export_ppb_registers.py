import asyncio, csv, json, os, re
from datetime import datetime, timezone
from pathlib import Path
from playwright.async_api import async_playwright

REGISTERS = {
    "medicines_retained": "https://products.pharmacyboardkenya.org/ppb_admin/pages/public_view_retention_products.php",
    "medical_devices": "https://products.pharmacyboardkenya.org/ppb_admin/pages/system_reports_public.php",
}

async def extract(page, name, url):
    await page.goto(url, wait_until="domcontentloaded", timeout=90000)
    await page.wait_for_timeout(3500)
    # Public PPB pages expose page-size controls. Select "All" where offered;
    # otherwise walk the visible pagination controls.
    for label in ["All", "1000", "500"]:
        loc = page.get_by_text(label, exact=True)
        try:
            if await loc.count():
                await loc.first.click(timeout=2500)
                await page.wait_for_timeout(2500)
                if label == "All":
                    break
        except Exception:
            pass
    headers = await page.locator("table thead tr").last.locator("th").all_text_contents()
    headers = [re.sub(r"\\s+", " ", x).strip() for x in headers]
    seen, rows = set(), []
    for _ in range(500):
        body_rows = await page.locator("table tbody tr").all()
        for tr in body_rows:
            vals = [re.sub(r"\\s+", " ", x).strip() for x in await tr.locator("td").all_text_contents()]
            if vals and any(vals):
                key = json.dumps(vals, ensure_ascii=False)
                if key not in seen:
                    seen.add(key)
                    rows.append(vals)
        # Try standard DataTables/Bootstrap next controls.
        nxt = page.locator("a.paginate_button.next:not(.disabled), button.next:not([disabled]), li.next:not(.disabled) a, a[aria-label='Next']:not([aria-disabled='true'])").first
        try:
            if await nxt.count() and await nxt.is_visible():
                await nxt.click(timeout=3000)
                await page.wait_for_timeout(900)
                continue
        except Exception:
            pass
        break
    out = Path("artifacts")
    out.mkdir(exist_ok=True)
    if headers:
        with (out / f"{name}.csv").open("w", newline="", encoding="utf-8-sig") as f:
            w = csv.writer(f); w.writerow(headers); w.writerows(rows)
    return {"register": name, "source": url, "columns": headers, "rows": len(rows)}

async def main():
    results = []
    async with async_playwright() as p:
        browser = await p.chromium.launch()
        page = await browser.new_page()
        for name, url in REGISTERS.items():
            try:
                results.append(await extract(page, name, url))
            except Exception as e:
                results.append({"register": name, "source": url, "error": str(e)})
        await browser.close()
    Path("artifacts").mkdir(exist_ok=True)
    Path("artifacts/manifest.json").write_text(json.dumps({
        "source_authority": "Kenya Pharmacy and Poisons Board",
        "retrieved_at": datetime.now(timezone.utc).isoformat(),
        "warning": "Public register snapshot only. Verify current regulatory status with PPB before dispensing. This export is not inventory or availability.",
        "results": results
    }, indent=2), encoding="utf-8")
    print(json.dumps(results, indent=2))
    if not any(x.get("rows", 0) for x in results):
        raise SystemExit("No register rows extracted; inspect the source page and selectors.")

asyncio.run(main())
