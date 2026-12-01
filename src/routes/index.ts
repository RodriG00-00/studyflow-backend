import { Router } from "express";
import { resourceRouter } from "./resource.routes";
import { dashboardRouter } from "./dashboard.routes";

export const apiRouter = Router();
apiRouter.get("/health", (_req, res) => res.json({ status: "ok", name: "StudyFlow API", version: "1.0.0" }));
apiRouter.use("/subjects", resourceRouter("subjects"));
apiRouter.use("/tasks", resourceRouter("tasks"));
apiRouter.use("/study-plans", resourceRouter("study_plans"));
apiRouter.use("/schedule", resourceRouter("study_schedule"));
apiRouter.use("/study-sessions", resourceRouter("study_sessions"));
apiRouter.use("/dashboard", dashboardRouter);
