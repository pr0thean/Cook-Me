'use client'

import { NotFoundScreen } from '@/components/molecules/NotFoundScreen'

export default function ErrorBoundary() {
  return <NotFoundScreen message="Recipe not found" />
}
