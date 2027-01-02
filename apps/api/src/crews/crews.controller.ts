import { Controller, Get, UseGuards } from "@nestjs/common";
import type { CrewControlView } from "@priyomka/contracts";
import { CrewsService } from "./crews.service";
import { SessionGuard } from "../auth/session.guard";
import { Roles, RolesGuard } from "../common/roles.guard";
import { CurrentUser, type RequestUser } from "../common/current-user";

/**
 * Контроль бригад — только руководителю.
 *
 * Отказ, а не пустой список, по тому же правилу, что у бухгалтерии: в ответе
 * суммы начислений, а прораб и заказчик их не получают вовсе. Закрывается
 * весь раздел целиком, а не отдельные поля.
 */
@Controller("crews")
@UseGuards(SessionGuard, RolesGuard)
export class CrewsController {
  constructor(private readonly crews: CrewsService) {}

  @Get()
  @Roles("OWNER")
  view(@CurrentUser() user: RequestUser): Promise<CrewControlView> {
    return this.crews.view(user);
  }
}
