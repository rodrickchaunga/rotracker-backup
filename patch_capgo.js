const fs = require('fs');
const f = './www/index.html';
let html = fs.readFileSync(f, 'utf8');

const startMarker = "else if(btn.dataset.action==='biometric'){";
const endMarker = "\n});\n\n/* ===== CATEGORIES ===== */";
const sIdx = html.indexOf(startMarker);
const eIdx = html.indexOf(endMarker, sIdx);
if (sIdx === -1 || eIdx === -1) { console.log('❌ markers not found'); process.exit(1); }

const newBlock = `else if(btn.dataset.action==='biometric'){
    (async()=>{
      try{
        const cap = window.Capacitor;
        if(!cap){ toast('Capacitor not ready'); return; }
        const Bio = (cap.Plugins && cap.Plugins.NativeBiometric) || null;
        if(!Bio){ toast('Bio plugin missing'); return; }
        const avail = await Bio.isAvailable();
        if(!avail.isAvailable){
          toast('No fingerprint enrolled: ' + (avail.errorCode || 'unknown'));
          return;
        }
        await Bio.verifyIdentity({
          reason: 'Unlock Rotracker',
          title: 'Unlock Rotracker',
          subtitle: 'Confirm your identity',
          description: '',
          negativeButtonText: 'Cancel',
          maxAttempts: 3
        });
        document.getElementById('lockScreen').classList.add('hidden');
        document.getElementById('homeScreen').classList.add('active');
        renderAll();
      }catch(err){
        const em = (err && (err.message || err.code || err.errorMessage)) || 'Unknown';
        toast('Bio: ' + em);
      }
    })();
  }`;

html = html.slice(0, sIdx) + newBlock + html.slice(eIdx);
fs.writeFileSync(f, html);
console.log('✅ Handler replaced for Capgo plugin');
