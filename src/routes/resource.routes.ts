import { Router } from "express";
import { z } from "zod";
import { authenticate } from "../middlewares/auth.middleware";
import { validateBody } from "../middlewares/validation.middleware";
import { changeStatus, create, get, list, remove, update, type Resource } from "../services/resources.service";

const schemas: Record<Resource, z.ZodType> = {
  subjects: z.object({ name: z.string().trim().min(1).max(120), description: z.string().max(5000).optional().nullable(), color: z.string().regex(/^#[0-9A-Fa-f]{6}$/), difficulty: z.enum(["easy", "medium", "hard"]), weekly_goal_minutes: z.number().int().min(0).max(10080) }).partial({ description: true }),
  tasks: z.object({ subject_id: z.string().uuid().optional().nullable(), title: z.string().trim().min(1).max(180), description: z.string().max(5000).optional().nullable(), status: z.enum(["pending", "in_progress", "completed"]).optional(), priority: z.enum(["low", "medium", "high"]), due_date: z.string().date().optional().nullable(), completed_at: z.string().datetime().optional().nullable() }),
  study_plans: z.object({ title: z.string().trim().min(1).max(150), description: z.string().max(5000).optional().nullable(), start_date: z.string().date(), end_date: z.string().date(), weekly_goal_minutes: z.number().int().positive().max(10080), status: z.enum(["active", "completed", "archived"]).optional() }).refine((value) => !value.start_date || !value.end_date || value.end_date >= value.start_date, { message: "A data final deve ser posterior à inicial.", path: ["end_date"] }),
  study_schedule: z.object({ study_plan_id: z.string().uuid(), subject_id: z.string().uuid(), day_of_week: z.number().int().min(0).max(6), start_time: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/), end_time: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/), notes: z.string().max(2000).optional().nullable() }).refine((value) => value.end_time > value.start_time, { message: "O horário final deve ser posterior ao inicial.", path: ["end_time"] }),
  study_sessions: z.object({ subject_id: z.string().uuid(), study_plan_id: z.string().uuid().optional().nullable(), title: z.string().trim().min(1).max(150), duration_minutes: z.number().int().positive().max(1440), studied_at: z.string().datetime(), notes: z.string().max(5000).optional().nullable() }),
};

export function resourceRouter(resource: Resource) {
  const router = Router();
  router.use(authenticate);
  router.get("/", async (req, res, next) => { try { res.json(await list(req, resource)); } catch (error) { next(error); } });
  router.get("/:id", async (req, res, next) => { try { res.json({ data: await get(req, resource, String(req.params.id)) }); } catch (error) { next(error); } });
  router.post("/", validateBody(schemas[resource]), async (req, res, next) => { try { res.status(201).json({ data: await create(req, resource) }); } catch (error) { next(error); } });
  router.put("/:id", validateBody(schemas[resource]), async (req, res, next) => { try { res.json({ data: await update(req, resource, String(req.params.id)) }); } catch (error) { next(error); } });
  router.delete("/:id", async (req, res, next) => { try { await remove(req, resource, String(req.params.id)); res.status(204).end(); } catch (error) { next(error); } });
  if (resource === "tasks" || resource === "study_plans") {
    router.patch("/:id/status", validateBody(z.object({ status: resource === "tasks" ? z.enum(["pending", "in_progress", "completed"]) : z.enum(["active", "completed", "archived"]) })), async (req, res, next) => {
      try { res.json({ data: await changeStatus(req, resource, String(req.params.id)) }); } catch (error) { next(error); }
    });
  }
  return router;
}
