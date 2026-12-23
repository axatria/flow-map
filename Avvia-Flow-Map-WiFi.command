#!/bin/zsh
# Condivide solo l'interfaccia di Flow Map sulla rete locale del Mac.
cd -- "${0:A:h}" || exit 1
export PATH="/usr/local/bin:/opt/homebrew/bin:$PATH"
exec python3 -I - <<'PY'
import base64
import errno
import http.server
import ipaddress
from pathlib import Path
import re
import subprocess
import sys
from urllib.parse import urlsplit


def local_address():
    # Preferisci l'interfaccia Wi-Fi anche se il Mac usa una VPN.
    ports = subprocess.run(["/usr/sbin/networksetup", "-listallhardwareports"],
                           capture_output=True, text=True).stdout
    wifi = re.search(r"Wi-Fi\s*\nDevice: (en\d+)", ports)
    config = subprocess.check_output(["/sbin/ifconfig"], text=True)
    interfaces = re.findall(r"^(en\d+):", config, re.M)
    if wifi:
        interfaces = [wifi[1]] + [i for i in interfaces if i != wifi[1]]
    private = [ipaddress.ip_network(n) for n in ("10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16")]
    for name in interfaces:
        info = subprocess.check_output(["/sbin/ifconfig", name], text=True)
        for addr, mask in re.findall(r"\binet ([\d.]+) netmask (0x[0-9a-fA-F]+)", info):
            ip = ipaddress.IPv4Address(addr)
            if any(ip in block for block in private):
                return addr, ipaddress.ip_network((addr, str(ipaddress.IPv4Address(int(mask, 16)))), strict=False)
    sys.exit("Collega il Mac alla rete Wi-Fi di casa e riprova.")


root = Path.cwd()
index = root / "index.html"
if not index.is_file() or index.is_symlink():
    sys.exit("Metti il comando nella cartella di Flow Map, accanto a index.html.")
assets = re.findall(r'(?:src|href)="((?:css|js)/[\w.-]+\.(?:css|js))"', index.read_text(encoding="utf-8"))
files = {"/": index, "/index.html": index}
for name in assets:
    path = root / name
    if path.resolve() != path or not path.is_file():
        sys.exit("File mancante o non valido: " + name)
    files["/" + name] = path

host, network = local_address()
port = 8000
url = f"http://{host}:{port}/"
sys.dont_write_bytecode = True
sys.path.insert(0, str(root))
from wifi_qr import qr_png

code = base64.b64encode(qr_png(url)).decode("ascii")
instructions = f"""<!doctype html>
<html lang="it"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Flow Map · Collegamento Wi-Fi</title>
<style>
*{{box-sizing:border-box}}
body{{margin:0;background:#f1f5fb;color:#192f4c;font:17px/1.5 system-ui;text-align:center}}
main{{margin:4vh auto;padding:24px;width:min(94%,510px);background:white;border-radius:22px;box-shadow:0 12px 40px #173a6510}}
h1{{margin:0;font-size:26px}}p{{margin:12px auto}}img{{display:block;margin:auto;width:min(100%,330px);image-rendering:pixelated}}
a{{font-weight:600;color:#1955bd}}small{{display:block;color:#465b77;margin:20px auto 0}}
</style>
<main><h1>Flow Map sul telefono</h1>
<p>Collega il telefono o il tablet allo stesso Wi-Fi del Mac e inquadra il codice con la fotocamera.</p>
<img alt="Codice QR per aprire Flow Map" src="data:image/png;base64,{code}">
<a href="{url}">{url}</a>
<small>Lascia il Mac attivo e il Terminale aperto.<br>Per trasferire una mappa, usa il file .mappa.</small>
</main></html>""".encode("utf-8")


class AppOnly(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        if self.headers.get("Host") != f"{host}:{port}" or ipaddress.ip_address(self.client_address[0]) not in network:
            return self.send_error(403)
        route = urlsplit(self.path).path
        if route == "/telefono" and self.client_address[0] == host:
            data, mime = instructions, "text/html"
        else:
            path = files.get(route)
            if not path or path.resolve() != path or not path.is_file():
                return self.send_error(404)
            data = path.read_bytes()
            mime = {".html": "text/html", ".js": "text/javascript", ".css": "text/css"}[path.suffix]
        self.send_response(200)
        self.send_header("Content-Type", mime + "; charset=utf-8")
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        if self.command == "GET":
            self.wfile.write(data)

    do_HEAD = do_GET

    def log_request(self, *args):
        pass


try:
    server = http.server.ThreadingHTTPServer((host, port), AppOnly)
except OSError as error:
    if error.errno == errno.EADDRINUSE:
        sys.exit("Porta già occupata. Se Flow Map Wi-Fi è già aperto, usa " + url)
    sys.exit(f"Avvio non riuscito. {error}")
with server:
    print("\nCollega il telefono alla stessa rete Wi-Fi del Mac.")
    print("Apri nel browser del telefono:\n\n    " + url + "\n")
    print("Lascia acceso il Mac. Premi Ctrl+C qui per fermare la condivisione.", flush=True)
    subprocess.Popen(["/usr/bin/open", "-a", "Safari", url + "telefono"])
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nCondivisione terminata.")
PY
