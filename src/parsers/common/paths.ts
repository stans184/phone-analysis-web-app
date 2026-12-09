/** 경로의 마지막 구성요소. tar·zip 은 '/', Windows 드래그 경로는 '\' 를 쓸 수 있다. */
export function baseName(path: string): string {
  const parts = path.split(/[\\/]/);
  return parts[parts.length - 1] ?? path;
}
