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

const EVENT_PENALTIES: Record<DrivingEventType, number> = {
  hard_brake: 2,
  hard_acceleration: 1,
  hard_turn: 2,
  speeding: 3,
  long_drive: 2,
  collision_suspected: 10,
  traffic_event: 5,
};

/** Deterministic score; malformed events are ignored instead of corrupting a trip score. */
export function calculateDrivingScore(events: DrivingEvent[]): number {
  const penalty = events.reduce((total, event) => {
    if (!event || !(event.type in EVENT_PENALTIES)) return total;
    if (!Number.isFinite(event.timestamp) || !Number.isFinite(event.severity)) return total;
    const base = EVENT_PENALTIES[event.type];
    const severity = Math.max(0.5, Math.min(3, event.severity));
    return total + base * severity;
  }, 0);
  return Math.max(0, Math.min(100, Math.round(100 - penalty)));
}

export function getRiskLevel(score: number): RiskResult["level"] {
  if (!Number.isFinite(score)) return "critical";
  if (score >= 85) return "low";
  if (score >= 70) return "medium";
  if (score >= 50) return "high";
  return "critical";
}

export function calculateRisk(events: DrivingEvent[]): RiskResult {
  const validEvents = events.filter((event) =>
    Boolean(event) &&
    event.type in EVENT_PENALTIES &&
    Number.isFinite(event.timestamp) &&
    Number.isFinite(event.severity),
  );
  const score = calculateDrivingScore(validEvents);
  return { score, level: getRiskLevel(score), events: validEvents };
}
