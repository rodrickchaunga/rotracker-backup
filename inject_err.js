const fs = require('fs');
const f = './www/index.html';
let html = fs.readFileSync(f, 'utf8');

if (html.includes('Global error reporter')) {
  console.log('Already injected');
  process.exit(0);
}

const inject = `// Global error reporter
window.addEventListener('error', function(ev){
  try{
    var t=document.getElementById('toast');
    if(t){t.textContent='ERR: '+(ev.message||'unknown');t.classList.add('show');clearTimeout(t._tid);t._tid=setTimeout(function(){t.classList.remove('show');},6000);}
  }catch(_){}
});
window.addEventListener('unhandledrejection', function(ev){
  try{
    var t=document.getElementById('toast');
    if(t){t.textContent='REJ: '+((ev.reason&&(ev.reason.message||ev.reason.code))||'unknown');t.classList.add('show');clearTimeout(t._tid);t._tid=setTimeout(function(){t.classList.remove('show');},6000);}
  }catch(_){}
});
`;

const marker = "const BiometricAuth = (window.Capacitor";
if (!html.includes(marker)) {
  console.log('Marker not found!');
  process.exit(1);
}
html = html.replace(marker, inject + marker);
fs.writeFileSync(f, html);
console.log('✅ Error handler injected');
