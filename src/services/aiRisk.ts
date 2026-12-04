import {
    DrivingEvent,
    RiskResult,
    calculateRisk,
} from "./risk";

export type RiskInput = {
  speedKmh: number;
  previousSpeedKmh: number;
  accelerationMagnitude: number;
  rotationMagnitude: number;
  drivingMinutes: number;
};

export function analyzeDrivingRisk(
  input: RiskInput
): RiskResult {
  const events: DrivingEvent[] = [];

  const speedDifference =
    input.speedKmh -
    input.previousSpeedKmh;

  if (speedDifference < -18) {
    events.push({
      type: "hard_brake",
      timestamp: Date.now(),
      severity: 2,
      value: Math.abs(speedDifference),
    });
  }

  if (speedDifference > 18) {
    events.push({
      type: "hard_acceleration",
      timestamp: Date.now(),
      severity: 1,
      value: speedDifference,
    });
  }

  if (input.rotationMagnitude > 2.5) {
    events.push({
      type: "hard_turn",
      timestamp: Date.now(),
      severity: 2,
      value: input.rotationMagnitude,
    });
  }

  if (input.speedKmh > 120) {
    events.push({
      type: "speeding",
      timestamp: Date.now(),
      severity: 3,
      value: input.speedKmh,
    });
  }

  if (input.accelerationMagnitude > 3.2) {
    events.push({
      type: "collision_suspected",
      timestamp: Date.now(),
      severity: 10,
      value: input.accelerationMagnitude,
    });
  }

  if (input.drivingMinutes >= 180) {
    events.push({
      type: "long_drive",
      timestamp: Date.now(),
      severity: 2,
      value: input.drivingMinutes,
    });
  }

  return calculateRisk(events);
}