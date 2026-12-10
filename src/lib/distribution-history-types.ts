import type { Team } from "@/lib/scenarios";

export type DistributionMode = "sequential" | "player-choice";

export interface DistributionHistoryAssignment {
  playerNumber: number;
  playerName: string;
  roleId: string;
  roleNameFa: string;
  team: Team;
}

export interface DistributionHistoryRecord {
  id: string;
  scenarioId: string;
  scenarioNameFa: string;
  scenarioNameEn: string;
  playerCount: number;
  distributionMode: DistributionMode;
  completedAt: string;
  assignments: DistributionHistoryAssignment[];
}

export interface DistributionHistorySubmission {
  id: string;
  scenarioId: string;
  distributionMode: DistributionMode;
  assignments: Array<{
    playerNumber: number;
    playerName: string;
    roleId: string;
  }>;
}
