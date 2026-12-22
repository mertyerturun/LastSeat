const $ = id => document.getElementById(id);
const video = document.querySelector('video');
const frame = document.querySelector('.frame');
const canvas = document.createElement('canvas');
const ctx = canvas.getContext('2d',{willReadFrequently:true});
let stream, timer, token, last, busy=false, count=0, misses=0, generation=0;
const live = window.isSecureContext && navigator.mediaDevices?.getUserMedia;
if(!live){
  $('start').hidden=true;
  $('notice').textContent='Canlı kamera için güvenilir HTTPS gerekir. Burada “Fotoğrafla tara” ile devam edebilirsin.';
}
function result(title,info,state=''){
  $('title').textContent=title;
  $('info').textContent=info;
  $('title').parentElement.dataset.state=state;
  $('confirm').hidden=state!=='valid';
  $('next').hidden=!token && state!=='bad';
}
function stop(){
  generation++;
  clearInterval(timer);
  stream?.getTracks().forEach(t=>t.stop());
  video.srcObject=null;
  stream=null;
  frame.classList.remove('live');
  $('start').textContent='Kamerayı aç';
}
function next(){
  token=null;
  result('Bilet bekleniyor','Giriş için her bileti ayrıca onayla.');
}
$('next').onclick=next;
$('confirm').onclick=()=>check(true);
async function check(confirm){
  if(!token || busy) return;
  busy=true;
  const current=token;
  $('next').disabled=$('confirm').disabled=true;
  try{
    const response=await fetch((confirm?'/admit':'/scan')+'?verify='+current,{
      method:'POST',signal:AbortSignal.timeout(7000),redirect:'error'
    });
    if(response.status===403){stop();location.replace('/');return}
    if(!response.ok) throw Error();
    const {status,film,show,seat,usedAt}=await response.json();
    const details=show ? film+' · '+show.date+' · '+show.time+'\nSalon '+show.screen+' · Koltuk '+seat : seat?'Koltuk '+seat:'';
    if(status==='valid'){
      result('Geçerli bilet',details+'\nOnaydan sonra iptal edilemez.','valid');
    }else if(status==='admitted'){
      $('count').textContent=++count+' giriş';
      result('Giriş onaylandı',details+'\nSıradaki bileti okutabilirsin.','admitted');
      token=null;
      $('next').hidden=true;
    }else{
      const labels={cancelled:'Bilet iptal edilmiş',used:'Bilet kullanılmış',expired:'Seans başlamış'};
      result(labels[status] || 'Bilet bulunamadı',details+(usedAt?'\n'+new Date(usedAt).toLocaleString('tr-TR',{timeZone:'Europe/Istanbul'}):''),'bad');
    }
  }catch{
    result('Durum doğrulanamadı','Bağlantıyı kontrol et ve aynı bileti tekrar okut.','bad');
    last=null;
  }finally{
    busy=false;
    $('next').disabled=$('confirm').disabled=false;
  }
}
function read(image,w,h,photo=false){
  if(busy || token || !w || !h) return;
  const scale=Math.min(1,(photo?1450:720)/Math.max(w,h));
  canvas.width=Math.round(w*scale);
  canvas.height=Math.round(h*scale);
  ctx.drawImage(image,0,0,canvas.width,canvas.height);
  const pixels=ctx.getImageData(0,0,canvas.width,canvas.height);
  const code=jsQR(pixels.data,pixels.width,pixels.height,{inversionAttempts:'dontInvert'})?.data;
  if(!code){
    if(++misses>=5) last=null;
    if(photo) result('QR okunamadı','Bileti yakından ve net bir şekilde tekrar çek.','bad');
    return;
  }
  misses=0;
  const value=/^https?:\/\/[a-z0-9.:-]+\/\?verify=([a-f0-9]{32})$/.exec(code)?.[1];
  if(!value){ result('Geçersiz QR','LastSeat biletini okut.','bad');return }
  if(!photo && value===last) return;
  last=token=value;
  void check(false);
}
$('start').onclick=async()=>{
  if(stream){stop();return}
  const id=++generation;
  $('start').disabled=true;
  try{
    const camera=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1280}},audio:false});
    if(id!==generation){camera.getTracks().forEach(t=>t.stop());return}
    stream=camera;
    video.srcObject=camera;
    await video.play();
    if(id!==generation) return;
    $('start').textContent='Kamerayı kapat';
    frame.classList.add('live');
    $('notice').textContent='Okunan bilet onay beklerken tarama duraklar.';
    timer=setInterval(()=>{
      if(video.readyState>=2) read(video,video.videoWidth,video.videoHeight);
    },200);
  }catch{
    stop();
    $('notice').textContent='Kamera açılamadı. Kamera iznini kontrol et veya fotoğrafla tara.';
  }finally{$('start').disabled=false}
};
$('photo').onclick=e=>{if(busy || token) e.preventDefault()};
$('photo').onchange=async e=>{
  const file=e.target.files[0];
  e.target.value='';
  if(!file) return;
  const url=URL.createObjectURL(file);
  try{
    const image=new Image();
    image.src=url;
    await image.decode();
    read(image,image.naturalWidth,image.naturalHeight,true);
  }catch{result('Fotoğraf okunamadı','Yeniden dene.','bad')}
  finally{URL.revokeObjectURL(url)}
};
window.addEventListener('pagehide',stop);
document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()});
