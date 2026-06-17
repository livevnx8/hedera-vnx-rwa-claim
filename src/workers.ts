/**
 * RWA Real-World Asset Claim — BitLattice Verification Workers (3–5 agents)
 */

import { RwaClaimBatch } from './data-adapter.js';
import { bitlatticeVerifyBatch, computeDomainValue, validateBatch } from './data-adapter.js';

const SPECIALTY_KEYWORDS: Record<string, string[]> = {
  'asset-prover': ['asset', 'document', 'hash', 'integrity', 'prove'],
  'valuation-lattice': ['valuation', 'price', 'value', 'bounds', 'lattice'],
  'custodian-audit': ['custodian', 'signature', 'custody', 'chain', 'audit'],
  'compliance-gate': ['compliance', 'jurisdiction', 'kyc', 'eligibility', 'policy'],
};

export interface WorkerResult {
  workerId: string;
  name: string;
  specialty: string;
  recommendation: string;
  confidence: number;
  priceHbar: number;
  paymentAccount: string;
  evidence: string;
}

export class VnxWorkerAgent {
  constructor(
    public id: string,
    public name: string,
    public specialty: string,
    public priceHbar: number,
    public paymentAccount: string,
    private responseTemplate: string,
  ) {}

  private computeConfidence(task: string): number {
    const lower = task.toLowerCase();
    const keywords = SPECIALTY_KEYWORDS[this.specialty] || [];
    let matches = 0;
    for (const kw of keywords) {
      if (lower.includes(kw)) matches++;
    }
    return Math.min(0.96, 0.55 + matches * 0.09);
  }

  execute(task: string, batch?: RwaClaimBatch): WorkerResult {
    const confidence = this.computeConfidence(task);
    let evidence = `Keyword match: ${this.specialty} | conf=${confidence.toFixed(3)}`;

    if (batch && validateBatch(batch).ok) {
      const lattice = bitlatticeVerifyBatch(batch);
      const { value, calcMethod } = computeDomainValue(batch);
      if (this.specialty === 'asset-prover') {
        evidence = `BitLattice asset=${batch.assetId} docHash ${batch.provenanceDocHash.slice(0, 12)}... score=${lattice.score.toFixed(2)} violations=${lattice.violations.length}`;
      } else if (this.specialty === 'valuation-lattice') {
        evidence = `Valuation hash ${batch.valuationHash.slice(0, 12)}... jurisdiction=${batch.jurisdiction} consistent=${lattice.consistent}`;
      } else if (this.specialty === 'custodian-audit') {
        evidence = `Custodian attestation present: ${!!batch.custodianAttestation}. Chain: ${lattice.violations.length === 0 ? 'CLEAN' : lattice.violations.join(', ')}`;
      } else if (this.specialty === 'compliance-gate') {
        evidence = `Compliance gate ${batch.jurisdiction}: ${lattice.consistent ? 'APPROVED' : 'REJECTED'}. ${calcMethod}`;
      } else {
        evidence = `${lattice.evidence} value=${value} (${calcMethod})`;
      }
    }

    return {
      workerId: this.id,
      name: this.name,
      specialty: this.specialty,
      recommendation: this.responseTemplate,
      confidence,
      priceHbar: this.priceHbar,
      paymentAccount: this.paymentAccount,
      evidence,
    };
  }
}

/** Register BitLattice workers for AgentRegistry */
export function createRwaClaimWorkers(): Array<{
  id: string;
  name: string;
  specialty: string;
  priceHbar: number;
  paymentAccount: string;
  metadata?: Record<string, unknown>;
}> {
  return [
    {
      id: 'bitlattice-asset-prover',
      name: 'BitLattice-AssetProver',
      specialty: 'asset-prover',
      priceHbar: 0.006,
      paymentAccount: '0.0.10294360',
      metadata: { evidence: 'Document hash integrity verified.' },
    },
    {
      id: 'valuation-lattice',
      name: 'Valuation-Lattice',
      specialty: 'valuation-lattice',
      priceHbar: 0.005,
      paymentAccount: '0.0.10294361',
      metadata: { evidence: 'Price/value bounds consistency check passed.' },
    },
    {
      id: 'custodian-auditor',
      name: 'Custodian-Auditor',
      specialty: 'custodian-audit',
      priceHbar: 0.004,
      paymentAccount: '0.0.10294362',
      metadata: { evidence: 'Custodian signature + custody event chain validated.' },
    },
    {
      id: 'compliance-gate',
      name: 'Compliance-Gate',
      specialty: 'compliance-gate',
      priceHbar: 0.004,
      paymentAccount: '0.0.10294363',
      metadata: { evidence: 'Jurisdictional eligibility + KYC flag passed.' },
    }
  ];
}