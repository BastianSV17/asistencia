import * as lib from 'mkcert';
import { existsSync, readFileSync as read, writeFileSync as write, mkdirSync } from 'node:fs';
import { networkInterfaces, hostname } from 'node:os';
const mk = lib.default ?? lib;
export async function tls() {
  const { TLS_KEY_PATH: k, TLS_CERT_PATH: c } = process.env;
  if (k && c) return { key: read(k), cert: read(c) };
  mkdirSync('certificates', { recursive: true });
  const f = n => 'certificates/' + n;
  if (!existsSync(f('ca.crt'))) {
    const ca = await mk.createCA({ organization: 'Asistencia local', countryCode: 'BO', state: 'Cochabamba', locality: 'Cochabamba', validity: 1825 });
    write(f('ca.key'), ca.key, { mode: 0o600 }); write(f('ca.crt'), ca.cert);
  }
  const ips = Object.values(networkInterfaces()).flat().filter(i => i.family === 'IPv4').map(i => i.address);
  const domains = [...new Set(['localhost', hostname(), ...ips])];
  if (!existsSync(f('domains')) || read(f('domains'), 'utf8') !== domains.join()) {
    const s = await mk.createCert({ ca: { key: read(f('ca.key'), 'utf8'), cert: read(f('ca.crt'), 'utf8') }, domains, validity: 397 });
    write(f('key.pem'), s.key, { mode: 0o600 }); write(f('cert.pem'), s.cert); write(f('domains'), domains.join());
  }
  console.log('Direcciones para teléfonos:', ips.filter(i => i !== '127.0.0.1').join(', '));
  console.log('Confiar en la CA en esta PC:', process.platform === 'win32'
    ? 'certutil -user -addstore Root certificates\\ca.crt'
    : 'sudo cp certificates/ca.crt /usr/local/share/ca-certificates/asistencia.crt && sudo update-ca-certificates');
  return { key: read(f('key.pem')), cert: read(f('cert.pem')) };
}
