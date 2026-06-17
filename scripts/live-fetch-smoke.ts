#!/usr/bin/env tsx
import { fetchRwaClaimBatch, bitlatticeVerifyBatch } from '../src/data-adapter.js';

async function main() {
  const batch = await fetchRwaClaimBatch(1);
  const verify = bitlatticeVerifyBatch(batch);
  const live = batch.provenance !== 'stub';
  console.log(
    JSON.stringify(
      {
        domain: 'rwa-claim',
        provenance: batch.provenance,
        assetId: batch.assetId,
        jurisdiction: batch.jurisdiction,
        lattice: verify.score,
        consistent: verify.consistent,
        violations: verify.violations,
        live,
      },
      null,
      2,
    ),
  );
  process.exit(live && verify.consistent ? 0 : 1);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});