@echo off
cd /d "%~dp0"
python -c "from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler; from functools import partial; import webbrowser; server=ThreadingHTTPServer(('127.0.0.1',0),partial(SimpleHTTPRequestHandler,directory='site')); webbrowser.open('http://127.0.0.1:'+str(server.server_port)+'/'); server.serve_forever()"
if errorlevel 1 pause
