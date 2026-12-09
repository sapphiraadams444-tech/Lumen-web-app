/** Hackathon release: free courses are open; paid courses are still being prepared. */
export function isCourseComingSoon(course: { priceNaira: number }): boolean {
  return course.priceNaira > 0;
}
