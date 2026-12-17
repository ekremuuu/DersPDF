const DAY=86400000;
const normalize=value=>value.replace(/[\s-]/g,'').toUpperCase();
const seedPattern=/^[A-Z0-9]{10}[A-F0-9]{18}$/;
const replyPattern=/^(?:[A-F0-9]{20}|[A-F0-9]{28})$/;
function formatInviteInput(text,setup){
  const clean=text.replace(/[\u200B-\u200F\u2060\uFEFF]/g,'').replace(/[‐‑‒–—−]/g,'-');
  // A five-group reply can also be the unfinished prefix of a seven-group one.
  const shared=/^[A-Z0-9\s-]*$/i.test(clean)&&normalize(clean).length<=28?null:setup
    ?clean.match(/\b[A-Z0-9]{4}(?:[\s-]*[A-Z0-9]{4}){6}\b/i)
    :clean.match(/\b[A-F0-9]{4}(?:[\s-]*[A-F0-9]{4}){6}\b/i)
      ||clean.match(/\b[A-F0-9]{4}(?:[\s-]*[A-F0-9]{4}){4}\b(?![\s-]*[A-F0-9])/i);
  return (shared?.[0]??clean).replace(/[^a-z0-9]/gi,'').toUpperCase().slice(0,28).replace(/.{4}(?=.)/g,'$&-');
}
function checkInviteInput(kind,input){
  const code=normalize(input);
  if(kind==='receive'&&!seedPattern.test(code))
    throw Error('Güncel uygulamadan 7 gruplu yeni bir davet kodu iste.');
  if(kind==='redeem'&&!replyPattern.test(code))
    throw Error('Doğrulama kodunu kontrol et.');
  return code;
}
const group=value=>value.match(/.{1,4}/g).join('-');
const empty={count:0,until:0};
// Four base36 characters encode major.minor.patch (0..99 per component).
function versionTag(version){
  if(!/^\d{1,2}\.\d{1,2}\.\d{1,2}$/.test(version))throw Error('Uygulama sürümü okunamadı.');
  const [major,minor,patch]=version.split('.').map(Number);
  return (major*10000+minor*100+patch).toString(36).toUpperCase().padStart(4,'0');
}
// Raise this floor in a new release to retire older invitation formats.
const minimum=versionTag('1.1.0');
const supported=tag=>/^[A-Z0-9]{4}$/.test(tag)&&tag>=minimum&&parseInt(tag,36)<=999999;
function clean(data,now){
  const next={...empty,...data};
  for(const key of ['sent','received']){
    if(next[key] && (next[key].end<=now||!supported(next[key].tag)||next[key].protocol!==3)){
      if(key==='received'&&next[key].protocol!==3&&next[key].end>now)delete next.joined;
      delete next[key];
    }
  }
  if(next.until<=now)next.until=0;
  return next;
}
async function change(data,kind,input,now,crypto,version,device,release='local'){
  const state=clean(data,now);
  const hash=async text=>(await crypto.digestStringAsync('SHA-256','derspdf-invite-v3/'+text)).toUpperCase();
  const reply=async(seed,payload)=>group(payload+(await hash('reply/'+seed+'/'+payload)).slice(0,8));
  async function makeReply(seed,token){
    const nonce=(await hash('nonce/'+release+'/'+crypto.randomUUID())).slice(0,8);
    return reply(seed,nonce+token);
  }
  const code=checkInviteInput(kind,input);
  if(kind==='refresh'){
    const pending=state.received;
    if(!pending?.seed||pending.release===release)return state;
    const token=normalize(pending.code).slice(-20,-8);
    state.received={...pending,release,code:await makeReply(pending.seed,token)};
    return state;
  }
  if(!device)throw Error('Cihaz doğrulanamadı. Cihazın kilidini açıp tekrar dene.');
  const owner=(await hash('sender/'+device)).slice(0,8);
  if(kind==='issue'){
    if(state.sent)return state;
    const end=(Math.floor(now/1000)+86400)*1000;
    const tag=versionTag(version);
    if(!supported(tag))throw Error('Davet için uygulamayı güncelle.');
    const body=tag+(end/1000).toString(36).toUpperCase().padStart(6,'0')+
      owner+crypto.randomUUID().slice(0,8).toUpperCase();
    state.sent={protocol:3,tag,end,seed:group(body+(await hash(body)).slice(0,2))};
  }else if(kind==='receive'){
    if(state.joined)throw Error('Bu kurulumda bir davet zaten kullanıldı.');
    const tag=code.slice(0,4);
    if(!supported(tag))throw Error('Desteklenen bir sürümden yeni davet kodu iste.');
    if(!(await hash(code.slice(0,26))).startsWith(code.slice(26)))
      throw Error('Davet kodu doğrulanamadı. Gönderenin güncel kodunu tekrar kopyala.');
    const end=parseInt(code.slice(4,10),36)*1000;
    if(end<=now||end>now+DAY)throw Error('Kodun süresi veya cihaz saati geçersiz.');
    const sender=code.slice(10,18);
    if(sender===owner)throw Error('Kendi davetini kullanamazsın.');
    const token=(await hash('recipient/'+sender+'/'+device)).slice(0,12);
    state.received={protocol:3,tag,end,seed:code,release,code:await makeReply(code,token)};
    state.joined=true;
  }else if(kind==='redeem'){
    if(!state.sent||state.sent.end>now+DAY)
      throw Error('Geçerli bir davetin yok.');
    const seed=normalize(state.sent.seed);
    const token=code.slice(-20,-8);
    if(group(code)!==await reply(seed,code.slice(0,-8)))
      throw Error('Bu doğrulama kodu açık davetinle eşleşmiyor.');
    const seen=state.seen||[];
    if(seen.includes(token))throw Error('Bu cihazdan daha önce davet doğrulandı.');
    state.seen=[...seen,token];
    delete state.sent;
    if(++state.count===3){
      state.count=0;
      state.until=Math.max(state.until,now)+14*DAY;
    }
  }else throw Error('Geçersiz işlem.');
  return state;
}
module.exports={change,checkInviteInput,formatInviteInput,clean,empty};
