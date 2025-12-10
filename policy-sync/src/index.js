require('dotenv').config();
const { createClient } = require('@supabase/supabase-js');
const fetch = require('node-fetch');

/**
 * OPA Policy Sync Service
 * Periodically syncs policies from Supabase to OPA
 */

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_KEY;
const OPA_URL = process.env.OPA_URL || 'http://localhost:8181';
const SYNC_INTERVAL = parseInt(process.env.SYNC_INTERVAL || '60000'); // 60 seconds

let supabase;

function initSupabase() {
  if (!SUPABASE_URL || !SUPABASE_KEY) {
    console.error('❌ Supabase credentials not configured');
    process.exit(1);
  }
  supabase = createClient(SUPABASE_URL, SUPABASE_KEY);
  console.log('✅ Supabase client initialized');
}

/**
 * Fetch active policies from Supabase
 */
async function fetchPolicies() {
  const { data, error } = await supabase
    .from('policies')
    .select('*')
    .eq('active', true);

  if (error) {
    throw new Error(`Failed to fetch policies: ${error.message}`);
  }

  return data;
}

/**
 * Upload policy to OPA
 */
async function uploadPolicyToOPA(policy) {
  const policyPath = `/v1/policies/${policy.org_id}/${policy.id}`;
  
  try {
    const response = await fetch(`${OPA_URL}${policyPath}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'text/plain'
      },
      body: policy.rego
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`OPA upload failed: ${response.status} - ${errorText}`);
    }

    console.log(`  ✅ Uploaded policy: ${policy.name} (${policy.id})`);
    return true;

  } catch (error) {
    console.error(`  ❌ Failed to upload policy ${policy.name}:`, error.message);
    return false;
  }
}

/**
 * Sync all policies to OPA
 */
async function syncPolicies() {
  console.log('\n🔄 Starting policy sync...');
  
  try {
    const policies = await fetchPolicies();
    console.log(`📋 Found ${policies.length} active policies`);

    let successCount = 0;
    let failCount = 0;

    for (const policy of policies) {
      const success = await uploadPolicyToOPA(policy);
      if (success) {
        successCount++;
      } else {
        failCount++;
      }
    }

    console.log(`\n✨ Sync complete: ${successCount} succeeded, ${failCount} failed`);
    console.log(`⏰ Next sync in ${SYNC_INTERVAL / 1000} seconds\n`);

  } catch (error) {
    console.error('❌ Sync failed:', error.message);
  }
}

/**
 * Check OPA health
 */
async function checkOPAHealth() {
  try {
    const response = await fetch(`${OPA_URL}/health`);
    if (response.ok) {
      console.log('✅ OPA is healthy');
      return true;
    }
  } catch (error) {
    console.error('⚠️  OPA health check failed:', error.message);
  }
  return false;
}

/**
 * Main function
 */
async function main() {
  console.log('🚀 UATB Policy Sync Service');
  console.log('='.repeat(50));
  console.log(`OPA URL: ${OPA_URL}`);
  console.log(`Sync Interval: ${SYNC_INTERVAL / 1000}s`);
  console.log('='.repeat(50));

  initSupabase();

  // Check OPA health
  const opaHealthy = await checkOPAHealth();
  if (!opaHealthy) {
    console.warn('⚠️  OPA may not be running. Continuing anyway...');
  }

  // Initial sync
  await syncPolicies();

  // Set up periodic sync
  setInterval(syncPolicies, SYNC_INTERVAL);
}

// Handle graceful shutdown
process.on('SIGINT', () => {
  console.log('\n👋 Shutting down policy sync service...');
  process.exit(0);
});

process.on('SIGTERM', () => {
  console.log('\n👋 Shutting down policy sync service...');
  process.exit(0);
});

main().catch(error => {
  console.error('Fatal error:', error);
  process.exit(1);
});
