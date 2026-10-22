const fs = require('fs');
const file = './www/index.html';
let html = fs.readFileSync(file, 'utf8');

// Timestamped backup
const backup = file + '.pre_bio_' + Date.now();
fs.copyFileSync(file, backup);
console.log('📦 Backup:', backup);

// ============ PATCH 1: Fix plugin registration ============
const oldReg = `const BiometricAuth = window.Capacitor?.registerPlugin
  ? window.Capacitor.registerPlugin('BiometricAuth')
  : null;`;
const newReg = `const BiometricAuth = (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.BiometricAuth) || null;`;

if(html.includes(oldReg)){
  html = html.replace(oldReg, newReg);
  console.log('✅ Patch 1: plugin registration FIXED');
}else{
  console.log('⚠️  Patch 1: not found (already fixed?)');
}

// ============ PATCH 2: Fix biometric click handler ============
const startMarker = `else if(btn.dataset.action==='biometric'){`;
const endMarker = `});\n}\n});`;

const startIdx = html.indexOf(startMarker);
if(startIdx !== -1){
  // Find the matching close for the outer `else if` block
  // The block ends right before the final `});` that closes the pinPad listener
  const searchFrom = startIdx + startMarker.length;
  const endIdx = html.indexOf(endMarker, searchFrom);
  if(endIdx !== -1){
    const blockEnd = endIdx + endMarker.length;
    const newHandler = `else if(btn.dataset.action==='biometric'){
    if(!BiometricAuth){
      toast('Biometric unlock unavailable on this device');
      return;
    }
    (async()=>{
      try{
        const check = await BiometricAuth.checkBiometry();
        if(!check.isAvailable){
          toast('No fingerprint or face enrolled on this device');
          return;
        }
        await BiometricAuth.authenticate({
          reason:'Unlock Rotracker',
          cancelTitle:'Cancel',
          allowDeviceCredential:false,
          iosFallbackTitle:'Use PIN',
          androidTitle:'Unlock Rotracker',
          androidSubtitle:'Confirm your identity'
        });
        document.getElementById('lockScreen').classList.add('hidden');
        document.getElementById('homeScreen').classList.add('active');
        renderAll();
      }catch(err){
        console.error('Biometric error:',err);
        const msg = (err && (err.message||err.code)) || 'Unknown';
        if(!String(msg).toLowerCase().includes('cancel')){
          toast('Biometric failed: ' + msg);
        }
      }
    })();
  }
}
});`;
    html = html.slice(0, startIdx) + newHandler + html.slice(blockEnd);
    console.log('✅ Patch 2: biometric handler UPGRADED');
  }else{
    console.log('⚠️  Patch 2: end marker not found');
  }
}else{
  console.log('⚠️  Patch 2: start marker not found (already fixed?)');
}

fs.writeFileSync(file, html);
console.log('🎉 Done.');
