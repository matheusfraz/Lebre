import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { BusinessRules } from '../../config/business-rules';
import { PrismaService, type Tx } from '../../database/prisma.service';
import { RowLocks } from '../../database/row-locks';
import { StoragePaths, isWorkPhotoPath } from '../../integrations/supabase/storage-paths';
import { SupabaseStorageService } from '../../integrations/supabase/supabase-storage.service';
import { AddWorkPhotoDto } from './dto/work-photo.dto';

interface WorkPhotoRow {
  id: string;
  caption: string | null;
  photoPath: string;
  thumbPath: string;
}

/**
 * "Trabalhos feitos": photos of finished work on the profile of a professional, up to `MAX_WORK_PHOTOS`. Each is two files
 * in the public bucket, the photo and a small copy the profile loads. Deleting one deletes both.
 */
@Injectable()
export class WorkPhotosService {
  private readonly logger = new Logger(WorkPhotosService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: SupabaseStorageService,
  ) {}

  /** In the order they were added. */
  async list(professionalId: string) {
    const photos = await this.prisma.workPhoto.findMany({ where: { professionalId }, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] });
    return photos.map((p) => this.shown(p));
  }

  /** What the app and the admin site get: addresses, never the stored paths. */
  shown({ id, caption, photoPath, thumbPath }: WorkPhotoRow) {
    return { id, caption, thumbUrl: this.storage.publicUrl(thumbPath), url: this.storage.publicUrl(photoPath) };
  }

  /** One link per file: the app asks for two, one for the photo and one for the small copy. */
  createUploadUrl(professionalId: string) {
    return this.storage.createUploadUrl('public', StoragePaths.workPhoto(professionalId));
  }

  async add(professionalId: string, { photoPath, thumbPath, caption }: AddWorkPhotoDto) {
    const paths = [photoPath, thumbPath];
    if (photoPath === thumbPath || !paths.every((p) => isWorkPhotoPath(p, professionalId)))
      throw new BadRequestException('Invalid photo paths');
    const photo = await this.prisma.$transaction(async (tx) => {
      // One at a time, so photos sent together do not pass the limit.
      await RowLocks.professional(tx, professionalId);
      const mine = await tx.workPhoto.findMany({ where: { professionalId }, select: { photoPath: true, thumbPath: true } });
      if (mine.length >= BusinessRules.MAX_WORK_PHOTOS) {
        throw new ConflictException({
          message: `Você já tem ${BusinessRules.MAX_WORK_PHOTOS} fotos. Para colocar outra, apague uma delas.`,
          code: 'work_photo_limit',
        });
      }
      if (mine.some((m) => paths.includes(m.photoPath) || paths.includes(m.thumbPath)))
        throw new BadRequestException('Invalid photo paths');
      return tx.workPhoto.create({ data: { professionalId, photoPath, thumbPath, caption: caption?.trim() || null } });
    });
    return this.shown(photo);
  }

  async setCaption(professionalId: string, id: string, caption?: string) {
    const { count } = await this.prisma.workPhoto.updateMany({
      where: { id, professionalId },
      data: { caption: caption?.trim() || null },
    });
    if (!count) throw new NotFoundException('Photo not found');
    return this.shown(await this.prisma.workPhoto.findUniqueOrThrow({ where: { id } }));
  }

  async remove(professionalId: string, id: string): Promise<{ deleted: true }> {
    await this.removeFiles(await this.removeRow(this.prisma, professionalId, id));
    return { deleted: true };
  }

  /** Takes the photo out of the profile and answers its files, to delete with `removeFiles` once the transaction went through. */
  async removeRow(tx: Tx, professionalId: string, id: string): Promise<string[]> {
    const photo = await tx.workPhoto.findFirst({ where: { id, professionalId } });
    const { count } = await tx.workPhoto.deleteMany({ where: { id, professionalId } });
    if (!photo || !count) throw new NotFoundException('Photo not found');
    return [photo.photoPath, photo.thumbPath];
  }

  /** The profile no longer shows them: a failure only leaves orphan files, so it is logged. */
  async removeFiles(paths: string[]): Promise<void> {
    await this.storage.remove('public', paths).catch((error) => this.logger.error(`Work photos were not removed: ${error}`));
  }
}
