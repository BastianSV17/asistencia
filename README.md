# Control de asistencia (versión núcleo)
Requiere Node.js 22.13+. Edite `.env` y ejecute `npm start` (instala dependencias la primera vez).

## HTTPS en teléfonos
Instale `https://IP-DEL-PC:8443/ca.crt` como certificado de autoridad en cada teléfono (en iPhone, active también la confianza total). Permita el puerto 8443 en el firewall.

## Copias
`npm run db:backup`. Para restaurar: detenga el servidor, borre los archivos `-wal` y `-shm`, y reemplace la base por la copia.

## Pendiente respecto a la especificación
Passkeys/biometría, pagos, búsqueda en el mapa, PWA instalable y restauración automática.
No está listo para producción. No se probó en Windows.
Los mapas y calendarios cargan desde internet.
