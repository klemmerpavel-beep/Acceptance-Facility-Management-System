import { Module } from "@nestjs/common";
import { PrismaService } from "./prisma.service";
import { AuthService } from "./auth/auth.service";
import { AuthController } from "./auth/auth.controller";
import { SessionGuard } from "./auth/session.guard";
import { RolesGuard } from "./common/roles.guard";
import { AuditService } from "./common/audit.service";
import { ProjectsService } from "./projects/projects.service";
import { ProjectsController } from "./projects/projects.controller";
import { EstimatesService } from "./estimates/estimates.service";
import { EstimatesController } from "./estimates/estimates.controller";
import { SummaryService } from "./summary/summary.service";
import { SummaryController } from "./summary/summary.controller";
import { DirectoryService } from "./directory/directory.service";
import { DirectoryController } from "./directory/directory.controller";
import { MeasureService } from "./measure/measure.service";
import { MeasureController } from "./measure/measure.controller";
import { StagesService } from "./stages/stages.service";
import { AcceptanceService } from "./acceptance/acceptance.service";
import { ExpensesService } from "./expenses/expenses.service";
import { ActsService } from "./acts/acts.service";
import { TemplatesService } from "./templates/templates.service";
import { BlueprintsService } from "./blueprints/blueprints.service";
import { PeopleService } from "./people/people.service";
import { TranchesService } from "./tranches/tranches.service";
import { StagesController } from "./stages/stages.controller";
import { AcceptanceController } from "./acceptance/acceptance.controller";
import { ExpensesController } from "./expenses/expenses.controller";
import { ActsController } from "./acts/acts.controller";
import { TemplatesController } from "./templates/templates.controller";
import { BlueprintsController } from "./blueprints/blueprints.controller";
import { PeopleController } from "./people/people.controller";
import { TranchesController } from "./tranches/tranches.controller";
import { LeadsService } from "./leads/leads.service";
import { LeadRetentionService } from "./leads/lead-retention.service";
import { LeadsController } from "./leads/leads.controller";
import { AccountingService } from "./accounting/accounting.service";
import { AccountingController } from "./accounting/accounting.controller";
import { CrewsService } from "./crews/crews.service";
import { CrewsController } from "./crews/crews.controller";
import { InboxService } from "./inbox/inbox.service";
import { InboxController } from "./inbox/inbox.controller";
import { FilesService } from "./files/files.service";
import { FilesController } from "./files/files.controller";
import { FileStorage, LocalFileStorage } from "./common/file-storage";
import { SupabaseFileStorage } from "./common/supabase-file-storage";
import { FeedbackService } from "./feedback/feedback.service";
import { FeedbackController } from "./feedback/feedback.controller";
import { FeedbackExportController } from "./feedback/feedback-export.controller";
import { HealthController } from "./health.controller";

@Module({
  controllers: [
    HealthController,
    AuthController, ProjectsController, EstimatesController,
    SummaryController, DirectoryController, MeasureController, StagesController,
    AcceptanceController, ExpensesController, ActsController,
    TemplatesController,
    BlueprintsController,
    PeopleController, TranchesController, LeadsController,
    AccountingController, CrewsController,
    InboxController,
    FilesController,
    FeedbackController,
    FeedbackExportController,
  ],
  providers: [
    PrismaService, AuthService, SessionGuard, RolesGuard, AuditService,
    ProjectsService, EstimatesService, SummaryService, DirectoryService, MeasureService,
    StagesService,
    AcceptanceService,
    ExpensesService,
    ActsService,
    TemplatesService,
    BlueprintsService,
    PeopleService,
    TranchesService,
    LeadsService,
    LeadRetentionService,
    AccountingService, CrewsService,
    InboxService,
    FilesService,
    FeedbackService,
    // Хранилище файлов подключается портом. Supabase Storage — при заданных
    // SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY, иначе локальная файловая
    // система (разработка, обратная совместимость).
    {
      provide: FileStorage,
      useFactory: (): FileStorage => {
        if (process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY) {
          return new SupabaseFileStorage();
        }
        return new LocalFileStorage();
      },
    },
  ],
})
export class AppModule {}
