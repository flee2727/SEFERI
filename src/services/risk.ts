export type DrivingEventType =
  | "hard_brake"
  | "hard_acceleration"
  | "hard_turn"
  | "speeding"
  | "long_drive"
  | "collision_suspected"
  | "traffic_event";

export type DrivingEvent = {
  type: DrivingEventType;
  timestamp: number;
  severity: number;
  latitude?: number;
  longitude?: number;
  value?: number;
};

export type RiskResult = {
  score: number;
  level: "low" | "medium" | "high" | "critical";
  events: DrivingEvent[];
};

export function calculateDrivingScore(
  events: DrivingEvent[]
): number {
  let score = 100;

  for (const event of events) {
    switch (event.type) {
      case "hard_brake":
        score -= 2;
        break;

      case "hard_acceleration":
        score -= 1;
        break;

      case "hard_turn":
        score -= 2;
        break;

      case "speeding":
        score -= 3;
        break;

      case "long_drive":
        score -= 2;
        break;

      case "collision_suspected":
        score -= 10;
        break;

      case "traffic_event":
        score -= 5;
        break;
    }
  }

  return Math.max(0, Math.min(100, score));
}

export function getRiskLevel(
  score: number
): RiskResult["level"] {
  if (score >= 85) {
    return "low";
  }

  if (score >= 70) {
    return "medium";
  }

  if (score >= 50) {
    return "high";
  }

  return "critical";
}

export function calculateRisk(
  events: DrivingEvent[]
): RiskResult {
  const score = calculateDrivingScore(events);

  return {
    score,
    level: getRiskLevel(score),
    events,
  };
}