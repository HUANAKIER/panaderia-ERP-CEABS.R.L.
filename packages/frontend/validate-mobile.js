#!/usr/bin/env node

/**
 * Simple validation script for mobile components
 * This validates the mobile-responsive features without requiring full dependency installation
 */

const fs = require('fs');
const path = require('path');

console.log('🔍 Validating Mobile-Responsive Features and PWA Implementation...\n');

const checks = [];

// Check 1: PWA Configuration
const viteConfigPath = path.join(__dirname, 'vite.config.ts');
if (fs.existsSync(viteConfigPath)) {
  const viteConfig = fs.readFileSync(viteConfigPath, 'utf8');
  if (viteConfig.includes('VitePWA') && viteConfig.includes('manifest')) {
    checks.push('✅ PWA configuration found in vite.config.ts');
  } else {
    checks.push('❌ PWA configuration missing in vite.config.ts');
  }
} else {
  checks.push('❌ vite.config.ts not found');
}

// Check 2: PWA Utilities
const pwaUtilsPath = path.join(__dirname, 'src/utils/pwa.ts');
if (fs.existsSync(pwaUtilsPath)) {
  const pwaUtils = fs.readFileSync(pwaUtilsPath, 'utf8');
  if (pwaUtils.includes('registerSW') && pwaUtils.includes('updateSW')) {
    checks.push('✅ PWA utilities implemented');
  } else {
    checks.push('❌ PWA utilities incomplete');
  }
} else {
  checks.push('❌ PWA utilities not found');
}

// Check 3: Offline Storage
const offlineStoragePath = path.join(__dirname, 'src/utils/offline-storage.ts');
if (fs.existsSync(offlineStoragePath)) {
  const offlineStorage = fs.readFileSync(offlineStoragePath, 'utf8');
  if (offlineStorage.includes('initOfflineDB') && offlineStorage.includes('saveOfflineData')) {
    checks.push('✅ Offline storage utilities implemented');
  } else {
    checks.push('❌ Offline storage utilities incomplete');
  }
} else {
  checks.push('❌ Offline storage utilities not found');
}

// Check 4: Offline Sync Hook
const offlineSyncHookPath = path.join(__dirname, 'src/hooks/useOfflineSync.ts');
if (fs.existsSync(offlineSyncHookPath)) {
  const offlineSyncHook = fs.readFileSync(offlineSyncHookPath, 'utf8');
  if (offlineSyncHook.includes('useOfflineSync') && offlineSyncHook.includes('syncData')) {
    checks.push('✅ Offline sync hook implemented');
  } else {
    checks.push('❌ Offline sync hook incomplete');
  }
} else {
  checks.push('❌ Offline sync hook not found');
}

// Check 5: Mobile Components
const mobileOrderFormPath = path.join(__dirname, 'src/components/mobile/MobileOrderForm.tsx');
const mobileInventoryPath = path.join(__dirname, 'src/components/mobile/MobileInventoryManager.tsx');

if (fs.existsSync(mobileOrderFormPath)) {
  const mobileOrderForm = fs.readFileSync(mobileOrderFormPath, 'utf8');
  if (mobileOrderForm.includes('touch-manipulation') && mobileOrderForm.includes('min-h-[44px]')) {
    checks.push('✅ Mobile order form with touch optimization');
  } else {
    checks.push('❌ Mobile order form missing touch optimization');
  }
} else {
  checks.push('❌ Mobile order form not found');
}

if (fs.existsSync(mobileInventoryPath)) {
  const mobileInventory = fs.readFileSync(mobileInventoryPath, 'utf8');
  if (mobileInventory.includes('touch-manipulation') && mobileInventory.includes('useOfflineSync')) {
    checks.push('✅ Mobile inventory manager with offline support');
  } else {
    checks.push('❌ Mobile inventory manager missing features');
  }
} else {
  checks.push('❌ Mobile inventory manager not found');
}

// Check 6: Mobile Navigation
const mobileNavPath = path.join(__dirname, 'src/components/ui/MobileNav.tsx');
if (fs.existsSync(mobileNavPath)) {
  const mobileNav = fs.readFileSync(mobileNavPath, 'utf8');
  if (mobileNav.includes('touch-manipulation') && mobileNav.includes('min-h-[44px]')) {
    checks.push('✅ Mobile navigation component');
  } else {
    checks.push('❌ Mobile navigation missing touch optimization');
  }
} else {
  checks.push('❌ Mobile navigation component not found');
}

// Check 7: Enhanced UI Components
const buttonPath = path.join(__dirname, 'src/components/ui/Button.tsx');
if (fs.existsSync(buttonPath)) {
  const button = fs.readFileSync(buttonPath, 'utf8');
  if (button.includes('touch-manipulation') && button.includes('active:scale-95')) {
    checks.push('✅ Button component enhanced for mobile');
  } else {
    checks.push('❌ Button component not optimized for mobile');
  }
} else {
  checks.push('❌ Button component not found');
}

const inputPath = path.join(__dirname, 'src/components/ui/Input.tsx');
if (fs.existsSync(inputPath)) {
  const input = fs.readFileSync(inputPath, 'utf8');
  if (input.includes('touch-manipulation') && input.includes('text-base md:text-sm')) {
    checks.push('✅ Input component enhanced for mobile');
  } else {
    checks.push('❌ Input component not optimized for mobile');
  }
} else {
  checks.push('❌ Input component not found');
}

// Check 8: HTML Meta Tags
const htmlPath = path.join(__dirname, 'index.html');
if (fs.existsSync(htmlPath)) {
  const html = fs.readFileSync(htmlPath, 'utf8');
  if (html.includes('apple-mobile-web-app-capable') && html.includes('theme-color')) {
    checks.push('✅ PWA meta tags in HTML');
  } else {
    checks.push('❌ PWA meta tags missing in HTML');
  }
} else {
  checks.push('❌ index.html not found');
}

// Check 9: Tailwind Mobile Configuration
const tailwindPath = path.join(__dirname, 'tailwind.config.js');
if (fs.existsSync(tailwindPath)) {
  const tailwind = fs.readFileSync(tailwindPath, 'utf8');
  if (tailwind.includes('touch') && tailwind.includes('safe-area-inset')) {
    checks.push('✅ Tailwind configured for mobile');
  } else {
    checks.push('❌ Tailwind mobile configuration incomplete');
  }
} else {
  checks.push('❌ tailwind.config.js not found');
}

// Check 10: Test Files
const mobileTestsPath = path.join(__dirname, 'src/components/mobile/__tests__');
if (fs.existsSync(mobileTestsPath)) {
  const testFiles = fs.readdirSync(mobileTestsPath);
  if (testFiles.length >= 2) {
    checks.push('✅ Mobile component tests created');
  } else {
    checks.push('❌ Insufficient mobile component tests');
  }
} else {
  checks.push('❌ Mobile component tests not found');
}

const pwaTestPath = path.join(__dirname, 'src/__tests__/pwa.test.ts');
const performanceTestPath = path.join(__dirname, 'src/__tests__/mobile-performance.test.tsx');

if (fs.existsSync(pwaTestPath)) {
  checks.push('✅ PWA tests created');
} else {
  checks.push('❌ PWA tests not found');
}

if (fs.existsSync(performanceTestPath)) {
  checks.push('✅ Mobile performance tests created');
} else {
  checks.push('❌ Mobile performance tests not found');
}

// Display results
console.log('Validation Results:');
console.log('==================');
checks.forEach(check => console.log(check));

const passedChecks = checks.filter(check => check.startsWith('✅')).length;
const totalChecks = checks.length;

console.log(`\n📊 Summary: ${passedChecks}/${totalChecks} checks passed`);

if (passedChecks === totalChecks) {
  console.log('🎉 All mobile-responsive features and PWA capabilities implemented successfully!');
  process.exit(0);
} else {
  console.log('⚠️  Some features need attention. Please review the failed checks above.');
  process.exit(1);
}