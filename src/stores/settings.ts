import {create} from 'zustand'
import {initialSetup,type Setup} from '../components/studio/Advanced'

type SettingsStore = {
  settings: Setup
  setSettings: (next: Setup | ((current:Setup)=>Setup)) => void
}
export const useSettings = create<SettingsStore>(set => ({
  settings: initialSetup,
  setSettings: next => set(({settings})=>({settings:typeof next==='function'?next(settings):next})),
}))
