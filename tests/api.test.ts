import { describe, expect, it } from "vitest";
import request from "supertest";
import { app } from "../src/application";

describe("API StudyFlow", () => {
  it("reports the API health without authentication", async () => {
    const response = await request(app).get("/api/v1/health");
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ status: "ok", name: "StudyFlow API" });
  });

  it("rejects protected requests without a token", async () => {
    const response = await request(app).get("/api/v1/subjects");
    expect(response.status).toBe(401);
    expect(response.body.error.message).toBe("Autenticação obrigatória.");
  });

  it("rejects a malformed authorization token", async () => {
    const response = await request(app).get("/api/v1/subjects").set("Authorization", "Bearer invalid");
    expect(response.status).toBe(401);
  });
});
