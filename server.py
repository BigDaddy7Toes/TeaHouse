import json
import os
import re
import socket
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import parse_qs, urlencode, urlsplit
from urllib.request import Request, urlopen


ROOT = Path(__file__).resolve().parent
STATIC_FILES = {
    "/": ("index.html", "text/html; charset=utf-8"),
    "/index.html": ("index.html", "text/html; charset=utf-8"),
    "/app.js": ("app.js", "text/javascript; charset=utf-8"),
    "/styles.css": ("styles.css", "text/css; charset=utf-8"),
    "/sw.js": ("sw.js", "text/javascript; charset=utf-8"),
    "/manifest.json": ("manifest.json", "application/manifest+json"),
    "/icon.svg": ("icon.svg", "image/svg+xml"),
}
DRINK_PATTERNS = {
    "matcha": re.compile(r"\bmatcha\b", re.IGNORECASE),
    "boba": re.compile(r"\b(?:boba|bubble tea)\b", re.IGNORECASE),
}


class SearchError(Exception):
    def __init__(self, status, message):
        super().__init__(message)
        self.status = status


def search_openmenu(key, area, area_type, country, drink):
    if not key:
        raise SearchError(503, "OpenMenu is not configured. Set OPENMENU_API_KEY and restart the local server.")
    if not area or len(area) > 100 or area_type not in ("city", "postal_code"):
        raise SearchError(400, "Enter a city or postal code.")
    if not re.fullmatch(r"[A-Z]{2}", country) or drink not in DRINK_PATTERNS:
        raise SearchError(400, "Choose a drink and enter a two-letter country code.")

    params = {
        "key": key,
        "s": drink,
        "mi": "1",
        area_type: area,
        "country": country,
    }
    request = Request(
        "https://www.openmenu.com/api/v2/search.php?" + urlencode(params),
        headers={"Accept": "application/json", "User-Agent": "SissTeaHouse/1.0"},
    )
    try:
        with urlopen(request, timeout=15) as response:
            data = response.read(2_000_001)
        if len(data) > 2_000_000:
            raise SearchError(502, "OpenMenu returned a response that was too large.")
        payload = json.loads(data)
    except HTTPError as error:
        if error.code == 429:
            raise SearchError(429, "OpenMenu's search limit was reached. Try again later.") from error
        if error.code in (400, 401, 403, 402):
            raise SearchError(502, "OpenMenu rejected the request. Check the API key and account.") from error
        raise SearchError(502, "OpenMenu is unavailable. Try again later.") from error
    except (URLError, TimeoutError, socket.timeout, json.JSONDecodeError, UnicodeDecodeError) as error:
        raise SearchError(502, "Could not reach OpenMenu or read its response. Check your connection and try again.") from error

    try:
        status = payload["response"]["api"]["status"]
        result = payload["response"]["result"]
    except (KeyError, TypeError) as error:
        raise SearchError(502, "OpenMenu returned an unexpected response.") from error
    if status != 200:
        if status == 429:
            raise SearchError(429, "OpenMenu's search limit was reached. Try again later.")
        raise SearchError(502, "OpenMenu rejected the request. Check the API key and account.")
    try:
        items = result["items"]
    except (KeyError, TypeError) as error:
        raise SearchError(502, "OpenMenu returned an unexpected response.") from error
    if not isinstance(items, list):
        raise SearchError(502, "OpenMenu returned an unexpected response.")

    matches = []
    for item in items:
        if not isinstance(item, dict):
            continue
        name = item.get("menu_item_name")
        description = item.get("menu_item_description")
        restaurant = item.get("restaurant_name")
        if not isinstance(name, str) or not isinstance(restaurant, str) or not restaurant.strip():
            continue
        description = description if isinstance(description, str) else ""
        if not DRINK_PATTERNS[drink].search(name + " " + description):
            continue
        address = [
            item.get("address_1"),
            item.get("city_town"),
            item.get("state_province"),
            item.get("postal_code"),
        ]
        matches.append({
            "restaurant": restaurant.strip(),
            "item": name.strip(),
            "address": ", ".join(part.strip() for part in address if isinstance(part, str) and part.strip()),
        })
    return matches


class AppHandler(BaseHTTPRequestHandler):
    def log_message(self, format, *args):
        pass

    def send_json(self, status, data):
        body = json.dumps(data).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        port = self.server.server_port
        if self.headers.get("Host", "").lower() not in (f"127.0.0.1:{port}", f"localhost:{port}"):
            self.send_error(403)
            return
        path = urlsplit(self.path)
        if path.path == "/api/menu-search":
            if self.headers.get("X-Sis-Tea-House") != "1" or self.headers.get("Sec-Fetch-Site", "same-origin") not in ("same-origin", "none"):
                self.send_json(403, {"error": "Search must be requested from this app."})
                return
            query = parse_qs(path.query)
            try:
                results = search_openmenu(
                    self.server.openmenu_key,
                    query.get("area", [""])[0].strip(),
                    query.get("area_type", [""])[0],
                    query.get("country", [""])[0].strip().upper(),
                    query.get("drink", [""])[0],
                )
            except SearchError as error:
                self.send_json(error.status, {"error": str(error)})
                return
            self.send_json(200, {"results": results})
            return
        if path.path not in STATIC_FILES:
            self.send_error(404)
            return
        filename, content_type = STATIC_FILES[path.path]
        try:
            body = (ROOT / filename).read_bytes()
        except OSError:
            self.send_error(500, "Could not read the app file.")
            return
        self.send_response(200)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("X-Content-Type-Options", "nosniff")
        self.end_headers()
        self.wfile.write(body)


def main():
    server = ThreadingHTTPServer(("127.0.0.1", 8765), AppHandler)
    server.openmenu_key = os.environ.get("OPENMENU_API_KEY", "").strip()
    print("Sis's Tea House is available at http://127.0.0.1:8765", flush=True)
    if not server.openmenu_key:
        print("OpenMenu search is unavailable until OPENMENU_API_KEY is set.", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
