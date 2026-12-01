import { NotFoundScreen } from '@/components/molecules/NotFoundScreen'

/** Also shown for old URLs: the slug follows the name, so renaming a category changes its address */
export default function CategoryNotFound() {
  return <NotFoundScreen message="Category not found" />
}
