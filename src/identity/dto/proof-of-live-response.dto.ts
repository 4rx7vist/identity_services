export type RiskLevel = 'LOW' | 'MEDIUM' | 'HIGH';
export type LivenessStatus = 'PASS' | 'FAIL';

export interface LivenessCheck {
  status: LivenessStatus;
  confidence: number;
}

export interface ProofOfLiveResponseDto {
  verified: boolean;
  risk_level: RiskLevel;
  match_score: number;
  liveness_check: LivenessCheck;
}
