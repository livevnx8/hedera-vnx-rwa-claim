# RWA Real-World Asset Claim

VNX BitLattice verification swarm for **RWA Real-World Asset Claim** on Hedera testnet.

## Pattern

- `src/data-adapter.ts` — fetch + hash domain data
- `src/workers.ts` — 3–5 BitLattice workers
- `src/hcs-publisher.ts` — typed HCS messages (`vnx.rwa.claim.verified`)
- `scripts/high-tps-driver.ts` — 100+ concurrent task proof

## Quick start

```bash
cp .env.example .env   # fill HEDERA_ACCOUNT_ID, HEDERA_PRIVATE_KEY
npm install
npm run demo:high-tps-driver
```

## Env

| Variable | Default | Description |
|----------|---------|-------------|
| `HEDERA_NETWORK` | `testnet` | Hedera network |
| `VNX_HCS_TOPIC_ID` | `0.0.9227346` | Main testnet topic |
| `HIGH_TPS_CONCURRENCY` | `100` | Concurrent logical tasks |
| `HIGH_TPS_DURATION` | `120` | Run duration (seconds) |
| `USE_TOPIC_ORACLE` | — | Enable oracle topic routing |

## HCS message type

`vnx.rwa.claim.verified`

## 3-stage pipeline

1. **verification** → `vnx.rwa-claim.data.verified`
2. **orchestration** → `vnx.rwa-claim.orchestrated.profile.verified`
3. **retirement** → `vnx.rwa-claim.retired`