// Static site: publish docs/index.html, icon.png, duri.png, app-ads.txt and legal/ at the host root.
const fs=require('node:fs'),path=require('node:path');
const {readLegalConfig,resolvePolicies}=require('../mobile/legal-content.cjs');
const docs=resolvePolicies(readLegalConfig(process.env));
const out=path.join(__dirname,'../docs/legal');
fs.mkdirSync(out,{recursive:true});
const esc=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
for(const [id,{title,sections}] of Object.entries(docs)){
  const html=`<!doctype html><html lang="tr"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>DersPDF · ${esc(title)}</title><style>body{max-width:44rem;margin:auto;padding:2rem 1rem;font:1rem/1.65 system-ui;color:#261b2e;background:#faf7f2}a{color:#59258d}h1,h2{line-height:1.25}h2{font-size:1.2rem;margin-top:2rem}</style><nav><a href="privacy.html">Gizlilik ve KVKK</a> · <a href="terms.html">Kullanım şartları</a></nav><main><p>DersPDF</p><h1>${esc(title)}</h1>${sections.map(([h,p])=>`<h2>${esc(h)}</h2><p>${esc(p)}</p>`).join('\n')}</main><footer><a href="mailto:aliciekrem007@gmail.com">DersPDF desteğine yaz</a></footer></html>\n`;
  fs.writeFileSync(path.join(out,id+'.html'),html);
}
