import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { AuthGuard } from '../auth/guards/auth.guard';
import type { SessionUser } from '../auth/auth.service';
import { RateLimit } from '../ratelimit/ratelimit.decorator';
import { RateLimitGuard } from '../ratelimit/ratelimit.guard';
import { CreateFolderDto, DeleteFolderDto, UpdateFolderDto } from './dto/folder.dto';
import { FoldersService } from './folders.service';
import type { FolderNode } from './folder-tree';

/** `AuthGuard` first, so the limiter's `'user'` scope can see who is calling. */
@Controller('folders')
@UseGuards(AuthGuard, RateLimitGuard)
export class FoldersController {
  constructor(private readonly folders: FoldersService) {}

  @Get()
  tree(@CurrentUser() user: SessionUser): Promise<{ folders: FolderNode[]; maxFolders: number }> {
    return this.folders.tree(user);
  }

  /**
   * 60 per hour. The twenty-folder quota is the real bound; this only stops a
   * loop turning twenty allowed creations into twenty thousand refused ones,
   * each of which is a round trip on a 0.1 CPU instance.
   */
  @Post()
  @RateLimit({ limit: 60, windowSec: 3600, scope: 'user' })
  create(@CurrentUser() user: SessionUser, @Body() body: CreateFolderDto): Promise<FolderNode> {
    return this.folders.create(user, body);
  }

  @Patch(':id')
  @RateLimit({ limit: 120, windowSec: 3600, scope: 'user' })
  update(
    @CurrentUser() user: SessionUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateFolderDto,
  ): Promise<FolderNode> {
    return this.folders.update(user, id, body);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RateLimit({ limit: 60, windowSec: 3600, scope: 'user' })
  remove(
    @CurrentUser() user: SessionUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: DeleteFolderDto,
  ): Promise<void> {
    return this.folders.remove(user, id, query);
  }
}
