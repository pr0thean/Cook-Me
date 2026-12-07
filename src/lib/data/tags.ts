import 'server-only'

import { prismaClient } from '@/lib/prismaClient'

export async function getTags() {
  return prismaClient.tag.findMany()
}

/** Tags for the admin list, alphabetically, with how many recipes use each */
export async function getAdminTags() {
  return prismaClient.tag.findMany({
    select: { id: true, name: true, _count: { select: { recipes: true } } },
    orderBy: { name: 'asc' },
  })
}

export type AdminTag = Awaited<ReturnType<typeof getAdminTags>>[number]
