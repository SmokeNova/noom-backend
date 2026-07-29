import { Test, TestingModule } from '@nestjs/testing';
import { AppController } from './app.controller';
import { describe, it, expect, beforeEach } from 'vitest';

describe('AppController', () => {
  let appController: AppController;

  beforeEach(async () => {
    const app: TestingModule = await Test.createTestingModule({
      controllers: [AppController],
    }).compile();

    appController = app.get<AppController>(AppController);
  });

  describe('root', () => {
    it('should return API info', () => {
      const result = appController.getRoot();
      expect(result).toHaveProperty('name', 'Noom API');
      expect(result).toHaveProperty('version', '0.1.0');
    });
  });
});
