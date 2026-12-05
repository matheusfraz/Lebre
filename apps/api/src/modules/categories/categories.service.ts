import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { CreateCategoryDto } from './dto/create-category.dto';
import { UpdateCategoryDto } from './dto/update-category.dto';

@Injectable()
export class CategoriesService {
  constructor(private readonly prisma: PrismaService) {}

  listActive() {
    return this.prisma.category.findMany({ where: { active: true }, orderBy: { name: 'asc' } });
  }

  create({ relatedCategoryIds, ...data }: CreateCategoryDto) {
    return this.prisma.category.create({
      data: {
        ...data,
        related: relatedCategoryIds ? { create: relatedCategoryIds.map((relatedCategoryId) => ({ relatedCategoryId })) } : undefined,
      },
    });
  }

  update(id: string, { relatedCategoryIds, ...data }: UpdateCategoryDto) {
    return this.prisma.category.update({
      where: { id },
      data: {
        ...data,
        related: relatedCategoryIds
          ? { deleteMany: {}, create: relatedCategoryIds.map((relatedCategoryId) => ({ relatedCategoryId })) }
          : undefined,
      },
    });
  }
}
