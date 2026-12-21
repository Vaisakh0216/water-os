import { type DynamicModule, Module } from "@nestjs/common";
import { AuthModule } from "./auth/auth.module.js";
import { BottlesController } from "./bottles/bottles.controller.js";
import { APP_CONFIG, type AppConfig } from "./config.js";
import { CustomersController } from "./customers/customers.controller.js";
import { CustomersService } from "./customers/customers.service.js";
import { DashboardController } from "./dashboard/dashboard.controller.js";
import { DbModule } from "./db/db.module.js";
import { DriverController, RoutesController } from "./dispatch/routes.controller.js";
import { RoutesService } from "./dispatch/routes.service.js";
import { FleetController } from "./fleet/fleet.controller.js";
import { HealthController } from "./health/health.controller.js";
import { OrdersController } from "./orders/orders.controller.js";
import { OrdersService } from "./orders/orders.service.js";
import { ProductsController, ProductsService } from "./products/products.controller.js";
import { FILE_STORAGE, LocalDiskStorage } from "./storage/storage.js";
import { CustomerAuthController, CustomerAuthService } from "./customer/customer-auth.js";
import { MeController, MeService } from "./customer/me.js";
import { RecurringController, RecurringService } from "./customer/recurring.js";
import { DevLogSender, MESSAGE_SENDER, MessagesController, MessagesService } from "./messaging/messages.js";

@Module({})
export class AppModule {
  static forRoot(config: AppConfig): DynamicModule {
    const configModule: DynamicModule = {
      module: class ConfigModule {},
      global: true,
      providers: [{ provide: APP_CONFIG, useValue: config }],
      exports: [APP_CONFIG],
    };
    return {
      module: AppModule,
      imports: [configModule, DbModule, AuthModule],
      controllers: [
        HealthController, CustomersController, ProductsController, OrdersController, BottlesController, DashboardController, FleetController, RoutesController, DriverController,
        CustomerAuthController, MeController, RecurringController, MessagesController,
      ],
      providers: [
        CustomersService, OrdersService, RoutesService,
        { provide: FILE_STORAGE, useFactory: () => new LocalDiskStorage(config.STORAGE_DIR) },
        { provide: MESSAGE_SENDER, useFactory: () => new DevLogSender() },
        MessagesService, CustomerAuthService, MeService, RecurringService, ProductsService,
      ],
    };
  }
}
