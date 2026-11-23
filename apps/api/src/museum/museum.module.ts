import { Module } from '@nestjs/common';
import { MuseumController, PublicCollectionsController, PublicSettingsController } from './museum.controller.js';
import { MuseumService } from './museum.service.js';

@Module({ controllers: [MuseumController,PublicCollectionsController,PublicSettingsController],providers: [MuseumService] })
export class MuseumModule {}
