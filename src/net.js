// Live-Verbindung: verschlüsselte Nachrichten über zwei öffentliche MQTT-Relays (doppelt, falls eins ausfällt).
// Bauen: npx esbuild src/net.js --bundle --minify --format=esm --outfile=net.js
import mqtt from 'mqtt';
import qrcode from 'qrcode-generator';
const LOCAL = location.hostname === '127.0.0.1';
const RELAYS = LOCAL ? ['ws://127.0.0.1:9001'] : ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt'];
const enc = new TextEncoder(), dec = new TextDecoder(), hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
const stretch = async (txt, salt) => crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(salt), iterations: 120000 }, await crypto.subtle.importKey('raw', enc.encode(txt), 'PBKDF2', false, ['deriveBits']), 512);
export const accountId = async (room, name, pin) => hex(await stretch(name.trim().toLowerCase() + '|' + pin, 'boeller-konto|' + room)).slice(0, 24);
export function qr(text) { const q = qrcode(0, 'M'); q.addData(text); q.make(); return q.createSvgTag({ cellSize: 6, margin: 12, scalable: true }); }
export async function join(room, { state, event, status }) {
  const bits = new Uint8Array(await stretch(room, 'boeller-tisch')), key = await crypto.subtle.importKey('raw', bits.slice(0, 32), 'AES-GCM', false, ['encrypt', 'decrypt']);
  const base = 'boeller2/' + hex(bits.slice(32, 48)), seen = new Set();
  const seal = async o => { const iv = crypto.getRandomValues(new Uint8Array(12)), c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(JSON.stringify(o)))), r = new Uint8Array(12 + c.length); r.set(iv); r.set(c, 12); return r; };
  const open = async b => JSON.parse(dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.slice(0, 12) }, key, b.slice(12))));
  const up = () => status(cl.some(c => c.connected));
  const cl = RELAYS.map(u => {
    const c = mqtt.connect(u, { clientId: 'b' + hex(crypto.getRandomValues(new Uint8Array(9))), clean: true, keepalive: 30, reconnectPeriod: 3000, connectTimeout: 9000, queueQoSZero: false });
    c.on('connect', () => { c.subscribe([base + '/p/+', base + '/e'], { qos: 1 }); up(); }); c.on('close', up); c.on('error', () => {});
    c.on('message', async (t, m) => {
      let o; try { o = await open(new Uint8Array(m)); } catch { return; }
      if (t.endsWith('/e')) { if (seen.has(o.eid)) return; seen.add(o.eid); if (seen.size > 600) seen.delete(seen.values().next().value); event(o); } else state(t.split('/').pop(), o);
    });
    return c;
  });
  const pub = async (t, o, retain) => { const b = await seal(o); cl.forEach(c => { if (c.connected) c.publish(t, b, { qos: 1, retain }); }); };
  return { put: (id, o) => pub(base + '/p/' + id, o, true), send: o => pub(base + '/e', { ...o, eid: hex(crypto.getRandomValues(new Uint8Array(8))) }, false), online: () => cl.some(c => c.connected), wake: () => cl.forEach(c => c.connected || c.reconnect()), close: () => cl.forEach(c => c.end(true)) };
}
