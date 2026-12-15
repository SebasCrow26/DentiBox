@echo off
setlocal
cd /d "%~dp0"
set "URL=http://localhost:3123/"
node -e "fetch(process.env.URL,{signal:AbortSignal.timeout(5000)}).then(r=>r.text()).then(t=>process.exit(t.includes('DentiBox')?0:1)).catch(()=>process.exit(1))"
if not errorlevel 1 (
  start "" "%URL%"
  exit /b 0
)
if not exist "node_modules\next\dist\bin\next" (
  echo Faltan las dependencias del proyecto DentiBox.
  pause
  exit /b 1
)
echo Demostracion local. Usa solo datos de prueba.
echo Deja esta ventana abierta mientras usas DentiBox. Para salir, pulsa Ctrl+C.
start "" /b node -e "const url=process.env.URL;async function abrir(n){try{const r=await fetch(url,{signal:AbortSignal.timeout(8000)});if(r.ok && (await r.text()).includes('DentiBox'))return require('node:child_process').execFile('explorer.exe',[url])}catch{}if(n>0)setTimeout(()=>abrir(n-1),1000)}abrir(30)"
node scripts/demo/servidor.mjs
if errorlevel 1 pause
