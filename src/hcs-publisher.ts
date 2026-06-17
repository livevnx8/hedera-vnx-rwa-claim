/**
 * RWA Real-World Asset Claim — Typed HCS message publisher
 */

import { DomainHcsPublisher, DryRunDomainHcsPublisher, VNX_PIPELINE_VERSION } from 'hedera-vnx-paid-swarm';

export const HCS_MESSAGE_TYPE = 'vnx.rwa.claim.verified';

export interface RwaClaimHcsMessage {
  type: typeof HCS_MESSAGE_TYPE;
  batchId: string;
  period: string;
  energyDataHash: string;
  decisionHash: string;
  winnerWorker: string;
  verified: boolean;
  timestamp: number;
  version: string;
  stage: 'attestation';
  previousStageHash: string;
  assetId: string;
  valuationHash: string;
  custodianAttestation: string;
  kycFlag: boolean;
}

export { DomainHcsPublisher as RwaClaimHcsPublisher, DryRunDomainHcsPublisher as DryRunRwaClaimHcsPublisher };

export function buildAttestationMessage(params: {
  batchId: string;
  period: string;
  energyDataHash: string;
  decisionHash: string;
  winnerWorker: string;
  verified: boolean;
  previousStageHash: string;
  assetId: string;
  valuationHash: string;
  custodianAttestation: string;
  kycFlag: boolean;
}): RwaClaimHcsMessage {
  return {
    type: HCS_MESSAGE_TYPE,
    ...params,
    stage: 'attestation',
    timestamp: Date.now(),
    version: VNX_PIPELINE_VERSION,
  };
}