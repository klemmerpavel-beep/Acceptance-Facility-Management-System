import { Catch, HttpStatus, type ArgumentsHost, type ExceptionFilter } from "@nestjs/common";
import type { FastifyReply } from "fastify";
import { PrismaClientKnownRequestError } from "@prisma/client/runtime/library";

/**
 * Ошибка ограничения внешнего ключа (P2003) — это 400 с внятным текстом,
 * а не 500. Когда организация пользователя отсутствует в базе, любое
 * создание связанной записи (клиент, объект, заявка) ломается на внешнем
 * ключе. Без фильтра человек получает «Internal server error», хотя причина
 * в отсутствующей организации, а не в сбое приложения.
 *
 * P2002 (уникальность) ловится локально в службах, где это нужно
 * (например, `withNumber` в заявках). Здесь — глобальный предохранитель на
 * случай, если где-то пропустили.
 */
@Catch(PrismaClientKnownRequestError)
export class PrismaExceptionFilter implements ExceptionFilter {
  catch(error: PrismaClientKnownRequestError, host: ArgumentsHost): void {
    const reply = host.switchToHttp().getResponse<FastifyReply>();

    if (error.code === "P2003") {
      const message =
        error.meta?.fieldName ??
        "Связанная запись не найдена: проверьте организацию и повторите.";
      void reply.status(HttpStatus.BAD_REQUEST).send({
        statusCode: HttpStatus.BAD_REQUEST,
        message: `Внешний ключ нарушен: ${message}.`,
      });
      return;
    }

    if (error.code === "P2002") {
      const target = error.meta?.target
        ? Array.isArray(error.meta.target)
          ? error.meta.target.join(", ")
          : String(error.meta.target)
        : "поле";
      void reply.status(HttpStatus.BAD_REQUEST).send({
        statusCode: HttpStatus.BAD_REQUEST,
        message: `Запись с таким ${target} уже существует.`,
      });
      return;
    }

    void reply.status(HttpStatus.INTERNAL_SERVER_ERROR).send({
      statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
      message: "Внутренняя ошибка сервера.",
    });
  }
}
