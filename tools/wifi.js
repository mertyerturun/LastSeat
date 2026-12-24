import { createServer as createTLS } from 'node:https';
import { readFileSync, existsSync } from 'node:fs';
// Inline the same local vectors on both gate pages without opening asset routes.
const logoPart = name => readFileSync(new URL('../public/'+name+'.svg', import.meta.url), 'utf8');
const brand = `<span role="img" aria-label="LastSeat" style="display:inline-flex;align-items:center;gap:4px">
  ${logoPart('mark').replace('width="64" height="64"', 'width="25" height="25"')}
  ${logoPart('lettering').replace('width="250" height="48"', 'width="90" height="18"')}
</span>`;
const panel = readFileSync(new URL('./scanner.html',import.meta.url), 'utf8').replace('<!--brand-->', brand);
const scanner = readFileSync(new URL('./scanner.js',import.meta.url));
const decoder = readFileSync(new URL(import.meta.resolve('jsqr')));
import { createServer } from 'node:http';
import { networkInterfaces } from 'node:os';
import { isIPv4 } from 'node:net';
import { showInfo } from '../src/boxoffice.js';

const port = 8089;
const appPort=process.env.APP_PORT||'8080';
export function privateAddress(ip) {
  return isIPv4(ip) && /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip);
}

function page(status, screening, seat, token, usedAt, staff, error) {
  const show = showInfo(screening);
  const label = {
    valid: 'Valid ticket', expired: 'Screening started', cancelled: 'Ticket cancelled',
    admitted: 'Giriş onaylandı', used: 'Bilet kullanılmış',
    unknown: 'Ticket not found', offline: 'Unable to verify', ready: 'Ready to scan',
  }[status];
  const color = ['valid','ready','admitted'].includes(status) ? '#8bf4d4' : '#ff9b9b';
  const stamp = usedAt ? new Date(usedAt).toLocaleString('tr-TR',{timeZone:'Europe/Istanbul'}) : '';
  const action = status === 'valid' && staff
    ? `<form method="post" action="/entry?verify=${token}"><button>Girişi onayla</button></form>
      <p>Onaydan sonra bilet iptal edilemez ve tekrar kullanılamaz.</p>`
    : stamp ? `<p>${stamp} · İstanbul</p><p>${status==='used'?'Tekrar giriş yapılamaz.':'İyi seyirler!'}</p>` : '';
  const query = token ? '?verify='+token : '';
  const auth = staff
    ? `<a href="/scanner">Tarama paneli</a><form method="post" action="/logout${query}"><small>GÖREVLİ</small> <button class="quiet">Çıkış yap</button></form>`
    : `<details ${error?'open':''}><summary>Görevli girişi</summary>
       <form method="post" action="/login${query}">
       <label for="code">Tek kullanımlık görevli kodu</label>
       <input id="code" name="code" type="password" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{8}" maxlength="8" required>
       ${error?'<p role="alert">Kod hatalı veya süresi dolmuş. Yeni bir kod deneyin.</p>':''}
       <button>Oturum aç</button></form></details>`;
  const film = show && ['Afterlight', 'Nightshift', 'Sunward'][Number(show.screen)-1];
  const details = show && /^[A-F](10|[1-9])$/.test(seat)
    ? `<p>${film} · ${show.date} · ${show.time}</p><strong>Screen ${show.screen} &nbsp; / &nbsp; Seat ${seat}</strong>` : '';
  return `<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
${staff && status==='valid'?'<meta http-equiv="refresh" content="15">':''}<title>LastSeat · Ticket check</title>
<style>
body{margin:0;min-height:100svh;display:grid;place-items:center;color:#fff;background:radial-gradient(ellipse at top,#303050,transparent 70%),#080813;font:16px system-ui}
main{text-align:center;width:min(90%,420px);background:linear-gradient(145deg,#fff1,transparent);border:1px solid #ffffff30;border-radius:30px;box-shadow:0 25px 80px #0006;padding:42px 0}
small{letter-spacing:.2em;color:#cbcbe1}h1{color:${color};margin:34px 0;font-size:clamp(23px,7vw,34px)}
footer{margin-top:34px;border-top:1px dashed #ffffff40;padding-top:26px}a{color:white;display:inline-block;padding:12px 24px;border-radius:30px;background:#ffffff17;text-decoration:none}
button{background:#8bf4d4;color:#102820;border:0;border-radius:30px;font:bold 17px system-ui;padding:16px 35px;cursor:pointer}
footer p{font-size:14px;color:#cbcbe1;margin:14px auto 20px;max-width:80%}
aside{margin:24px 18px 0;padding-top:20px;border-top:1px solid #ffffff22}
summary,button.quiet{background:none;color:#b6c6ff;cursor:pointer;font-size:15px;padding:8px}
label,input{display:block;margin:14px auto}input{width:10em;letter-spacing:.3em;font-size:21px;background:#11111f;border:1px solid #ffffff40;color:white;padding:12px;text-align:center;border-radius:14px}
[role=alert]{color:#ffacae}
</style><main><div>${brand}</div><small>TICKET CHECK</small><h1>${label}</h1>${details}
<footer>${action}${token?`<a href="/?verify=${token}">Check again</a>`:'Scan a ticket on this Wi-Fi network.'}</footer><aside>${auth}</aside></main></html>`;
}

export function backend(base='http://127.0.0.1:'+appPort) {
  return async (token, confirm, cookie, auth) => {
    const path = auth || !token ? 'staff' : confirm ? 'check-in' : 'verify';
    const response = await fetch(base+'/api/'+path,{
      method: auth || token ? 'POST' : 'GET', redirect:'error',signal:AbortSignal.timeout(4000),
      headers:{'Content-Type':'application/json',cookie},
      body: auth || token ? JSON.stringify(auth || {token}) : undefined
    });
    if(!response.ok && ![400,401,403,409].includes(response.status)) throw Error();
    return {...await response.json(), cookie:response.headers.get('set-cookie')};
  };
}

export function gateway(ip, lookup=backend(), tls) {
  const origin=(tls?'https://':'http://')+ip+':'+(tls?8443:port);
  const create=tls ? (options,handler)=>createTLS({...options,...tls},handler) : createServer;
  const prefix = ip.slice(0, ip.lastIndexOf('.')+1);
  return create({requestTimeout:6000}, async(req,res)=>{
    res.setHeader('Cache-Control','no-store');
    res.setHeader('Referrer-Policy','same-origin');
    res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'self'; connect-src 'self'; img-src blob:; media-src 'self' blob:; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
    const reject = () => {res.writeHead(404);res.end()};
    if (!req.socket.remoteAddress.startsWith(prefix) || req.headers.host !== origin.split('//')[1]) return reject();
    const post = req.method==='POST' && req.headers.origin===origin;
    const session = tls ? /(?:^|;\s*)__Host-ls_gate=([a-f0-9]{64})(?:;|$)/ : /(?:^|;\s*)ls_gate=([a-f0-9]{64})(?:;|$)/;
    const value = req.headers.cookie?.match(session)?.[1];
    const cookie = value ? 'ls_gate='+value : '';
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Permissions-Policy','camera=(self), microphone=()');
    if(req.method==='GET' && ['/scanner','/scanner.js','/decoder.js'].includes(req.url)) {
      try {
        if(!(await lookup(null,false,cookie)).staff) {
          res.writeHead(303,{Location:'/'});
          return res.end();
        }
        res.setHeader('Content-Type',req.url==='/scanner'?'text/html; charset=utf-8':'text/javascript; charset=utf-8');
        return res.end(req.url==='/scanner'?panel:req.url==='/decoder.js'?decoder:scanner);
      } catch { res.writeHead(503); return res.end('Service unavailable'); }
    }
    const match = /^\/(login|logout|entry|scan|admit)?(?:\?verify=([a-f0-9]{32}))?$/.exec(req.url);
    if (!match) return reject();
    const [,action,token] = match;
    if (action ? !post : req.method!=='GET') return reject();
    if (['entry','scan','admit'].includes(action) && !token) return reject();
    if(action==='scan'||action==='admit') {
      res.setHeader('Content-Type','application/json');
      try {
        const result=await lookup(token,action==='admit',cookie);
        if(!result.staff) { res.writeHead(403); return res.end('{}'); }
        const {status,screening,seat,usedAt}=result;
        const show=showInfo(screening);
        const film=show && ['Afterlight','Nightshift','Sunward'][Number(show.screen)-1];
        return res.end(JSON.stringify({status,film,show,seat,usedAt}));
      } catch { res.writeHead(503); return res.end('{}'); }
    }
    res.setHeader('Content-Type','text/html; charset=utf-8');
    try {
      let error=false;
      if(action==='login' || action==='logout') {
        let raw='';
        for await (const chunk of req) {
          raw+=chunk;
          if(raw.length>128) return reject();
        }
        const code = new URLSearchParams(raw).get('code');
        const auth = await lookup(null,false,cookie,{action,code});
        if(auth.cookie && auth.cookie.startsWith('ls_gate=')) {
          const set = tls ? '__Host-'+auth.cookie+'; Secure' : auth.cookie;
          res.writeHead(303,{'Set-Cookie':set,Location:token?'/?verify='+token:action==='login'?'/scanner':'/'});
          return res.end();
        }
        error=true;
        res.statusCode=401;
      }
      const confirm = action==='entry';
      let result = await lookup(token,confirm,cookie);
      if (result.error==='staff_required') {
        res.statusCode=403;
        result = await lookup(token,false,cookie);
      } else if(confirm && result.status!=='admitted') res.statusCode=409;
      res.end(page(token?result.status:'ready',result.screening,result.seat,token,result.usedAt,result.staff,error));
    } catch {
      res.statusCode=503;
      res.end(page('offline',null,null,token));
    }
  });
}

if (import.meta.main) {
  const name = process.argv[2] || 'Wi-Fi';
  const address = () => networkInterfaces()[name]?.find(a=>privateAddress(a.address) && a.netmask==='255.255.255.0')?.address;
  const ip = address();
  if (!ip) throw Error('Select a Wi-Fi interface with a private IPv4 /24 address.');
  const base = 'http://'+ip+':'+port;
  const folder = new URL('../.gate-tls/'+ip+'/',import.meta.url);
  if(existsSync(new URL('gate.pem',folder))) {
    const tls = {key:readFileSync(new URL('gate.key',folder)), cert:readFileSync(new URL('gate.pem',folder))};
    gateway(ip,backend(),tls).listen(8443,ip,()=>console.log('LastSeat camera: https://'+ip+':8443/'));
  }
  const server = gateway(ip);
  server.listen(port,ip,()=>{
    // Only the desktop ticket wallet can discover the LAN address.
    createServer((req,res)=>{
      if(req.url!=='/wifi' || req.method!=='GET' || !['http://127.0.0.1:'+appPort,'http://localhost:'+appPort].includes(req.headers.origin)){
        res.writeHead(404);return res.end();
      }
      res.writeHead(200,{'Cache-Control':'no-store','Access-Control-Allow-Origin':req.headers.origin,'Content-Type':'text/plain'});
      res.end(base);
    }).listen(port,'127.0.0.1',()=>console.log('LastSeat ticket check: '+base));
  });
  setInterval(()=>{if(address()!==ip) process.exit(0)},5000);
}
