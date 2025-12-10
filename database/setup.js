#!/usr/bin/env node

/**
 * Database setup script for UATB
 * Reads schema.sql and seed.sql and provides instructions for Supabase setup
 */

const fs = require('fs');
const path = require('path');

console.log('='.repeat(60));
console.log('UATB Database Setup');
console.log('='.repeat(60));
console.log();

const schemaPath = path.join(__dirname, 'schema.sql');
const seedPath = path.join(__dirname, 'seed.sql');

// Check if files exist
if (!fs.existsSync(schemaPath)) {
  console.error('❌ Error: schema.sql not found');
  process.exit(1);
}

if (!fs.existsSync(seedPath)) {
  console.error('❌ Error: seed.sql not found');
  process.exit(1);
}

console.log('✅ Found database files:');
console.log(`   - ${schemaPath}`);
console.log(`   - ${seedPath}`);
console.log();

console.log('📋 Setup Instructions:');
console.log();
console.log('1. Go to your Supabase project dashboard');
console.log('   https://app.supabase.com/project/YOUR_PROJECT/editor');
console.log();
console.log('2. Navigate to the SQL Editor');
console.log();
console.log('3. Copy and run the contents of schema.sql:');
console.log(`   File: ${schemaPath}`);
console.log();
console.log('4. (Optional) Copy and run the contents of seed.sql for sample data:');
console.log(`   File: ${seedPath}`);
console.log();
console.log('5. Update your .env file with Supabase credentials:');
console.log('   - SUPABASE_URL');
console.log('   - SUPABASE_ANON_KEY');
console.log('   - SUPABASE_SERVICE_KEY');
console.log();

console.log('📊 Database Schema Overview:');
console.log();
console.log('Tables created:');
console.log('  • orgs              - Organizations/tenants');
console.log('  • users             - Users mapped from Auth0');
console.log('  • agents            - Deployed agents/sidecars');
console.log('  • vendors           - External API vendors');
console.log('  • policies          - OPA policies');
console.log('  • policy_snapshots  - Immutable policy versions');
console.log('  • attestation_keys  - Public keys for verification');
console.log('  • events            - API call events');
console.log('  • remediations      - Remediation actions');
console.log('  • audit_logs        - System audit trail');
console.log();

console.log('🔒 Security Features:');
console.log('  • Row Level Security (RLS) enabled on all tables');
console.log('  • Automatic updated_at triggers');
console.log('  • Indexed for performance');
console.log();

console.log('💡 Quick Copy Commands:');
console.log();

if (process.platform === 'win32') {
  console.log('Windows (PowerShell):');
  console.log(`  Get-Content "${schemaPath}" | Set-Clipboard`);
  console.log(`  Get-Content "${seedPath}" | Set-Clipboard`);
} else if (process.platform === 'darwin') {
  console.log('macOS:');
  console.log(`  cat "${schemaPath}" | pbcopy`);
  console.log(`  cat "${seedPath}" | pbcopy`);
} else {
  console.log('Linux:');
  console.log(`  cat "${schemaPath}" | xclip -selection clipboard`);
  console.log(`  cat "${seedPath}" | xclip -selection clipboard`);
}

console.log();
console.log('='.repeat(60));
console.log('✨ Ready to set up your database!');
console.log('='.repeat(60));
