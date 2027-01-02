import { Injectable } from "@nestjs/common";
import type { CrewControlView } from "@priyomka/contracts";
import { CREW_IDLE_THRESHOLD_DAYS, crewControl, kopecks } from "@priyomka/domain";
import { PrismaService } from "../prisma.service";
import { orgDay } from "../common/org-day";
import type { RequestUser } from "../common/current-user";

/**
 * Контроль бригад по всему портфелю.
 *
 * Две выборки на весь раздел — начисления и этапы с бригадой, — а не запрос
 * на каждый объект: экран открывают каждый вечер, и время его открытия не
 * должно расти с числом объектов. Всё решение о состоянии принимает домен
 * (`crewControl`), здесь только сбор фактов.
 */
@Injectable()
export class CrewsService {
  constructor(private readonly prisma: PrismaService) {}

  async view(user: RequestUser): Promise<CrewControlView> {
    const { today, day } = await orgDay(this.prisma, user.orgId);

    const accruals = await this.prisma.wageAccrual.findMany({
      where: { brigade: { orgId: user.orgId } },
      select: {
        brigadeId: true, amount: true, createdAt: true,
        brigade: { select: { name: true } },
        acceptance: {
          select: {
            reversesId: true,
            batch: { select: { project: { select: { code: true } } } },
          },
        },
      },
    });

    const stages = await this.prisma.workStage.findMany({
      where: { brigadeId: { not: null }, project: { orgId: user.orgId } },
      select: {
        name: true, startsOn: true, endsOn: true, brigadeId: true,
        brigade: { select: { name: true } },
        project: { select: { code: true } },
      },
    });

    const rows = crewControl(
      accruals.map((row) => ({
        brigadeId: row.brigadeId,
        brigadeName: row.brigade.name,
        projectCode: row.acceptance.batch.project.code,
        amount: kopecks(row.amount),
        at: day(row.createdAt),
        reversal: row.acceptance.reversesId !== null,
      })),
      stages.flatMap((stage) => stage.brigadeId === null || stage.brigade === null ? [] : [{
        brigadeId: stage.brigadeId,
        brigadeName: stage.brigade.name,
        projectCode: stage.project.code,
        stageName: stage.name,
        startsOn: stage.startsOn.toISOString().slice(0, 10),
        endsOn: stage.endsOn.toISOString().slice(0, 10),
      }]),
      today,
    );

    return {
      today,
      idleThresholdDays: CREW_IDLE_THRESHOLD_DAYS,
      rows: rows.map((row) => ({
        brigadeId: row.brigadeId,
        brigadeName: row.brigadeName,
        state: row.state,
        runningStages: [...row.runningStages],
        acceptedInWindow: row.acceptedInWindow,
        accruedWeek: row.accruedWeek.toString(),
        accruedTotal: row.accruedTotal.toString(),
        lastAcceptedOn: row.lastAcceptedOn,
        idleDays: row.idleDays,
      })),
    };
  }
}
