import { LoadingRegion, Skeleton, SkeletonCourseCard } from '../ui/Skeleton';

/** Generic page skeleton while a lazy route chunk loads. */
export function PageSkeleton() {
  return (
    <LoadingRegion className="flex flex-col gap-6">
      <Skeleton className="h-8 w-1/2 max-w-sm" />
      <Skeleton className="h-14 w-full rounded-md" />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <SkeletonCourseCard />
        <SkeletonCourseCard />
        <SkeletonCourseCard />
      </div>
    </LoadingRegion>
  );
}
