#!/usr/bin/env tsx
/**
 * VNX BitLattice RWA Real-World Asset Claim — Plan-only demo.
 */

import {
  AgentRegistry,
  VnxSwarmClient,
  VNX_TOPIC_ORACLE_WORKER,
  VNX_TOPIC_CREATOR_WORKER,
  buildVerificationStageMessage,
  hashPipelineStage,
} from 'hedera-vnx-paid-swarm';
import { fetchRwaClaimBatch, bitlatticeVerifyBatch, computeDomainValue } from '../src/data-adapter.js';
import { createRwaClaimWorkers } from '../src/workers.js';
import { HCS_MESSAGE_TYPE, buildAttestationMessage } from '../src/hcs-publisher.js';

async function main() {
  console.log('╔══════════════════════════════════════════════════════════════╗');
  console.log('║   VNX BitLattice RWA Real-World Asset Claim — Plan Demo      ║');
  console.log('║   Domain: rwa-claim  |  HCS: vnx.rwa.claim.verified         ║');
  console.log('╚══════════════════════════════════════════════════════════════╝\n');

  const registry = new AgentRegistry();
  createRwaClaimWorkers().forEach((w) => registry.register(w as any));
  registry.register(VNX_TOPIC_CREATOR_WORKER as any);
  registry.register(VNX_TOPIC_ORACLE_WORKER as any);

  const client = new VnxSwarmClient({
    accountId: '0.0.9037227',
    privateKey: '0x0000000000000000000000000000000000000000000000000000000000000001',
    network: 'testnet',
    maxHbar: 0.02,
    planOnly: true,
    registry,
  });

  console.log(`Workers registered: ${registry.list().length}`);
  registry.list().forEach((w) => console.log(`  • ${w.name} (${w.specialty}) — ${w.priceHbar} HBAR`));

  console.log('\n─── Fetching RWA claim batch ───');
  const batch = await fetchRwaClaimBatch(1);
  console.log(`  Batch ID:       ${batch.id}`);
  console.log(`  Asset ID:       ${batch.assetId}`);
  console.log(`  Jurisdiction:   ${batch.jurisdiction}`);
  console.log(`  Valuation hash: ${batch.valuationHash.slice(0, 20)}...`);
  console.log(`  Provenance doc: ${batch.provenanceDocHash.slice(0, 20)}...`);
  console.log(`  Data hash:      ${batch.dataHash.slice(0, 20)}...`);

  console.log('\n─── BitLattice verification ───');
  const lattice = bitlatticeVerifyBatch(batch);
  console.log(`  Score:      ${lattice.score.toFixed(4)}`);
  console.log(`  Consistent: ${lattice.consistent}`);
  console.log(`  Violations: ${lattice.violations.length}`);
  console.log(`  Evidence:   ${lattice.evidence}`);

  const { value, calcMethod } = computeDomainValue(batch);
  console.log(`\n─── Domain value ───`);
  console.log(`  Custody events: ${value}`);
  console.log(`  Calc:           ${calcMethod}`);

  console.log('\n─── VNX swarm vote (plan-only) ───');
  const task = `rwa-claim-verify | asset=${batch.assetId} jurisdiction=${batch.jurisdiction} batch=${batch.id} lattice=${lattice.score.toFixed(2)}`;
  const receipt = await client.runTask(task);
  console.log(`  Winner:    ${receipt.selected.name} (${receipt.selected.specialty})`);
  console.log(`  Score:     ${receipt.selected.score.toFixed(4)}`);
  console.log(`  Task hash: ${receipt.taskHash.slice(0, 20)}...`);
  console.log(`  Decision:  ${receipt.decisionHash.slice(0, 20)}...`);

  const verMsg = buildVerificationStageMessage({
    slug: 'rwa-claim',
    batchId: batch.id,
    period: batch.period,
    energyDataHash: batch.dataHash,
    decisionHash: receipt.decisionHash,
    winnerWorker: receipt.selected.workerId,
    verified: lattice.consistent,
    latticeScore: lattice.score,
  });
  const previousStageHash = hashPipelineStage(verMsg);

  console.log('\n─── HCS attestation message (would publish to topic) ───');
  const msg = buildAttestationMessage({
    batchId: batch.id,
    period: batch.period,
    energyDataHash: batch.dataHash,
    decisionHash: receipt.decisionHash,
    winnerWorker: receipt.selected.workerId,
    verified: lattice.consistent,
    previousStageHash,
    assetId: batch.assetId,
    valuationHash: batch.valuationHash,
    custodianAttestation: batch.custodianAttestation,
    kycFlag: lattice.consistent,
  });
  console.log(`  Type:                ${msg.type}`);
  console.log(`  Asset ID:            ${msg.assetId}`);
  console.log(`  Verified:            ${msg.verified}`);
  console.log(`  KYC flag:            ${msg.kycFlag}`);
  console.log(`\n  Full message type: ${HCS_MESSAGE_TYPE}`);
  console.log(`  HCS topic (testnet): 0.0.9227346`);

  console.log('\n╔══════════════════════════════════════════════════════════════╗');
  console.log('║  PLAN-ONLY: No HBAR spent, no HCS published                 ║');
  console.log('║  To run live:  npm run demo:high-tps-driver                 ║');
  console.log('╚══════════════════════════════════════════════════════════════╝');
}

main().catch((e) => { console.error(e); process.exit(1); });
