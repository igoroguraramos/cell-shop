import { Injectable, Logger, Module, OnModuleInit } from '@nestjs/common';
import { InjectRepository, TypeOrmModule } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Product } from '../products/entities/product.entity';

const PRODUCTS = [
  { name: 'Capinha iPhone 15', price: 34.9, stock: 10 },
  { name: 'Capinha Samsung Galaxy S24', price: 29.9, stock: 8 },
  { name: 'Capinha Xiaomi Redmi Note 13', price: 19.9, stock: 15 },
];

// SeedService precisa ser um @Injectable para o @InjectRepository funcionar
@Injectable()
class SeedService implements OnModuleInit {
  private readonly logger = new Logger(SeedService.name);

  constructor(@InjectRepository(Product) private readonly productRepo: Repository<Product>) {}

  async onModuleInit() {
    const count = await this.productRepo.count();
    if (count > 0) return;
    await this.productRepo.save(PRODUCTS);
    this.logger.log(`Database seeded with ${PRODUCTS.length} products`);
  }
}

@Module({
  imports: [TypeOrmModule.forFeature([Product])],
  providers: [SeedService],
})
export class SeedModule {}
