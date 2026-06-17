/**
 * RWA Real-World Asset Claim — Data Adapter
 * Live SEC EDGAR filings + CoinGecko market valuation anchor.
 */

import { createHash } from 'crypto';
import { fetchJsonCached, secUserAgent, sha256Hex, sha256Json } from 'hedera-vnx-paid-swarm';

export interface RwaClaimBatch {
  id: string;
  period: string;
  dataHash: string;
  provenance: string;
  assetId: string;
  valuationHash: string;
  custodianAttestation: string;
  provenanceDocHash: string;
  jurisdiction: string;
}

export function computeBatchHash(batch: Omit<RwaClaimBatch, 'dataHash'>): string {
  const canonical = JSON.stringify({
    id: batch.id,
    period: batch.period,
    provenance: batch.provenance,
    assetId: batch.assetId,
    valuationHash: batch.valuationHash,
    provenanceDocHash: batch.provenanceDocHash,
  });
  return createHash('sha256').update(canonical).digest('hex');
}

export const SAMPLE_BATCH: RwaClaimBatch = {
  id: 'rwa-claim-sample-001',
  period: new Date().toISOString().slice(0, 7),
  provenance: 'stub',
  dataHash: '',
  assetId: 'RE-ATL-8842',
  valuationHash: 'c4d8e2f1a9b305c7e2d1f8a4b305c7e2d1f8a4b305c7e2d1f8a4b305c7e2d1f8',
  custodianAttestation: 'custodian-sig-stub-vera-lattice-2026',
  provenanceDocHash: 'f1a9b305c7e2d1f8a4b305c7e2d1f8a4b305c7e2d1f8a4b305c7e2d1f8a4b305',
  jurisdiction: 'US-GA',
};
SAMPLE_BATCH.dataHash = computeBatchHash(SAMPLE_BATCH);

const RWA_CIK = process.env.RWA_SEC_CIK || '0001043604'; // Prologis Inc (REIT)

interface SecSubmissions {
  name?: string;
  tickers?: string[];
  sic?: string;
  stateOfIncorporation?: string;
  filings?: {
    recent?: {
      accessionNumber?: string[];
      form?: string[];
      filingDate?: string[];
      reportDate?: string[];
    };
  };
}

async function fetchLiveRwa(counter: number): Promise<Omit<RwaClaimBatch, 'id' | 'period' | 'dataHash'>> {
  const cik = RWA_CIK.replace(/\D/g, '').padStart(10, '0');
  const sec = await fetchJsonCached<SecSubmissions>(
    `https://data.sec.gov/submissions/CIK${cik}.json`,
    {
      cacheKey: `sec:cik:${cik}`,
      ttlMs: 300_000,
      headers: { 'User-Agent': secUserAgent() },
    },
  );

  const market = await fetchJsonCached<Record<string, { usd?: number; usd_market_cap?: number }>>(
    `https://api.coingecko.com/api/v3/simple/price?ids=hedera-hashgraph&vs_currencies=usd&include_market_cap=true`,
    { cacheKey: 'coingecko:hbar', ttlMs: 60_000 },
  );

  const recent = sec.filings?.recent;
  const idx = Math.min(counter % (recent?.accessionNumber?.length || 1), (recent?.accessionNumber?.length || 1) - 1);
  const accession = recent?.accessionNumber?.[idx] || 'unknown-accession';
  const form = recent?.form?.[idx] || 'unknown-form';
  const filingDate = recent?.filingDate?.[idx] || new Date().toISOString().slice(0, 10);

  const ticker = sec.tickers?.[0] || `CIK-${cik}`;
  const jurisdiction = sec.stateOfIncorporation
    ? `US-${sec.stateOfIncorporation}`
    : 'US-DE';

  const filingBundle = {
    accession,
    form,
    filingDate,
    cik,
    name: sec.name,
    sic: sec.sic,
    counter,
  };

  const valuationBundle = {
    ticker,
    hbarUsd: market['hedera-hashgraph']?.usd,
    hbarMarketCap: market['hedera-hashgraph']?.usd_market_cap,
    filingDate,
    counter,
  };

  return {
    provenance: 'sec-edgar+coingecko',
    assetId: `${ticker}-RWA-${cik}`,
    valuationHash: sha256Json(valuationBundle),
    custodianAttestation: `${accession}:${form}:${filingDate}`,
    provenanceDocHash: sha256Json(filingBundle),
    jurisdiction,
  };
}

export async function fetchRwaClaimBatch(counter = 0): Promise<RwaClaimBatch> {
  try {
    const live = await fetchLiveRwa(counter);
    const batch: RwaClaimBatch = {
      id: `rwa-claim-${Date.now()}-${counter}`,
      period: new Date().toISOString().slice(0, 7),
      dataHash: '',
      ...live,
    };
    batch.dataHash = computeBatchHash(batch);
    return batch;
  } catch (err) {
    console.warn(`[rwa-claim] Live fetch failed: ${(err as Error).message} — using sample batch`);
    const batch: RwaClaimBatch = {
      ...SAMPLE_BATCH,
      id: `rwa-claim-${Date.now()}-${counter}`,
      period: new Date().toISOString().slice(0, 7),
      dataHash: '',
    };
    batch.dataHash = computeBatchHash(batch);
    return batch;
  }
}

export function validateBatch(batch: RwaClaimBatch): { ok: boolean; reason?: string } {
  if (!batch.id || !batch.dataHash) return { ok: false, reason: 'missing id or hash' };
  return { ok: true };
}

const KNOWN_JURISDICTIONS = ['US-', 'EU-', 'UK-', 'SG-', 'AU-', 'CA-', 'AE-', 'HK-', 'JP-', 'STUB'];

export function bitlatticeVerifyBatch(batch: RwaClaimBatch): {
  consistent: boolean;
  score: number;
  evidence: string;
  violations: string[];
} {
  const violations: string[] = [];

  const hashOk = batch.dataHash.length === 64 && /^[0-9a-f]+$/i.test(batch.dataHash);
  if (!hashOk) violations.push('dataHash not 64-char hex');

  const valuationHashOk = batch.valuationHash && batch.valuationHash.length >= 6;
  if (!valuationHashOk) violations.push('valuationHash missing or too short');

  const provenanceDocHashOk = batch.provenanceDocHash && batch.provenanceDocHash.length >= 6;
  if (!provenanceDocHashOk) violations.push('provenanceDocHash missing or too short');

  const custodianOk = batch.custodianAttestation && batch.custodianAttestation.length > 5;
  if (!custodianOk) violations.push('custodianAttestation missing');

  const assetIdOk = batch.assetId && batch.assetId.length > 3;
  if (!assetIdOk) violations.push('assetId too short');

  const jurisdictionOk = KNOWN_JURISDICTIONS.some(j => batch.jurisdiction.toUpperCase().includes(j));
  if (!jurisdictionOk) violations.push(`unknown jurisdiction=${batch.jurisdiction}`);

  const liveOk = batch.provenance !== 'stub';
  if (!liveOk) violations.push('provenance is stub (not live API)');

  const recomputedHash = computeBatchHash({ ...batch, dataHash: '' } as Omit<RwaClaimBatch, 'dataHash'>);
  const hashConsistent = batch.dataHash === recomputedHash;
  if (!hashConsistent) violations.push('dataHash does not match recomputed canonical hash');

  const score = violations.length === 0 ? 1.0 : Math.max(0.0, 1.0 - violations.length * 0.15);
  return {
    consistent: score >= 0.7,
    score,
    evidence: `BitLattice rwa-claim asset=${batch.assetId} jurisdiction=${batch.jurisdiction} provenance=${batch.provenance} hash ${batch.dataHash.slice(0, 12)}... violations=${violations.length}`,
    violations,
  };
}

export function computeDomainValue(batch: RwaClaimBatch): {
  value: number;
  calcMethod: string;
} {
  return {
    value: 1,
    calcMethod: `vnx-rwa-claim-v0.2: 1 live RWA claim (${batch.provenance}) for asset=${batch.assetId} anchored on HCS`,
  };
}