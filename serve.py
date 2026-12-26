"""Lokaler Testserver: http://localhost:3001 — ohne Cache, damit Änderungen sofort sichtbar sind.

Auf dem Handy testen (gleiches WLAN): http://<IP-des-PCs>:3001
"""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer


class Handler(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, '.js': 'text/javascript'}

    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()

    def log_message(self, *args):
        pass


class Server(ThreadingHTTPServer):
    request_queue_size = 128  # Standard ist 5: mehrere Browser gleichzeitig bekämen „Verbindung abgelehnt"


if __name__ == '__main__':
    Server(('', 3001), Handler).serve_forever()
