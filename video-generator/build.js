#!/usr/bin/env node

import { execSync } from 'child_process';
import { readFileSync, writeFileSync } from 'fs';
import path from 'path';

console.log('🔨 Building TypeScript project...');

// Compiler TypeScript
try {
  execSync('npx tsc', { stdio: 'inherit' });
  console.log('✅ TypeScript compilation successful');
} catch (error) {
  console.error('❌ TypeScript compilation failed');
  process.exit(1);
}

// Rendre le fichier principal exécutable
const mainFile = './dist/main.js';
try {
  let content = readFileSync(mainFile, 'utf8');
  
  // Ajouter le shebang si pas présent
  if (!content.startsWith('#!/usr/bin/env node')) {
    content = '#!/usr/bin/env node\n' + content;
    writeFileSync(mainFile, content);
  }
  
  // Rendre exécutable
  execSync(`chmod +x ${mainFile}`);
  console.log('✅ Main file made executable');
} catch (error) {
  console.warn('⚠️  Could not make main file executable:', error.message);
}

console.log('🎉 Build completed successfully!');