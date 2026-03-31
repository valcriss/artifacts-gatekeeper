import type { RiskReason } from "../artifact/types.js";

interface HardRuleInput {
  vulnerabilities: number;
  malicious?: boolean;
  quarantined?: boolean;
}

const criticalReason = () => ({
  code: "critical-vulnerability",
  message: "Critical vulnerability detected",
  blocking: true
});

const maliciousReason = () => ({
  code: "artifact-malicious",
  message: "Artifact flagged as malicious or quarantined",
  blocking: true
});

export const buildHardBlockingReasons = (
  analysis: HardRuleInput,
  reasons: RiskReason[]
): RiskReason[] => {
  const blocking = [...reasons];
  if (analysis.vulnerabilities >= 90) blocking.push(criticalReason());
  if (analysis.malicious || analysis.quarantined) blocking.push(maliciousReason());
  return blocking;
};
