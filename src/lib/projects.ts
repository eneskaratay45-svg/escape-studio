export interface Project {
  id: string
  name: string
  createdAt: string
  settings: unknown
  music?: File
  video?: Blob
}

async function openProjects(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('escape-studio', 1)
    request.onupgradeneeded = () => request.result.createObjectStore('projects', { keyPath: 'id' })
    request.onerror = () => reject(request.error)
    request.onsuccess = () => resolve(request.result)
  })
}

async function transact<T>(mode: IDBTransactionMode, operate: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openProjects()
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = db.transaction('projects', mode)
      const request = operate(transaction.objectStore('projects'))
      transaction.oncomplete = () => resolve(request.result)
      transaction.onabort = () => reject(transaction.error || new Error('Yerel depolama işlemi iptal edildi.'))
      transaction.onerror = () => reject(transaction.error)
    })
  } finally { db.close() }
}

export async function saveProject(name: string, settings: unknown, music?: File, video?: Blob) {
  const title = name.trim()
  if (!title) throw new Error('Bir proje adı girin.')
  const estimate = await navigator.storage?.estimate?.()
  const size = (music?.size || 0) + (video?.size || 0) + new Blob([JSON.stringify(settings)]).size
  if (estimate?.quota && size > estimate.quota - (estimate.usage ?? 0)) throw new Error('Proje için yeterli tarayıcı depolama alanı yok.')
  const id = crypto.randomUUID()
  const project: Project = {id, name: title.slice(0,120), createdAt: new Date().toISOString(), settings, music, video}
  await transact('readwrite', store => store.add(project))
  return id
}

export async function listProjects(): Promise<Project[]> {
  const projects: Project[] = await transact('readonly', store => store.getAll())
  return projects.sort((a,b) => b.createdAt.localeCompare(a.createdAt))
}

export async function removeProject(id:string) { await transact('readwrite', store => store.delete(id)) }

export function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = name
  anchor.click()
  setTimeout(() => URL.revokeObjectURL(url), 30000)
}

export function downloadSettings(settings: unknown) {
  downloadBlob(new Blob([JSON.stringify({format:'escape-studio', version:1, settings}, null, 2)], {type:'application/json'}), 'escape-studio.json')
}

export async function readSettings(file: File): Promise<unknown> {
  if (file.size > 1024 * 1024) throw new Error('Ayar dosyası 1 MB sınırını aşıyor.')
  let json
  try { json = JSON.parse(await file.text()) } catch { throw new Error('Geçerli bir JSON dosyası seçin.') }
  if (json?.format !== 'escape-studio' || json.version !== 1 || !json.settings || typeof json.settings !== 'object' || Array.isArray(json.settings)) throw new Error('Escape Studio proje biçimi tanınmadı.')
  return json.settings
}
