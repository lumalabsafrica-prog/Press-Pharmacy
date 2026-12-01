import asyncio, csv, json, re
from datetime import datetime, timezone
from pathlib import Path
from playwright.async_api import async_playwright

REGISTERS = {
    "medicines_retained": "https://products.pharmacyboardkenya.org/ppb_admin/pages/public_view_retention_products.php",
    "medical_devices": "https://products.pharmacyboardkenya.org/ppb_admin/pages/public_view_md_retained.php",
}
XCRUD_URL = "https://products.pharmacyboardkenya.org/ppb_admin/xcrud/xcrud_ajax.php"
BATCH_SIZE = 1000

async def parse_xcrud_fragment(page, html):
    return await page.evaluate("""html => {
      const wrapper = document.createElement('div');
      wrapper.innerHTML = html;
      const table = wrapper.querySelector('table.xcrud-list');
      if (!table) return {headers: [], rows: [], fields: {}, hasTable: false};
      const headers = [...table.querySelectorAll('thead tr:last-child th')]
        .map(th => (th.innerText || '').replace(/\\s+/g, ' ').trim());
      const rows = [...table.querySelectorAll('tbody tr')].map(tr =>
        [...tr.querySelectorAll('td')].map(td =>
          (td.innerText || '').replace(/\\s+/g, ' ').trim()
        )
      ).filter(row => row.length && row.some(Boolean));
      const fields = {};
      [...wrapper.querySelectorAll('input.xcrud-data')].forEach(input => {
        if (input.name) fields[input.name] = input.value;
      });
      return {headers, rows, fields, hasTable: true};
    }""", html)

async def get_xcrud_fields(page):
    return await page.evaluate("""() => {
      const fields = {};
      [...document.querySelectorAll('input.xcrud-data')].forEach(input => {
        if (input.name) fields[input.name] = input.value;
      });
      return fields;
    }""")

async def fetch_all_register_rows(page, name, url):
    page_response = await page.goto(url, wait_until="domcontentloaded", timeout=90000)
    await page.wait_for_load_state("networkidle", timeout=30000)
    await page.wait_for_timeout(1000)

    fields = await get_xcrud_fields(page)
    required = ("key", "instance", "task")
    missing = [field for field in required if not fields.get(field)]
    if missing:
        raise RuntimeError(f"{name}: PPB page did not expose required XCRUD fields: {missing}")

    # PPB's own XCRUD endpoint accepts a bounded limit of 1,000 rows per
    # request. Reuse the current session key from the page, then rotate to the
    # fresh key returned by each response.
    offset = 0
    all_rows = []
    headers = []
    batches = []
    seen = set()
    expected = None

    for batch_number in range(1, 101):
        payload = {f"xcrud[{key}]": str(value) for key, value in fields.items()}
        payload["xcrud[start]"] = str(offset)
        payload["xcrud[limit]"] = str(BATCH_SIZE)
        payload.setdefault("xcrud[column]", "")
        payload.setdefault("xcrud[phrase]", "")

        response = await page.request.post(
            XCRUD_URL,
            form=payload,
            headers={
                "X-Requested-With": "XMLHttpRequest",
                "Origin": "https://products.pharmacyboardkenya.org",
                "Referer": url,
            },
            timeout=60000,
        )
        body = await response.text()
        if response.status != 200:
            raise RuntimeError(f"{name}: XCRUD returned HTTP {response.status} at offset {offset}")
        parsed = await parse_xcrud_fragment(page, body)
        if not parsed["hasTable"]:
            raise RuntimeError(
                f"{name}: XCRUD response at offset {offset} did not contain its result table; "
                f"response preview={body[:500]!r}"
            )

        batch_rows = parsed["rows"]
        if batch_number == 1 and not batch_rows:
            raise RuntimeError(f"{name}: PPB returned no rows for the initial XCRUD request")

        headers = parsed["headers"] or headers
        new_fields = parsed["fields"]
        if new_fields.get("key"):
            fields = new_fields
        elif batch_rows and offset + len(batch_rows) < 100000:
            raise RuntimeError(f"{name}: PPB response did not return a fresh XCRUD session key")

        new_count = 0
        for row in batch_rows:
            key = json.dumps(row, ensure_ascii=False)
            if key not in seen:
                seen.add(key)
                all_rows.append(row)
                new_count += 1

        batches.append({"offset": offset, "rows": len(batch_rows), "new_unique_rows": new_count})
        print(json.dumps({
            "register": name, "batch": batch_number, "offset": offset,
            "batch_rows": len(batch_rows), "rows_collected": len(all_rows),
            "session_key_rotated": bool(new_fields.get("key")),
        }), flush=True)

        if not batch_rows:
            # A zero-row response after one or more full batches proves that
            # the last exact-multiple page has been passed.
            expected = offset
            break

        if len(batch_rows) < BATCH_SIZE:
            expected = offset + len(batch_rows)
            break

        if new_count == 0:
            raise RuntimeError(
                f"{name}: XCRUD returned a repeated batch at offset {offset}; refusing to loop"
            )

        offset += BATCH_SIZE
    else:
        raise RuntimeError(f"{name}: exceeded the safety limit of 100 XCRUD batches")

    if expected is None or expected <= 0:
        raise RuntimeError(f"{name}: could not establish a positive final row count")

    if len(all_rows) != expected:
        raise RuntimeError(
            f"{name}: incomplete/duplicate export; expected {expected} rows "
            f"from XCRUD offsets, collected {len(all_rows)} unique rows"
        )

    out = Path("artifacts")
    out.mkdir(exist_ok=True)
    if not headers and all_rows:
        headers = [f"column_{i+1}" for i in range(len(all_rows[0]))]
    with (out / f"{name}.csv").open("w", newline="", encoding="utf-8-sig") as f:
        writer = csv.writer(f)
        writer.writerow(headers)
        writer.writerows(all_rows)

    return {
        "register": name,
        "source": url,
        "http_status": page_response.status if page_response else None,
        "columns": headers,
        "rows_exported": len(all_rows),
        "expected_filtered_records": expected,
        "batches": batches,
        "complete": len(all_rows) == expected,
    }

async def main():
    results = []
    async with async_playwright() as p:
        browser = await p.chromium.launch()
        context = await browser.new_context()
        page = await context.new_page()
        for name, url in REGISTERS.items():
            try:
                results.append(await fetch_all_register_rows(page, name, url))
            except Exception as error:
                results.append({
                    "register": name,
                    "source": url,
                    "error": str(error),
                    "complete": False,
                })
        await browser.close()

    Path("artifacts").mkdir(exist_ok=True)
    manifest = {
        "source_authority": "Kenya Pharmacy and Poisons Board",
        "retrieved_at": datetime.now(timezone.utc).isoformat(),
        "method": "PPB public XCRUD endpoint, session-keyed POST batches (1,000 rows maximum per request)",
        "warning": "Public regulatory register snapshot only; verify current status with PPB. Not pharmacy stock or availability.",
        "results": results,
    }
    Path("artifacts/manifest.json").write_text(
        json.dumps(manifest, indent=2), encoding="utf-8"
    )
    print(json.dumps(manifest, indent=2))
    if any(not item.get("complete", False) for item in results):
        raise SystemExit("One or more PPB exports are incomplete; refusing to label this run successful.")

asyncio.run(main())
