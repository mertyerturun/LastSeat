import test from 'node:test';
import assert from 'node:assert/strict';
import { gateway, privateAddress } from '../tools/wifi.js';

test('Wi-Fi checker requires an explicit same-origin entry POST and rejects unrelated routes', async t => {
  for (const ip of ['0.0.0.0','8.8.8.8','172.32.1.1','127.0.0.1']) assert.equal(privateAddress(ip),false);
  assert.equal(privateAddress('192.168.50.20'),true);
  const token = 'a'.repeat(32);
  let status = 'valid';
  const key = 'ls_gate='+'a'.repeat(64);
  const app = gateway('127.0.0.1', async (value,confirm,cookie) => {
    if (!value) return {staff:cookie===key};
    if(confirm && cookie!==key) return {error:'staff_required'};
    assert.equal(value,token);
    if (confirm && status === 'valid') {
      status = 'used';
      return {status:'admitted',usedAt:Date.now()};
    }
    return {status,staff:cookie===key, screening:'cinema-2026-12-25-s0-ls03', seat:'B3'};
  });
  await new Promise(resolve=>app.listen(0,'127.0.0.1',resolve));
  t.after(()=>app.close());
  const request = (path, method='GET',host='127.0.0.1:8089',origin='http://example.org',cookie='') => new Promise((resolve,reject)=>{
    import('node:http').then(({request})=>{
      request({host:'127.0.0.1',port:app.address().port,path,method,headers:{host,origin,cookie}},r=>{
        let body='';
        r.on('data',chunk=>body+=chunk);
        r.on('end',()=>resolve({body,code:r.statusCode}));
      }).on('error',reject).end();
    });
  });
  const path='/?verify='+token;
  assert.equal((await request('/scanner')).code,303);
  assert.match((await request('/scanner','GET',undefined,undefined,key)).body,/Tarama paneli/);
  const scan=(action,cookie)=>request('/'+action+path.slice(1),'POST',undefined,'http://127.0.0.1:8089',cookie);
  assert.equal((await scan('scan','')).code,403);
  assert.equal((await scan('admit','')).code,403);
  const reading = JSON.parse((await scan('scan',key)).body);
  assert.equal(reading.status,'valid');
  assert.equal(reading.seat,'B3');
  assert.equal(reading.film,'Sunward');
  assert.equal((await request('/admit'+path.slice(1),'GET')).code,404);
  assert.match((await request(path)).body,/Valid ticket.*Sunward.*Seat B3/);
  assert.doesNotMatch((await request(path)).body,/Girişi onayla/);
  assert.match((await request(path)).body,/Görevli girişi/);
  assert.match((await request(path,'GET',undefined,undefined,key)).body,/Girişi onayla/);
  const entry = '/entry?verify='+token;
  assert.equal((await request(entry)).code,404);
  assert.equal((await request(entry,'POST')).code,404);
  assert.equal((await request(entry,'POST',undefined,'http://127.0.0.1:8089')).code,403);
  const admit = ()=>request(entry,'POST',undefined,'http://127.0.0.1:8089',key);
  assert.match((await admit()).body,/Giriş onaylandı/);
  assert.equal((await admit()).code,409);
  assert.equal(JSON.parse((await scan('admit',key)).body).status,'used');
  assert.match((await request(path)).body,/Bilet kullanılmış/);
  assert.doesNotMatch((await request(path)).body,/Girişi onayla/);
  status='cancelled';
  assert.match((await request(path)).body,/Ticket cancelled/);
  for(const route of ['/api/account','/api/bookings','/metrics','/?verify=invalid','/wifi'])
    assert.equal((await request(route)).code,404);
  assert.equal((await request(path,'POST')).code,404);
  assert.equal((await request(path,'GET','example.org')).code,404);
});
