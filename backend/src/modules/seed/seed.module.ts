import { Injectable, Logger, Module, OnModuleInit } from '@nestjs/common';
import { InjectRepository, TypeOrmModule } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Product } from '../products/entities/product.entity';

const BASE = 'https://images.unsplash.com';
const Q = '?w=400&h=280&fit=crop&auto=format';

const PRODUCTS = [
  // iPhone
  { name: 'Capinha iPhone 16',     price: 44.9, stock: 8,  imageUrl: `${BASE}/photo-1726839662758-e3b5da59b0fb${Q}` },
  { name: 'Capinha iPhone 15 Pro', price: 49.9, stock: 6,  imageUrl: `${BASE}/photo-1542219550-76864b1bc385${Q}` },
  { name: 'Capinha iPhone 15',     price: 34.9, stock: 10, imageUrl: `${BASE}/photo-1535157412991-2ef801c1748b${Q}` },
  { name: 'Capinha iPhone 14',     price: 29.9, stock: 12, imageUrl: `${BASE}/photo-1613294064031-8935937266f4${Q}` },
  // Samsung
  { name: 'Capinha Samsung Galaxy S24 Ultra', price: 39.9, stock: 5,  imageUrl: `${BASE}/photo-1692780256774-198bc0a3bbf0${Q}` },
  { name: 'Capinha Samsung Galaxy S24',       price: 29.9, stock: 8,  imageUrl: `${BASE}/photo-1678930427302-381e63fbe826${Q}` },
  { name: 'Capinha Samsung Galaxy A55',       price: 24.9, stock: 20, imageUrl: `${BASE}/photo-1623393937972-4b3102ba8c23${Q}` },
  { name: 'Capinha Samsung Galaxy A35',       price: 22.9, stock: 25, imageUrl: `${BASE}/photo-1623393884989-cb3663e431c5${Q}` },
  // Xiaomi / Poco
  { name: 'Capinha Xiaomi Redmi Note 13 Pro', price: 22.9, stock: 18, imageUrl: `${BASE}/photo-1620786963525-4a74f1697a46${Q}` },
  { name: 'Capinha Xiaomi Redmi Note 13',     price: 19.9, stock: 15, imageUrl: `${BASE}/photo-1593055454503-531d165c2ed8${Q}` },
  { name: 'Capinha Poco X6 Pro',              price: 21.9, stock: 14, imageUrl: `${BASE}/photo-1623393945964-8f5d573f9358${Q}` },
  { name: 'Capinha Poco F6',                  price: 19.9, stock: 16, imageUrl: `${BASE}/photo-1576107324820-c10884700b6b${Q}` },
  // Motorola
  { name: 'Capinha Motorola Edge 50 Pro',  price: 27.9, stock: 9,  imageUrl: `${BASE}/photo-1592320402243-605cc3e935f7${Q}` },
  { name: 'Capinha Motorola Moto G85',     price: 19.9, stock: 22, imageUrl: `${BASE}/photo-1625102216615-3a61ee26e4db${Q}` },
  { name: 'Capinha Motorola Moto G Power', price: 16.9, stock: 30, imageUrl: `${BASE}/photo-1625102217544-a096a17018f7${Q}` },
  // Google
  { name: 'Capinha Google Pixel 8 Pro', price: 49.9, stock: 4, imageUrl: `${BASE}/photo-1583291023438-41cef6453b1f${Q}` },
  { name: 'Capinha Google Pixel 8',     price: 39.9, stock: 5, imageUrl: `${BASE}/photo-1547658718-f4311ad64746${Q}` },
  // Nokia
  { name: 'Capinha Nokia G42', price: 14.9, stock: 30, imageUrl: `${BASE}/photo-1571380401583-72ca84994796${Q}` },
];

@Injectable()
class SeedService implements OnModuleInit {
  private readonly logger = new Logger(SeedService.name);

  constructor(@InjectRepository(Product) private readonly productRepo: Repository<Product>) {}

  async onModuleInit() {
    // Insere produtos ausentes e atualiza imageUrl em produtos existentes
    for (const data of PRODUCTS) {
      const existing = await this.productRepo.findOne({ where: { name: data.name } });
      if (!existing) {
        await this.productRepo.save(data);
        this.logger.log(`Produto inserido: ${data.name}`);
      } else {
        await this.productRepo.update(existing.id, { imageUrl: data.imageUrl });
      }
    }

    const total = await this.productRepo.count();
    this.logger.log(`Catálogo: ${total} produtos disponíveis`);
  }
}

@Module({
  imports: [TypeOrmModule.forFeature([Product])],
  providers: [SeedService],
})
export class SeedModule {}
