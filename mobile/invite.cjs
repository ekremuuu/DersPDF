const DAY=86400000;
const normalize=value=>value.replace(/[\s-]/g,'').toUpperCase();
const seedPattern=/^[A-Z0-9]{10}[A-F0-9]{10}$/;
const replyPattern=/^[A-F0-9]{12}$/;
function checkInviteInput(kind,input){
  const code=normalize(input);
  if(kind==='receive'&&!seedPattern.test(code)&&!/^[A-Z0-9]{6}[A-F0-9]{10}$/.test(code))
    throw Error('Davet kodunu 4 karakterlik 5 grup halinde gir.');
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
    if(next[key] && (next[key].end<=now||!supported(next[key].tag)))delete next[key];
  }
  if(next.until<=now)next.until=0;
  return next;
}
async function change(data,kind,input,now,crypto,version){
  const state=clean(data,now);
  const hash=async text=>(await crypto.digestStringAsync('SHA-256','derspdf-invite-v2/'+text)).toUpperCase();
  const reply=async seed=>group((await hash('reply/'+seed)).slice(0,12));
  const code=checkInviteInput(kind,input);
  if(kind==='issue'){
    if(state.sent)return state;
    const end=(Math.floor(now/1000)+86400)*1000;
    const tag=versionTag(version);
    if(!supported(tag))throw Error('Davet için uygulamayı güncelle.');
    const body=tag+(end/1000).toString(36).toUpperCase().padStart(6,'0')+
      crypto.randomUUID().slice(0,8).toUpperCase();
    state.sent={tag,end,seed:group(body+(await hash(body)).slice(0,2))};
  }else if(kind==='receive'){
    if(state.joined)throw Error('Bu kurulumda bir davet zaten kullanıldı.');
    const tag=code.slice(0,4);
    if(code.length===16||!supported(tag))throw Error('Desteklenen bir sürümden yeni davet kodu iste.');
    if(!(await hash(code.slice(0,18))).startsWith(code.slice(18)))
      throw Error('Davet kodu doğrulanamadı. Gönderenin güncel kodunu tekrar kopyala.');
    const end=parseInt(code.slice(4,10),36)*1000;
    if(end<=now||end>now+DAY)throw Error('Kodun süresi veya cihaz saati geçersiz.');
    if(state.sent&&normalize(state.sent.seed)===code)throw Error('Kendi davetini kullanamazsın.');
    state.received={tag,end,code:await reply(code)};
    state.joined=true;
  }else if(kind==='redeem'){
    if(!state.sent||state.sent.end>now+DAY)
      throw Error('Geçerli bir davetin yok.');
    if(group(code)!==await reply(normalize(state.sent.seed)))
      throw Error('Bu doğrulama kodu açık davetinle eşleşmiyor.');
    delete state.sent;
    if(++state.count===3){
      state.count=0;
      state.until=Math.max(state.until,now)+14*DAY;
    }
  }else throw Error('Geçersiz işlem.');
  return state;
}
module.exports={change,checkInviteInput,clean,empty};
