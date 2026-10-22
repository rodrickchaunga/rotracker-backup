const fs = require('fs');
const f = './www/index.html';
let html = fs.readFileSync(f, 'utf8');

// Match the whole biometric else-if block
const startMarker = "else if(btn.dataset.action==='biometric'){";
const endMarker = "\n});\n\n/* ===== CATEGORIES ===== */";
const sIdx = html.indexOf(startMarker);
const eIdx = html.indexOf(endMarker, sIdx);

if (sIdx === -1 || eIdx === -1) {
  console.log('❌ markers not found');
  process.exit(1);
}

const newBlock = `else if(btn.dataset.action==='biometric'){
    (async()=>{
      try{
        const cap = window.Capacitor;
        if(!cap){ toast('Capacitor not ready'); return; }
        const BA = (cap.Plugins && cap.Plugins.BiometricAuth) || null;
        if(!BA){
          const names = cap.Plugins ? Object.keys(cap.Plugins).join(',') : 'none';
          toast('Plugins: ' + names);
          return;
        }
        // Try authenticate directly — checkBiometry may not exist in v10
        if(typeof BA.authenticate !== 'function'){
          const m = Object.keys(BA).join(',') || 'none';
          toast('BA methods: ' + m);
          return;
        }
        await BA.authenticate({
          reason: 'Unlock Rotracker',
          cancelTitle: 'Cancel',
          allowDeviceCredential: false,
          iosFallbackTitle: 'Use PIN',
          androidTitle: 'Unlock Rotracker',
          androidSubtitle: 'Confirm your identity'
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
console.log('✅ Handler replaced');
