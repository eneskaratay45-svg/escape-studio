import 'fake-indexeddb/auto'
import {test, expect} from 'vitest'
import {unzipSync} from 'fflate'
import {listProjects, saveProject, removeProject, readSettings} from '../../src/lib/projects'
import {zipVideos} from '../../src/lib/batch'

test('yerel ayarlar bir işlemde yazılır, okunur ve silinir', async () => {
  const settings = {physics:{ringCount:2000},seed:20}
  const id = await saveProject('Gece',settings)
  const saved = (await listProjects()).find(p => p.id === id)
  expect(saved?.settings).toEqual(settings)
  expect(saved?.music).toBeUndefined()
  await removeProject(id)
  expect((await listProjects()).some(p => p.id === id)).toBe(false)
})

test('sürüm bilgisi olan JSON okunur, bozuk projeler hata verir', async () => {
  const file = (json:string) => new File([json],'project.json')
  await expect(readSettings(file('{"format":"escape-studio","version":1,"settings":{"fps":60}}'))).resolves.toEqual({fps:60})
  for (const value of ['{','null','{}','{"format":"escape-studio","version":99,"settings":{}}']) {
    await expect(readSettings(file(value))).rejects.toThrow()
  }
})

test('ZIP her videonun baytlarını ve dosya adını korur', async () => {
  const binary = new Uint8Array([0,1,255,32,80])
  const files = [1,2,3].map(i => ({name:`escape-${i}.mp4`, blob:new Blob([binary])}))
  const zip = unzipSync(new Uint8Array(await (await zipVideos(files)).arrayBuffer()))
  expect(Object.keys(zip)).toEqual(files.map(f => f.name))
  for (const file of files) expect(zip[file.name]).toEqual(binary)
})
