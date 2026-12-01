import { Router } from "express";
import { authenticate } from "../middlewares/auth.middleware";
import { HttpError } from "../utils/errors";

export const dashboardRouter = Router();
dashboardRouter.use(authenticate);

dashboardRouter.get("/summary", async (req, res, next) => {
  try {
    const client = req.supabase;
    if (!client) throw new HttpError(401, "Autenticação obrigatória.");
    const [subjects, tasks, sessions, plans] = await Promise.all([
      client.from("subjects").select("id,weekly_goal_minutes", { count: "exact" }),
      client.from("tasks").select("id,status,due_date", { count: "exact" }),
      client.from("study_sessions").select("duration_minutes,studied_at"),
      client.from("study_plans").select("weekly_goal_minutes,status"),
    ]);
    const failure = [subjects.error, tasks.error, sessions.error, plans.error].find(Boolean);
    if (failure) throw new HttpError(500, "Não foi possível carregar os indicadores.");
    const dateParts = new Intl.DateTimeFormat("en-US", {
      timeZone: "America/Fortaleza", year: "numeric", month: "2-digit", day: "2-digit",
    }).formatToParts(new Date());
    const part = (type: string) => dateParts.find((item) => item.type === type)?.value ?? "";
    const localDate = new Date(Date.UTC(Number(part("year")), Number(part("month")) - 1, Number(part("day"))));
    localDate.setUTCDate(localDate.getUTCDate() - ((localDate.getUTCDay() + 6) % 7));
    const start = localDate.toISOString().slice(0, 10);
    const localDay = (date: string) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Fortaleza" }).format(new Date(date));
    const today = localDay(new Date().toISOString());
    const recentSessions = (sessions.data ?? []).filter((item) => {
      const day = localDay(item.studied_at);
      return day >= start && day <= today;
    });
    const taskRows = tasks.data ?? [];
    res.json({ data: {
      subject_count: subjects.count ?? 0,
      pending_tasks: taskRows.filter((item) => item.status !== "completed").length,
      completed_tasks: taskRows.filter((item) => item.status === "completed").length,
      weekly_minutes: recentSessions.reduce((total, item) => total + item.duration_minutes, 0),
      weekly_goal_minutes: (plans.data ?? []).filter((item) => item.status === "active").reduce((total, item) => total + item.weekly_goal_minutes, 0)
        || (subjects.data ?? []).reduce((total, item) => total + item.weekly_goal_minutes, 0),
      latest_sessions: (sessions.data ?? []).slice().sort((a, b) => b.studied_at.localeCompare(a.studied_at)).slice(0, 5),
      upcoming_tasks: taskRows.filter((item) => item.status !== "completed").slice(0, 5),
    } });
  } catch (error) { next(error); }
});

dashboardRouter.get("/study-hours", async (req, res, next) => {
  try {
    const { data, error } = await req.supabase!.from("study_sessions").select("duration_minutes,studied_at").order("studied_at", { ascending: true });
    if (error) throw new HttpError(500, "Não foi possível carregar horas estudadas.");
    const totals = new Map<string, number>();
    for (const session of data ?? []) {
      const day = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Fortaleza" }).format(new Date(session.studied_at));
      totals.set(day, (totals.get(day) ?? 0) + session.duration_minutes);
    }
    res.json({ data: [...totals].map(([date, minutes]) => ({ date, minutes })) });
  } catch (error) { next(error); }
});

dashboardRouter.get("/subject-performance", async (req, res, next) => {
  try {
    const { data, error } = await req.supabase!.from("study_sessions").select("duration_minutes,subject_id,subjects(name,color)");
    if (error) throw new HttpError(500, "Não foi possível carregar desempenho por matéria.");
    const totals = new Map<string, { subject: string; color: string; minutes: number }>();
    for (const session of data ?? []) {
      const subject = Array.isArray(session.subjects) ? session.subjects[0] : session.subjects;
      const label = subject?.name ?? "Matéria removida";
      const current = totals.get(session.subject_id) ?? { subject: label, color: subject?.color ?? "#64748b", minutes: 0 };
      current.minutes += session.duration_minutes;
      totals.set(session.subject_id, current);
    }
    res.json({ data: [...totals.values()] });
  } catch (error) { next(error); }
});

dashboardRouter.get("/task-statistics", async (req, res, next) => {
  try {
    const { data, error } = await req.supabase!.from("tasks").select("status");
    if (error) throw new HttpError(500, "Não foi possível carregar estatísticas de tarefas.");
    const stats = { pending: 0, in_progress: 0, completed: 0 };
    for (const task of data ?? []) stats[task.status as keyof typeof stats] += 1;
    res.json({ data: stats });
  } catch (error) { next(error); }
});

dashboardRouter.get("/goals", async (req, res, next) => {
  try {
    const [plans, subjects, sessions] = await Promise.all([
      req.supabase!.from("study_plans").select("id,title,weekly_goal_minutes,status").eq("status", "active"),
      req.supabase!.from("subjects").select("id,name,weekly_goal_minutes"),
      req.supabase!.from("study_sessions").select("duration_minutes,subject_id,studied_at"),
    ]);
    const failure = [plans.error, subjects.error, sessions.error].find(Boolean);
    if (failure) throw new HttpError(500, "Não foi possível carregar metas.");
    res.json({ data: { plans: plans.data, subjects: subjects.data, sessions: sessions.data } });
  } catch (error) { next(error); }
});
