import { Controller, Get } from '@nestjs/common';

@Controller()
export class AppController {
  @Get()
  getRoot() {
    return {
      name: 'Noom API',
      version: '0.1.0',
      docs: '/health',
    };
  }
}
