
import type { NextFunction, Request, Response } from "express";
import { env } from "../config/env";
import { createUserClient, getAuthClient } from "../config/supabase";
import { HttpError } from "../utils/errors";

export async function authenticate(
  req: Request,
  _res: Response,
  next: NextFunction
) {
  try {
    // 1. Recupera o token enviado pelo frontend.
    const authorization = req.headers.authorization;

    const token = authorization?.match(/^Bearer\s+(.+)$/i)?.[1]?.trim();

    if (!token) {
      throw new HttpError(401, "Autenticação obrigatória.");
    }

    // 2. Verifica se as configurações do Supabase existem.
    if (!env.SUPABASE_URL || !env.SUPABASE_ANON_KEY) {
      throw new HttpError(
        503,
        "Supabase não configurado. Verifique SUPABASE_URL e SUPABASE_ANON_KEY no backend."
      );
    }

    // 3. Valida o token diretamente no Supabase.
    const {
      data: { user },
      error,
    } = await getAuthClient().auth.getUser(token);

    // 4. Registra informações para diagnóstico, sem expor o token.
    if (error || !user) {
      console.error("Falha na autenticação do StudyFlow:", {
        message: error?.message ?? "Usuário não encontrado.",
        status: error?.status ?? 401,
        code: error?.code ?? "USER_NOT_FOUND",
      });

      throw new HttpError(401, "Token inválido ou expirado.");
    }

    // 5. Associa o usuário autenticado à requisição.
    req.userId = user.id;

    // 6. Cria um cliente Supabase vinculado ao token do usuário.
    req.supabase = createUserClient(token);

    // 7. Continua a execução da rota.
    return next();
  } catch (error) {
    return next(error);
  }
}
