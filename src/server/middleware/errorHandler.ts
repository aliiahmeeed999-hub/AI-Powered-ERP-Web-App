import type { Request, Response, NextFunction } from "express";
import { ZodError } from "zod";
import { Prisma } from "@prisma/client";
import { AppError } from "../lib/errors.js";
import { logger } from "../lib/logger.js";

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction): void {
  if (err instanceof ZodError) {
    res.status(400).json({
      error: "Données invalides",
      code: "VALIDATION_ERROR",
      details: err.flatten().fieldErrors,
    });
    return;
  }

  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === "P2003") {
      res.status(409).json({
        error: "Suppression impossible : cet élément est lié à d'autres données (documents, etc.).",
        code: "FOREIGN_KEY_CONSTRAINT",
      });
      return;
    }
    if (err.code === "P2025") {
      res.status(404).json({
        error: "Ressource introuvable",
        code: "NOT_FOUND",
      });
      return;
    }
  }

  const errMessage = err instanceof Error ? err.message : String(err);
  if (errMessage.includes("does not exist in the current database")) {
    logger.error({ err }, "Database schema out of date");
    res.status(503).json({
      error:
        "La base de données n'est pas à jour. Exécutez « npm run db:migrate:deploy » puis redémarrez le serveur.",
      code: "SCHEMA_OUT_OF_DATE",
    });
    return;
  }

  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      error: err.message,
      code: err.code,
      ...(err instanceof Error && "details" in err ? { details: (err as { details?: unknown }).details } : {}),
    });
    return;
  }

  logger.error({ err }, "Unhandled error");
  res.status(500).json({ error: "Erreur interne du serveur", code: "INTERNAL_ERROR" });
}

export function asyncHandler(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<void>,
) {
  return (req: Request, res: Response, next: NextFunction) => {
    fn(req, res, next).catch(next);
  };
}
