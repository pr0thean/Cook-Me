import { NotFoundScreen } from '@/components/molecules/NotFoundScreen'

/** Also shown for old URLs: the slug follows the title, so renaming a recipe changes its address */
export default function RecipeNotFound() {
  return <NotFoundScreen message="Recipe not found" />
}
