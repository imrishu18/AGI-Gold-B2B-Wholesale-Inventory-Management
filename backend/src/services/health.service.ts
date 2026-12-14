export interface HealthPayload {
  status: "ok";
  timestamp: string;
}

export const getHealth = (): HealthPayload => ({
  status: "ok",
  timestamp: new Date().toISOString(),
});



