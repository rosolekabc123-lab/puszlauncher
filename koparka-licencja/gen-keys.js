// Generuje parę kluczy Ed25519. Uruchom: node gen-keys.js
const { generateKeyPairSync } = require('crypto');
const { publicKey, privateKey } = generateKeyPairSync('ed25519');
console.log('KLUCZ PUBLICZNY (wklej do LicenseCheck.java -> PUBLIC_KEY_B64):\n' + publicKey.export({ type: 'spki', format: 'der' }).toString('base64'));
console.log('\nKLUCZ PRYWATNY (wklej TYLKO do sekretu PRIVATE_KEY w Cloudflare, nikomu nie pokazuj):\n' + privateKey.export({ type: 'pkcs8', format: 'der' }).toString('base64'));
