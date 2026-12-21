import { stat } from 'node:fs/promises'
import { isAbsolute, resolve, sep } from 'node:path'

/**
 * Return download records whose file is no longer a regular file inside the
 * current download root. The library is a persistent record, not a directory
 * listing, so callers must reconcile it before presenting "downloaded" state.
 */
export async function findMissingDownloadRecords(root, downloads) {
  if (!Array.isArray(downloads) || downloads.length === 0) return []
  let base
  try {
    base = resolve(root)
    if (!(await stat(base)).isDirectory()) return downloads.slice()
  } catch {
    return downloads.slice()
  }
  const missing = []
  for (const record of downloads) {
    const relative = record && typeof record.path === 'string' ? record.path : ''
    if (relative === '' || isAbsolute(relative) || relative.includes('\0')) {
      missing.push(record)
      continue
    }
    const absolute = resolve(base, relative)
    if (absolute === base || !absolute.startsWith(base + sep)) {
      missing.push(record)
      continue
    }
    try {
      if (!(await stat(absolute)).isFile()) missing.push(record)
    } catch {
      missing.push(record)
    }
  }
  return missing
}
