import 'reflect-metadata';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, describe, it } from 'vitest';
import { LifeController } from '../src/journey/life/life.controller';
import { FoundationAccessGuard } from '../src/journey/life/foundation.guard';
import { assertAuthorizedLifeDatabase } from '../src/journey/life/life-slice-gate';
import { LifeSliceGuard } from '../src/journey/life/life-slice.guard';
import { LifeService } from '../src/journey/life/life.service';

process.env.MK_LIFE_SLICE = '1';
process.env.MK_LIFE_DATABASE = 'mk_life_phase3';
process.env.DATABASE_URL = process.env.DATABASE_URL ?? 'postgresql://mk:mk_local_dev@127.0.0.1:5433/mk_life_phase3';
process.env.MK_CLOCK_DAY = '2026-12-07';

assertAuthorizedLifeDatabase(process.env.DATABASE_URL);

describe('life http gate', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [LifeController],
      providers: [
        LifeSliceGuard,
        { provide: FoundationAccessGuard, useValue: { canActivate: () => true } },
        { provide: LifeService, useValue: {} },
      ],
    }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api/v1');
    await app.init();
  });

  afterAll(async () => {
    await app?.close();
  });

  it('returns 404 when the slice flag is off', async () => {
    process.env.MK_LIFE_SLICE = '0';
    await request(app.getHttpServer()).get('/api/v1/life/snapshot').expect(404);
    await request(app.getHttpServer()).get('/api/v1/life/template').expect(404);
    process.env.MK_LIFE_SLICE = '1';
  });

  it('returns 404 when the database name is not authorized', async () => {
    const previous = process.env.DATABASE_URL;
    process.env.DATABASE_URL = 'postgresql://mk:x@127.0.0.1:5433/maximuskratos';
    await request(app.getHttpServer()).get('/api/v1/life/snapshot').expect(404);
    process.env.DATABASE_URL = previous;
  });

  it('returns 404 when the host is not local', async () => {
    const previous = process.env.DATABASE_URL;
    process.env.DATABASE_URL = 'postgresql://mk:x@8.8.8.8:5433/mk_life_phase1';
    await request(app.getHttpServer()).get('/api/v1/life/snapshot').expect(404);
    process.env.DATABASE_URL = previous;
  });
});
