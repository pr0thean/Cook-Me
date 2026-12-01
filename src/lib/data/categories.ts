import 'server-only'

import { prismaClient } from '@/lib/prismaClient'
import { recipeCardSelect } from './recipes'

export async function getCategories() {
  return prismaClient.category.findMany()
}

/** Categories for the admin list, alphabetically, with how many recipes use each */
export async function getAdminCategories() {
  return prismaClient.category.findMany({
    select: {
      id: true,
      name: true,
      slug: true,
      imageUrl: true,
      _count: { select: { recipes: true } },
    },
    orderBy: { name: 'asc' },
  })
}

export type AdminCategory = Awaited<ReturnType<typeof getAdminCategories>>[number]

export async function getCategoryBySlug(slug: string) {
  return prismaClient.category.findUnique({
    where: { slug },
    include: {
      recipes: {
        select: recipeCardSelect,
        orderBy: { createdAt: 'desc' },
      },
    },
  })
}
