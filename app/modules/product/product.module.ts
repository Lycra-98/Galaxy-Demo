import { Module } from '@nestjs/common';
import { ExtendModule } from '@Lycra-98/galaxy/dist/extend/extend.module';
import { ProductController } from './product.controller';
import { ProductService } from './product.service';

/**
 * ProductModule —— 商品功能域（schema 驱动 CRUD 的后端对端）。
 *
 * imports: [ExtendModule]
 *   必须：ProductService 要注入 DatabaseProvider（框架 ExtendModule 提供）。
 *   Nest 注入是模块级的，不 import 提供方就报 UnknownDependenciesException。
 *
 * 没有 exports：目前没有别的模块需要注入 ProductService。
 */
@Module({
  imports: [ExtendModule],
  controllers: [ProductController],
  providers: [ProductService],
})
export class ProductModule {}
