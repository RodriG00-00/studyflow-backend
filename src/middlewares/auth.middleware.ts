import type { NextFunction, Request, Response } from "express";
import { env } from "../config/env";
import { createUserClient, getAuthClient } from "../config/supabase";
import { HttpError } from "../utils/errors";

export async function authenticate(req: Request, _res: Response, next: NextFunction) {
  try {
    const header = req.header("authorization");
    const token = header?.match(/^Bearer\s+(.+)$/i)?.[1];
    if (!token) throw new HttpError(401, "Autenticação obrigatória.");
    if (!env.SUPABASE_URL || !env.SUPABASE_ANON_KEY) {
      throw new HttpError(503, "Supabase não configurado. Preencha SUPABASE_URL e SUPABASE_ANON_KEY no backend/.env.");
    }
    const { data, error } = await getAuthClient().auth.getUser(token);
    if (error || !data.user) throw new HttpError(401, "Token inválido ou expirado.");
    req.userId = data.user.id;
    req.supabase = createUserClient(token);
    next();
  } catch (error) {
    next(error);
  }
}
