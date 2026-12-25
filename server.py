from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
import argparse
import json
import pymupdf
import webbrowser

ROOT = Path(__file__).resolve().parent

def redact(data, regions):
    with pymupdf.open(stream=data, filetype="pdf") as doc:
        for number, boxes in regions.items():
            page = doc[int(number) - 1]
            if any(a.type[0] == pymupdf.PDF_ANNOT_REDACT for a in page.annots()):
                raise ValueError("页面已有待应用的删改批注，请先处理")
            for x, y, w, h in boxes:
                rect = pymupdf.Rect(x, y, x+w, y+h) & page.rect
                if rect.is_empty:
                    raise ValueError("删改区域超出页面")
                page.add_redact_annot(rect * page.derotation_matrix, fill=(1,1,1))
            if not page.apply_redactions(images=2, graphics=1, text=0):
                raise ValueError("无法应用删改")
        return doc.tobytes(garbage=4, deflate=True)

class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def end_headers(self):
        self.send_header('Cache-Control', 'no-cache')
        super().end_headers()

    def do_POST(self):
        host = self.headers.get('Host')
        if (self.path != '/redact' or self.headers.get('Origin') != f'http://{host}'
                or host not in {f'{name}:{self.server.server_port}' for name in ('localhost','127.0.0.1')}
                or self.headers.get_content_type() != 'application/octet-stream'):
            return self.send_error(403)
        try:
            size = int(self.headers['Content-Length'])
            length = int(self.headers['X-Region-Length'])
            if not 0 < length < size <= 512 * 1024**2:
                raise ValueError()
            regions = json.loads(self.rfile.read(length))
            result = redact(self.rfile.read(size-length), regions)
        except Exception:
            return self.send_error(422)
        self.send_response(200)
        self.send_header('Content-Type', 'application/pdf')
        self.send_header('Content-Length', str(len(result)))
        self.send_header('Cache-Control', 'no-store')
        self.end_headers()
        self.wfile.write(result)

if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--port', type=int, default=8765)
    parser.add_argument('--open', action='store_true')
    args = parser.parse_args()
    if not (ROOT / 'index.html').is_file():
        parser.exit(1, f'Editor files not found in {ROOT}. Start server.py from the current project location.\n')
    try:
        server = ThreadingHTTPServer(('127.0.0.1', args.port), Handler)
    except OSError:
        print('Port unavailable. Try: python server.py --port 8766 --open')
        raise SystemExit(1)
    print(f'Serving directory: {ROOT}', flush=True)
    print(f'PDF editor: http://127.0.0.1:{args.port}', flush=True)
    if args.open:
        webbrowser.open(f'http://127.0.0.1:{args.port}')
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        server.server_close()
