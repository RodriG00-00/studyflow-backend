import type { ErrorRequestHandler } from "express";
import { ZodError } from "zod";
import { HttpError } from "../utils/errors";

export const errorHandler: ErrorRequestHandler = (error, _req, res, _next) => {
  if (error instanceof ZodError) {
    res.status(422).json({ error: { message: "Dados inválidos.", details: error.issues } });
    return;
  }
  if (error instanceof HttpError) {
    res.status(error.status).json({ error: { message: error.message, ...(error.details ? { details: error.details } : {}) } });
    return;
  }
  console.error("Erro não tratado na API:", error);
  res.status(500).json({ error: { message: "Erro interno do servidor." } });
};
