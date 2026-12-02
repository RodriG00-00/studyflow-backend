import type { Request } from "express";
import { z } from "zod";
import { HttpError } from "../utils/errors";

export const resourceFields = {
  subjects: ["name", "description", "color", "difficulty", "weekly_goal_minutes"],
  tasks: ["subject_id", "title", "description", "status", "priority", "due_date", "completed_at"],
  study_plans: ["title", "description", "start_date", "end_date", "weekly_goal_minutes", "status"],
  study_schedule: ["study_plan_id", "subject_id", "day_of_week", "start_time", "end_time", "notes"],
  study_sessions: ["subject_id", "study_plan_id", "title", "duration_minutes", "studied_at", "notes"],
} as const;

export type Resource = keyof typeof resourceFields;
const sortFields: Record<Resource, string[]> = {
  subjects: ["created_at", "updated_at", "name"],
  tasks: ["created_at", "updated_at", "title", "due_date"],
  study_plans: ["created_at", "updated_at", "title", "start_date", "end_date"],
  study_schedule: ["created_at", "updated_at", "day_of_week", "start_time"],
  study_sessions: ["created_at", "updated_at", "title", "studied_at"],
};
type Query = Record<string, unknown> & { select: (columns: string) => Query; eq: (column: string, value: unknown) => Query; order: (column: string, options: { ascending: boolean }) => Query; range: (from: number, to: number) => Query; ilike: (column: string, pattern: string) => Query; insert: (values: unknown) => Query; update: (values: unknown) => Query; delete: () => Query; single: () => Promise<{ data: unknown; error: { code?: string; message: string } | null }>; maybeSingle: () => Promise<{ data: unknown; error: { code?: string; message: string } | null }>; then: Promise<unknown>["then"] };

function table(req: Request, resource: Resource): Query {
  if (!req.supabase || !req.userId) throw new HttpError(401, "Autenticação obrigatória.");
  return req.supabase.from(resource) as unknown as Query;
}


function check(
  error: {
    code?: string;
    message: string;
    details?: string;
    hint?: string;
  } | null
) {
  if (!error) return;

  // Erro de registro não encontrado.
  if (error.code === "PGRST116") {
    throw new HttpError(404, "Registro não encontrado.");
  }

  // Conflito com dados existentes.
  if (error.code === "23505" || error.code === "23P01") {
    throw new HttpError(
      409,
      "O registro conflita com dados existentes."
    );
  }

  // Relacionamento ou valor inválido.
  if (error.code === "23503" || error.code === "23514") {
    throw new HttpError(
      422,
      "Relacionamento ou valor inválido."
    );
  }

  // Registra a causa real nos logs do backend.
  console.error("Erro retornado pelo Supabase:", {
    code: error.code,
    message: error.message,
    details: error.details,
    hint: error.hint,
  });

  // Não expõe detalhes internos ao usuário.
  throw new HttpError(
    500,
    "Erro interno ao consultar ou modificar os dados."
  );
}


export async function list(req: Request, resource: Resource) {
  const parsed = z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(25),
    direction: z.enum(["asc", "desc"]).default("desc"),
  }).safeParse({ page: req.query.page, limit: req.query.limit, direction: req.query.direction });
  if (!parsed.success) throw new HttpError(422, "Parâmetros de paginação inválidos.");
  const { page, limit, direction } = parsed.data;
  const requestedSort = req.query.sort === undefined ? "created_at" : String(req.query.sort);
  if (!sortFields[resource].includes(requestedSort)) throw new HttpError(422, "Campo de ordenação inválido.");
  const query = table(req, resource).select("*").order(requestedSort, { ascending: direction === "asc" }).range((page - 1) * limit, page * limit - 1);
  const search = String(req.query.search ?? "").trim();
  const searchField = resource === "subjects" ? "name" : "title";
  if (search && (resource === "subjects" || resource === "tasks" || resource === "study_plans" || resource === "study_sessions")) query.ilike(searchField, `%${search.replace(/[%_]/g, "")}%`);
  const filters = resource === "tasks" ? ["status", "priority", "subject_id", "due_date"] : resource === "subjects" ? ["difficulty"] : resource === "study_plans" ? ["status"] : resource === "study_schedule" ? ["day_of_week", "subject_id", "study_plan_id"] : ["subject_id", "study_plan_id"];
  for (const field of filters) if (req.query[field] !== undefined) query.eq(field, String(req.query[field]));
  const result = await query as { data: unknown; error: { code?: string; message: string } | null };
  check(result.error);
  return { data: result.data, pagination: { page, limit } };
}

export async function get(req: Request, resource: Resource, id: string) {
  const result = await table(req, resource).select("*").eq("id", id).maybeSingle();
  check(result.error);
  if (!result.data) throw new HttpError(404, "Registro não encontrado.");
  return result.data;
}

export async function create(req: Request, resource: Resource) {
  const payload = Object.fromEntries(Object.entries(req.body as Record<string, unknown>).filter(([key]) => (resourceFields[resource] as readonly string[]).includes(key)));
  const result = await table(req, resource).insert({ ...payload, user_id: req.userId }).select("*").single();
  check(result.error);
  return result.data;
}

export async function update(req: Request, resource: Resource, id: string) {
  const payload = Object.fromEntries(Object.entries(req.body as Record<string, unknown>).filter(([key]) => (resourceFields[resource] as readonly string[]).includes(key)));
  if (!Object.keys(payload).length) throw new HttpError(422, "Informe ao menos um campo válido.");
  const result = await table(req, resource).update(payload).eq("id", id).select("*").maybeSingle();
  check(result.error);
  if (!result.data) throw new HttpError(404, "Registro não encontrado.");
  return result.data;
}

export async function remove(req: Request, resource: Resource, id: string) {
  const result = await table(req, resource).delete().eq("id", id).select("id").maybeSingle();
  check(result.error);
  if (!result.data) throw new HttpError(404, "Registro não encontrado.");
}

export async function changeStatus(req: Request, resource: "tasks" | "study_plans", id: string) {
  return update(req, resource, id);
}
