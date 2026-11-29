import {Zip, ZipPassThrough} from 'fflate'

export async function zipVideos(files: {name:string, blob:Blob}[]):Promise<Blob> {
  const parts: ArrayBuffer[] = []
  let error: Error | null = null
  const zip = new Zip((problem, data) => {
    if (problem) error = problem
    else parts.push(new Uint8Array(data).buffer)
  })
  for (const file of files) {
    const entry = new ZipPassThrough(file.name)
    zip.add(entry)
    const reader = file.blob.stream().getReader()
    try {
      for (;;) {
        const chunk = await reader.read()
        if (chunk.done) break
        entry.push(chunk.value)
        if (error) throw error
      }
      entry.push(new Uint8Array(), true)
    } finally { reader.releaseLock() }
  }
  zip.end()
  if (error) throw error
  return new Blob(parts, {type:'application/zip'})
}
