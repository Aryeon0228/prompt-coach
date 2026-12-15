import type { FreePromptMode } from './free-prompt'

export const FREE_MODES: Array<{ id: FreePromptMode; label: string; hint: string }> = [
  { id: 'image', label: '2D 이미지', hint: '한 장의 그림' },
  { id: 'web', label: '3D 웹', hint: '직접 조작하는 장면' },
  { id: 'video', label: '영상', hint: '움직이는 장면' },
]
