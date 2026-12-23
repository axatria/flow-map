#!/bin/zsh
# Doppio clic nel Finder. La cartella può essere spostata insieme al progetto.
cd -- "${0:A:h}" || exit 1
export PATH="/usr/local/bin:/opt/homebrew/bin:$PATH"
if [[ ! -r index.html || ! -r js/main.js ]]; then
  print "Metti questo file nella cartella di Flow Map insieme a index.html e js."
  exit 1
fi

exec python3 -I - <<'PY'
import errno
import hashlib
import http.client
import http.server
from pathlib import Path
import subprocess
import sys

address = ("127.0.0.1", 8000)
url = "http://%s:%d/index.html" % address
project = hashlib.sha256(bytes(Path.cwd())).hexdigest()


class FlowMap(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Flow-Map", project)
        super().end_headers()

    def list_directory(self, path):
        self.send_error(404)

    def log_request(self, *args):
        pass


def already_running():
    connection = http.client.HTTPConnection(*address, timeout=2)
    try:
        connection.request("HEAD", "/index.html")
        response = connection.getresponse()
        return response.status == 200 and response.getheader("X-Flow-Map") == project
    except (OSError, http.client.HTTPException):
        return False
    finally:
        connection.close()


def launch():
    print("Flow Map  ·  " + url, flush=True)
    if subprocess.call(["/usr/bin/open", "-a", "Safari", url]):
        print("Apri l’indirizzo qui sopra nel browser.")


try:
    server = http.server.ThreadingHTTPServer(address, FlowMap)
except OSError as error:
    if error.errno != errno.EADDRINUSE:
        sys.exit("Impossibile avviare il server locale. " + str(error))
    if not already_running():
        sys.exit("La porta 8000 è già occupata. Chiudi il servizio che la usa e riprova.")
    print("Flow Map è già in esecuzione. Riapro la pagina.")
    launch()
else:
    with server:
        launch()
        print("Lascia aperta questa finestra. Per fermare il server premi Ctrl+C.", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            print("\nServer di Flow Map fermato.")
PY
