import { useRef, useState } from 'react'
import { useStore } from '../store'
import type { TemplateIndexEntry } from '../types'
import { createFreeBrief, type FreePromptMode } from '../lib/free-prompt'
import { FREE_MODES } from '../lib/free-modes'
import { useToast } from './ui'
import { CoachConnection } from './CoachConnection'
import { ImageStart } from './ImageStart'

const samples: Record<FreePromptMode, string> = {
  image: '비 오는 밤, 노란 우산을 쓰고 버스를 기다리는 고양이',
  web: '구름을 누르면 소나기가 내리는 작은 섬을 돌려 보고 싶어요.',
  video: '새벽빛이 비치자 유리병 속 꽃봉오리가 천천히 피어난다.',
}

export function Start({ onCreated, onOpening }: { onCreated: (destination?: 'brief' | 'image' | 'refine' | 'prompt') => void; onOpening?: () => void }) {
  const { index, projects, createProject, openProject, deleteProject, importProject } = useStore()
  const [picked, setPicked] = useState<TemplateIndexEntry | null>(null)
  const [name, setName] = useState('')
  const [idea, setIdea] = useState('')
  const [mode, setMode] = useState<FreePromptMode | null>(null)
  const [creating, setCreating] = useState(false)
  const [deleting, setDeleting] = useState<string | null>(null)
  const [entryMethod, setEntryMethod] = useState<'text' | 'image'>('text')
  const ideaInput = useRef<HTMLTextAreaElement>(null)
  const createPending = useRef(false)
  const deletePending = useRef(false)
  const file = useRef<HTMLInputElement>(null)
  const toast = useToast()
  const freeEntry = index.find(e => e.id === 'free-scene')

  const canStart = Boolean(entryMethod === 'text' && freeEntry && mode && idea.trim() && !creating)
  const startScene = async (destination: 'refine' | 'prompt') => {
    if (!canStart || !mode || !freeEntry || createPending.current) return
    createPending.current = true
    setCreating(true)
    try {
      await createProject(freeEntry, idea.trim().split('\n')[0].slice(0, 48), createFreeBrief(idea, mode))
      onCreated(destination)
    } catch (err) {
      toast((err as Error).message)
    } finally {
      createPending.current = false
      setCreating(false)
    }
  }

  return (
    <div className="stack start-stack">
      <section className="card stack free-start" aria-labelledby="start-title">
        <div className="start-intro">
          <h1 id="start-title">어떤 장면을 만들고 싶나요?</h1>
          <p className="muted">{entryMethod === 'text'
            ? '한 줄만 적어 보세요. 질문에 답하며 제작용 프롬프트를 만들 수 있어요.'
            : '참고 이미지에서 유지할 특징과 바꿀 부분을 정해 프롬프트를 만들어요.'}</p>
        </div>
        <div className="start-methods" role="group" aria-label="장면 시작 방법">
          <button type="button" className={`start-method ${entryMethod === 'text' ? 'on' : ''}`} aria-pressed={entryMethod === 'text'} disabled={creating} onClick={() => setEntryMethod('text')}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 5h16M12 5v15M8 20h8" /></svg><span>글로 시작</span></button>
          <button type="button" className={`start-method ${entryMethod === 'image' ? 'on' : ''}`} aria-pressed={entryMethod === 'image'} disabled={creating} onClick={() => setEntryMethod('image')}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="3" /><circle cx="8" cy="8" r="1.5" /><path d="m3 17 6-6 4 4 3-3 5 5" /></svg><span>이미지로 시작</span></button>
        </div>
        <div className="stack text-start" hidden={entryMethod !== 'text'}>
          <form id="free-scene-form" className="stack" onSubmit={event => {
            event.preventDefault()
            return startScene('refine')
          }}>
            <div className="free-start-input">
              <div className="scene-input-label">
                <label htmlFor="first-idea">장면 아이디어</label>
                {!idea.trim() && <button type="button" className="ghost sample-insert" disabled={creating} onClick={() => {
                  if (idea.trim()) return
                  setMode(mode ?? 'image')
                  setIdea(samples[mode ?? 'image'])
                  ideaInput.current?.focus()
                }}>{mode ? '예시 넣기' : '이미지 예시 넣기'} <span aria-hidden="true">＋</span></button>}
              </div>
              <textarea id="first-idea" ref={ideaInput} required rows={3} value={idea} disabled={creating}
                onChange={event => setIdea(event.target.value)} placeholder={`예) ${samples[mode ?? 'image']}`} aria-describedby="free-start-hint" />
            </div>
            <fieldset className="free-mode-fieldset" disabled={creating}>
              <legend>만들 결과물</legend>
              <div className="free-mode-grid">{FREE_MODES.map(item =>
                <button type="button" key={item.id} className={`choice big ${mode === item.id ? 'on' : ''}`}
                  aria-pressed={mode === item.id} onClick={() => setMode(item.id)}>
                  <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">
                    {item.id === 'image' ? <path d="M3 5h18v14H3z M3 16l6-6 5 5 3-3 4 4 M16 8.5v.1" />
                      : item.id === 'web' ? <path d="M12 2 3 7v10l9 5 9-5V7z M3 7l9 5 9-5 M12 12v10" />
                      : <path d="M4 5h16a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z M10 9l5 3-5 3z" />}
                  </svg>
                  <span>{item.label}</span><span className="hint">{item.hint}</span>
                </button>)}
              </div>
            </fieldset>
          </form>
          <div className="free-start-action">
            <p className="small muted" role="status" id="free-start-hint">
              {!idea.trim() ? '별도 설치 없이 시작할 수 있어요.' : !mode ? '어떤 결과물을 만들지 골라 주세요.' : '기본 질문 3개 중 필요한 만큼만 답하세요.'}
            </p>
            <div className="start-actions">
              <button type="submit" form="free-scene-form" disabled={!canStart}>{creating ? '저장 중…' : '첫 질문 보기'} <span aria-hidden="true">→</span></button>
              <button type="button" className="ghost" disabled={!canStart} onClick={() => startScene('prompt')}>바로 프롬프트 보기</button>
            </div>
          </div>
          <details className="example-templates">
            <summary>
              <span className="example-summary-copy">
                <span className="example-summary-title">3D 웹 템플릿</span>
                <span className="example-summary-hint">미니어처 섬 · 제품 연출</span>
              </span>
            </summary>
            <div className="stack">
              <p className="small muted">3D 웹 예시예요. 장면을 고르면 정해진 선택지를 따라 새 프로젝트를 시작할 수 있어요.</p>
              <div className="template-grid">{index.filter(e => e.id !== 'free-scene').map(e => <button type="button" key={e.id} className={`choice template-card ${picked?.id === e.id ? 'on' : ''}`} onClick={() => setPicked(e)} aria-pressed={picked?.id === e.id}><span className="template-title">{e.name}</span><span className="hint">{e.description}</span></button>)}</div>
              {picked && <form className="project-create" onSubmit={async e => { e.preventDefault(); if (creating) return; setCreating(true); try { await createProject(picked, name.trim()); onCreated() } catch (err) { toast((err as Error).message) } finally { setCreating(false) } }}><label className="stack"><span className="small">프로젝트 이름 <span className="muted">· 선택</span></span><input type="text" placeholder={picked.name} value={name} onChange={e => setName(e.target.value)} /></label><button type="submit" disabled={creating}>{creating ? '프로젝트 생성 중…' : '예시로 시작'} <span aria-hidden="true">→</span></button></form>}
            </div>
          </details>
        </div>
        <ImageStart entry={freeEntry} active={entryMethod === 'image'} disabled={creating} onBusyChange={setCreating} onCreated={onCreated} />
        {!freeEntry && <p className="small muted" role="status">시작 화면을 불러오지 못했어요. 잠시 후 새로고침해 주세요.</p>}
      </section>

      <CoachConnection collapsed setupOnly />

      <section className="card saved-projects"><div className="section-title"><h2 className="saved-projects-heading"><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false"><rect x="3" y="3" width="18" height="4" rx="1" /><path d="M5 7v13h14V7M10 11h4" /></svg>내 프로젝트</h2><span className="small muted">저장한 장면</span></div>{projects.map(p => <div className="project-row" key={p.id}><div className="grow"><div className="name">{p.name}</div><div className="small muted">{p.freeform ? `자유 장면 · ${FREE_MODES.find(m => m.id === p.freeform?.mode)?.label ?? ''}` : index.find(e => e.id === p.templateId)?.name ?? p.templateId} · 마지막 수정 {new Date(p.updatedAt).toLocaleDateString()} · 수정 요청 {p.iterations.length}회</div></div><div className="project-row-actions"><button type="button" className="secondary" disabled={deleting !== null} onClick={() => { onOpening?.(); openProject(p.id) }}>열기</button><button type="button" className="project-delete" title="프로젝트 삭제" aria-label={`${p.name} 프로젝트 삭제`} disabled={deleting !== null} onClick={async () => {
        if (deletePending.current || !window.confirm(`“${p.name}” 프로젝트를 이 브라우저에서 삭제할까요?\n내보낸 JSON 파일이 없으면 되살릴 수 없어요.`)) return
        deletePending.current = true
        setDeleting(p.id)
        try { await deleteProject(p.id); toast('프로젝트를 삭제했어요.') }
        catch (err) { toast(`프로젝트를 삭제하지 못했어요. ${(err as Error).message}`) }
        finally { deletePending.current = false; setDeleting(null) }
      }}><span aria-hidden="true">×</span></button></div></div>)}
        {projects.length === 0 && <p className="small muted projects-empty">아직 저장한 프로젝트가 없어요.</p>}

        <div className="import-project row">
          <div><h3>프로젝트 파일 열기</h3><p className="small muted" id="project-import-help">내보낸 JSON 파일로 참고 이미지와 기록까지 불러와요.</p></div>
          <button type="button" className="ghost" aria-describedby="project-import-help" disabled={deleting !== null} onClick={() => file.current?.click()}>JSON 열기</button>
          <input ref={file} type="file" accept="application/json,.json" hidden onChange={async e => { const f = e.target.files?.[0]; if (!f) return; try { await importProject(await f.text()); onCreated(); toast('프로젝트를 불러왔어요.') } catch (err) { toast((err as Error).message) } e.target.value = '' }} />
        </div>
        <p className="local-storage-note">내용은 이 브라우저에 저장돼요. 보관 · 설정에서 JSON 파일로 내보내면 다른 기기에서도 이어갈 수 있어요.</p>
      </section>
    </div>
  )
}
