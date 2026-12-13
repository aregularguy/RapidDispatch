interface SkeletonProps {
  className?: string;
}

export function Skeleton({ className = "h-20" }: SkeletonProps) {
  return <div className={`animate-pulse rounded-md bg-gray-200 ${className}`} />;
}
