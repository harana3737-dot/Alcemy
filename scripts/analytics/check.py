"""Regression checks for the source adapters, dependency cache and dashboard."""

import argparse
import json
import os
import re
import tempfile
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from unittest.mock import patch
from urllib.parse import unquote, urlsplit

from refresh import ROOT, SOURCES, git, refresh


def check_cache(repo, ref):
    source, cache, cold = refresh(repo, ref, {})
    assert len(cold["rebuilt"]) == 7
    with patch("refresh.git", wraps=git) as calls:
        same, _, warm = refresh(repo, ref, cache)
        assert same == source and warm["rebuilt"] == [] and len(warm["reused"]) == 7
        assert all(call.args[1] != "cat-file" for call in calls.call_args_list)

    with tempfile.TemporaryDirectory() as temp:
        fixture = Path(temp)
        git(fixture, "init", "-q")
        git(fixture, "config", "user.name", "Analytics fixture")
        git(fixture, "config", "user.email", "analytics@example.invalid")

        def write(path, data):
            file = fixture / path
            file.parent.mkdir(parents=True, exist_ok=True)
            file.write_bytes(data)

        def commit():
            git(fixture, "add", ".")
            git(fixture, "commit", "-qm", "Analytics fixture update")

        for item in source["sources"].values():
            write(item["path"], git(repo, "cat-file", "blob", item["blob_sha"]))
        commit()
        baseline, local, _ = refresh(fixture, "HEAD", {})
        rates = SOURCES["economy"]
        write(rates, (fixture / rates).read_bytes() + b"\n")
        commit()
        updated, local, report = refresh(fixture, "HEAD", local)
        assert report["rebuilt"] == ["economy_rates"]
        assert updated["economy"] == baseline["economy"]
        assert updated["sources"]["save"]["url"] != baseline["sources"]["save"]["url"]

        lael = SOURCES["lael"]
        write(lael, (fixture / lael).read_bytes() + b"\n")
        commit()
        _, local, report = refresh(fixture, "HEAD", local)
        assert report["rebuilt"] == ["lael_events", "hit_events"]

        old_save = source["sources"]["save"]["path"]
        new_save = str(Path(old_save).with_name("fixture.json"))
        save = json.loads((fixture / old_save).read_bytes())
        save["state"]["mat"]["gold"] = 42
        write(new_save, json.dumps(save).encode())
        write(SOURCES["pointer"], b'{"snapshot":"fixture.json"}')
        commit()
        updated, _, report = refresh(fixture, "HEAD", local)
        assert report["rebuilt"] == ["selected_save", "resources", "development"]
        assert updated["resources"]["mat"]["gold"] == 42
        assert updated["sources"]["save"]["path"] == new_save
    return source


def check_links(repo, snapshot, links):
    for url in links:
        parsed = urlsplit(url)
        assert parsed.scheme == "https" and parsed.hostname == "github.com"
        match = re.fullmatch(r"/harana3737-dot/Alcemy/blob/([^/]+)/(.+)", parsed.path)
        assert match and match[1] == snapshot["revision"], url
        path = unquote(match[2])
        sha = git(repo, "rev-parse", snapshot["revision"] + ":" + path).decode().strip()
        assert sha == next(item["blob_sha"] for item in snapshot["sources"].values() if item["path"] == path)
        if parsed.fragment:
            rows = git(repo, "cat-file", "blob", sha).decode().splitlines()
            assert rows[int(parsed.fragment.removeprefix("L")) - 1].startswith("|"), url


def check_browser(repo, base, snapshot, captures):
    from playwright.sync_api import expect, sync_playwright

    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.environ.get("PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH"))
        links = set()
        for width in (360, 768, 1440):
            page = browser.new_page(viewport={"width": width, "height": 900})
            errors = []
            page.on("pageerror", lambda error: errors.append(str(error)))
            requests = []
            page.on("request", lambda request: requests.append(request.url))
            response = page.goto(base + "/index.html")
            assert response.ok
            expect(page.locator("h1")).to_have_text("Аналитический центр Alcemy")
            expect(page.locator("#view .value").first).to_contain_text(
                page.evaluate("value => new Intl.NumberFormat('ru-RU').format(value)", snapshot["resources"]["mat"]["gold"]))
            expect(page.locator("#view progress")).to_have_count(len(snapshot["resources"]["maximum"]["slots"]))

            def inspect(name):
                assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), (width, name)
                links.update(page.locator("#view a").evaluate_all("(links) => links.map(link => link.href)"))
                if captures and width in (360, 1440):
                    page.screenshot(path=captures / f"{name}-{width}.png", full_page=True)

            inspect("resources")
            page.get_by_role("button", name="Развитие").click()
            page.select_option("#group", "research")
            expect(page.locator("#tracks li")).to_have_count(sum(row["group"] == "research" for row in snapshot["tracks"]))
            inspect("development")
            page.get_by_role("button", name="Экономика").click()
            expect(page.locator("#rates li")).to_have_count(len(snapshot["economy"]["rows"]))
            page.select_option("#buyer", "guild")
            page.locator("#hours").focus()
            page.keyboard.press("Home")
            expected = max(row["guild"] for row in snapshot["economy"]["rows"]) / 100
            expect(page.locator("#rates li").first).to_contain_text(
                page.evaluate("value => new Intl.NumberFormat('ru-RU').format(value)", expected) + " зм/ч")
            expect(page.locator("#rates li").first).to_contain_text("За 1 ч")
            inspect("economy")
            page.get_by_role("button", name="Попадания").click()
            expect(page.locator("#hit-result .value").first).to_have_text(str(len(snapshot["hits"])))
            inspect("all-hits")
            page.select_option("#character", "Фаэнон")
            page.select_option("#session", "19")
            filtered = [row for row in snapshot["hits"] if row["name"] == "Фаэнон" and row["session"] == 19]
            expect(page.locator("#hit-result .value")).to_have_text(
                [str(len(filtered)), str(sum(row["damage"] for row in filtered)),
                 str(sum(row["crit"] for row in filtered))])
            expect(page.locator("#hit-result tbody tr")).to_have_count(len(filtered))
            expect(page.locator('#hit-result ul[aria-label="Попадания по сессиям"] li')).to_have_count(1)
            inspect("hits")
            page.select_option("#session", "1")
            expect(page.locator("#hit-result")).to_contain_text("записей нет")
            page.get_by_role("button", name="Экономика").click()
            expect(page.locator("#buyer")).to_have_value("guild")
            expect(page.locator("#hours")).to_have_value("1")
            assert not errors, errors
            assert requests == [base + "/index.html"], requests
            if width == 768:
                source = page.get_by_role("link", name="строка ставки").first
                expected_url = source.get_attribute("href")
                # Exercise the real popup while keeping verification local.
                page.context.route(re.compile(r"https://github\.com/.*"),
                                   lambda route: route.fulfill(status=200, body="GitHub source"))
                with page.expect_popup() as popup_info:
                    source.click()
                popup = popup_info.value
                popup.wait_for_load_state()
                assert popup.url == expected_url, (popup.url, expected_url)
                popup.close()
            timing = page.evaluate("performance.getEntriesByType('navigation')[0].loadEventEnd")
            print(f"Chromium {width}px: load {timing:.1f} ms, no overflow or JS errors")
            page.close()
        browser.close()
    check_links(repo, snapshot, links)
    print(f"{len(links)} GitHub links checked against pinned Git blobs")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--repo", type=Path, default=ROOT)
    parser.add_argument("--ref", required=True)
    parser.add_argument("--site", type=Path, required=True)
    parser.add_argument("--captures", type=Path)
    args = parser.parse_args()
    snapshot = check_cache(args.repo, args.ref)
    assert snapshot == json.loads((args.site / "snapshot.json").read_bytes())
    # Golden comparisons are restricted to the reviewed source revision.
    if snapshot["revision"] == "ab171ff837d92bacbb964492b15887f18c3bd4ec":
        assert snapshot["resources"]["mat"]["gold"] == 172.28
        assert len(snapshot["tracks"]) == 19
        assert max(row["merchant"] for row in snapshot["economy"]["rows"]) == 2796
        assert [(sum(row["name"] == name for row in snapshot["hits"]),
                 sum(row["damage"] for row in snapshot["hits"] if row["name"] == name))
                for name in ("Фаэнон", "Лаэль")] == [(8, 76), (7, 56)]
    print("Source reconciliation and incremental cache checks passed")
    handler = partial(SimpleHTTPRequestHandler, directory=args.site)
    with ThreadingHTTPServer(("127.0.0.1", 0), handler) as server:
        thread = Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            check_browser(args.repo, f"http://127.0.0.1:{server.server_port}", snapshot, args.captures)
        finally:
            server.shutdown()
            thread.join()


if __name__ == "__main__":
    main()
