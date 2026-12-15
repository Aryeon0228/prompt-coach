import { useEffect, useId, useRef, useState } from 'react'
import {
  COACHING_ANSWER_LIMIT,
  createGuidedSession,
  getCoachingQuestions,
  guidedStep,
  type CoachingField,
  type GuidedSession,
} from '../lib/coach-conversation'
import { coachingSource, createPromptCoaching } from '../lib/coach-handoff'
import { createFreeBrief } from '../lib/free-prompt'
import { adoptReviewedConditions, coachingContext, confirmGuidedAnswer } from '../lib/coaching-context'
import type { Project } from '../types'
import { useStore } from '../store'
import '../coach-conversation.css'

const SOURCE_LIMIT = 100000
const MODE_LABELS = { image: '이미지', video: '영상', web: '3D 웹 장면' }

export function CoachConversation({ onPreview, onEdit, onHandoff }: {
  onPreview: () => void
  onEdit: (field?: CoachingField) => void
  onHandoff: () => void
}) {
  const { project, updateProject } = useStore()
  const id = useId()
  const [editing, setEditing] = useState<{ projectId: string; field: CoachingField } | null>(null)
  const [reviewedSource, setReviewedSource] = useState<{ projectId: string; source: string } | null>(null)
  const questionHeading = useRef<HTMLHeadingElement>(null)
  const answerBox = useRef<HTMLTextAreaElement>(null)
  const answerComposing = useRef(false)
  const completionHeading = useRef<HTMLHeadingElement>(null)
  const focusRequested = useRef(false)
  const focusProjectId = useRef<string | null>(null)
  const brief = project?.freeform ?? createFreeBrief()
  const currentConditions = project ? coachingContext(project).brief : brief
  const source = project ? coachingSource(brief, project.references, project.locks, undefined, project.imagePrompt) : ''
  const sourceFits = source.length <= SOURCE_LIMIT
  const hasIdea = Boolean(brief.idea.trim())
  // Show the first question on entry without writing an empty session to the project.
  const session = project?.promptCoaching?.session ?? (hasIdea && sourceFits ? createGuidedSession(brief, source) : undefined)
  const stale = Boolean(session && (session.source !== source || session.mode !== brief.mode))
  const questions = getCoachingQuestions(brief)
  const historyQuestions = getCoachingQuestions({ ...brief, mode: session?.mode ?? brief.mode })
  const editingField = editing?.projectId === project?.id ? editing?.field : undefined
  const step = session ? guidedStep(brief, session) : undefined
  const nextQuestion = step?.question
  const question = editingField ? questions.find((item) => item.field === editingField) : nextQuestion
  const completed = Boolean(session && (session.completed || !nextQuestion) && !editingField)
  const answerText = question && session
    ? session.drafts[question.field] ?? session.answers[question.field]?.text ?? ''
    : ''
  const history = historyQuestions.filter((item) => session?.answers[item.field] || session?.drafts[item.field]?.trim())
  const answeredCount = history.filter((item) => session?.answers[item.field]?.status === 'answered').length
  const deferredCount = history.filter((item) => session?.answers[item.field]?.status === 'deferred').length
  const unfinishedDraftCount = questions.filter((item) => {
    const draft = session?.drafts[item.field]
    return Boolean(draft?.trim() && draft !== session?.answers[item.field]?.text)
  }).length
  const canContinue = Boolean(session && !stale && sourceFits && hasIdea)

  useEffect(() => {
    answerComposing.current = false
    if (!focusRequested.current) return
    focusRequested.current = false
    if (focusProjectId.current !== project?.id) return
    if (completed) completionHeading.current?.focus()
    else questionHeading.current?.focus()
  }, [project?.id, question?.field, editingField, completed, stale])

  if (!project) return null
  const projectId = project.id

  const requestFocus = () => {
    focusRequested.current = true
    focusProjectId.current = projectId
  }

  // A delayed store update must never change a newly opened project or scene.
  const updateCurrentProject = (change: (current: Project) => Project, allowStale = false) => {
    updateProject((currentProject) => {
      if (currentProject.id !== projectId) return currentProject
      const currentBrief = currentProject.freeform ?? createFreeBrief()
      const currentSource = coachingSource(currentBrief, currentProject.references, currentProject.locks, undefined, currentProject.imagePrompt)
      const currentCoaching = currentProject.promptCoaching ?? createPromptCoaching()
      if (!currentBrief.idea.trim() || currentSource !== source || currentSource.length > SOURCE_LIMIT) return currentProject
      const saved = currentCoaching.session
      if (!saved) {
        if (project.promptCoaching?.session) return currentProject
        return change({
          ...currentProject,
          promptCoaching: { ...currentCoaching, session: createGuidedSession(currentBrief, currentSource) },
        })
      }
      if (!allowStale && (saved.source !== currentSource || saved.mode !== currentBrief.mode)) return currentProject
      return change(currentProject)
    })
  }
  const updateSession = (change: (current: GuidedSession) => GuidedSession) => updateCurrentProject(current => ({
    ...current,
    promptCoaching: { ...current.promptCoaching!, session: change(current.promptCoaching!.session!) },
  }))

  const saveDraft = (text: string) => {
    if (!question || !canContinue) return
    const field = question.field
    updateSession((current) => ({
      ...current,
      drafts: { ...current.drafts, [field]: text.slice(0, COACHING_ANSWER_LIMIT) },
    }))
  }

  const saveAnswer = (deferred = false, finishNow = false) => {
    if (!question || !canContinue || answerComposing.current) return
    if (!deferred && !finishNow && !answerText.trim()) return
    const field = question.field
    const finish = !editingField && (finishNow || step?.last)
    if (!finish) requestFocus()
    updateCurrentProject(current => {
      // Confirm only the active draft, including the last character typed with an IME.
      const confirmed = confirmGuidedAnswer(current, field, deferred)
      if (!finish) return confirmed
      return {
        ...confirmed,
        promptCoaching: {
          ...confirmed.promptCoaching!,
          session: { ...confirmed.promptCoaching!.session!, completed: true },
        },
      }
    })
    setEditing(null)
    if (finish) onPreview()
  }

  const adoptSource = () => {
    if (!sourceFits || !hasIdea || reviewedSource?.projectId !== projectId || reviewedSource.source !== source) return
    requestFocus()
    updateCurrentProject(adoptReviewedConditions, true)
    setEditing(null)
    setReviewedSource(null)
  }

  return (
    <section className="card stack coach-conversation" aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`} className="sr-only">준비된 질문으로 장면 다듬기</h2>
      <details className="conversation-scene">
        <summary>
          <span className="scene-medium">{MODE_LABELS[brief.mode]}</span>
          <span className="scene-snippet">{brief.idea.trim() || '장면 설정 보기'}</span>
          <span className="sr-only">내 장면 보기</span>
        </summary>
        <div className="stack">
          <p className="conversation-text">{brief.idea.trim() || '아직 장면을 적지 않았어요.'}</p>
          <div><button type="button" className="ghost" onClick={() => onEdit()}>현재 조건 확인 · 수정 →</button></div>
        </div>
      </details>

      {stale && <div className="conversation-stale" role="region" aria-label="바뀐 장면 확인">
        <p><b>장면 설정이 바뀌었어요.</b> 답변과 작성 중인 내용은 모두 보관했어요. 현재 장면과 비교한 뒤 이어 써 주세요.</p>
        {session?.mode !== brief.mode && <p className="small">{MODE_LABELS[session!.mode]} → {MODE_LABELS[brief.mode]} · 결과물 종류가 바뀌었어요. 이어 쓰면 새 종류에 맞는 질문이 표시되고, 이전 답변은 그대로 남아요.</p>}
        <p className="small muted">{session?.conditionsApplied ? '현재 장면에 저장된 조건은 그대로 사용해요. 아래 질문 기록은 확인한 뒤 이어 쓸 수 있어요.' : '장면 설정에 이미 쓴 항목은 그 내용을 우선해요. 확인하기 전까지 이전 답변은 새 프롬프트에 반영하지 않아요.'}</p>
        <label className="conversation-review"><input type="checkbox" checked={reviewedSource?.projectId === projectId && reviewedSource.source === source} onChange={(event) => setReviewedSource(event.target.checked ? { projectId, source } : null)} /><span>현재 장면과 아래 답변을 비교했어요</span></label>
        <div className="row"><button type="button" className="secondary" disabled={!hasIdea || !sourceFits || reviewedSource?.projectId !== projectId || reviewedSource.source !== source} onClick={adoptSource}>현재 장면에 답변 이어 쓰기</button><button type="button" className="ghost" onClick={() => onEdit()}>장면 설정 보기 →</button></div>
      </div>}

      {!sourceFits && <p className="conversation-warning" role="status">장면과 참고 메모가 길어 질문 기록을 연결할 수 없어요. 장면 설정에서 필요한 조건만 남겨 주세요.</p>}

      {!hasIdea && <p className="small muted">먼저 만들고 싶은 장면을 한 문장 적어 주세요. <button type="button" className="ghost" onClick={() => onEdit()}>장면 적기 →</button></p>}

      {session && !stale && completed && <div className="stack conversation-complete">
        <h3 ref={completionHeading} tabIndex={-1}>여기까지 정리했어요</h3>
        <p className="muted">답변 {answeredCount}개 · 보류 {deferredCount}개</p>
        <p>확정한 조건은 장면 설정에서 한꺼번에 확인하고 수정할 수 있어요. 더 구체화하고 싶으면 본인 ChatGPT나 Claude에서 질문을 이어가세요.</p>
        {unfinishedDraftCount > 0 && <p className="small muted">작성 중인 답변 {unfinishedDraftCount}개는 아직 확정하지 않았어요. 아래 기록이나 남은 질문에서 이어 쓸 수 있어요.</p>}
        <div className="conversation-result-actions"><button type="button" disabled={!sourceFits || !hasIdea} onClick={onPreview}>정리한 프롬프트 보기 →</button><button type="button" className="secondary" onClick={onHandoff}>내 AI에서 더 구체화</button></div>
        {nextQuestion && <div><button type="button" className="ghost" onClick={() => { requestFocus(); updateSession((current) => ({ ...current, completed: false })) }}>남은 질문 이어가기</button></div>}
      </div>}

      {session && !stale && !completed && question && <form className="stack conversation-question" onSubmit={(event) => { event.preventDefault(); if (!(event.nativeEvent as Event & { isComposing?: boolean })?.isComposing) saveAnswer() }}>
        <div className="conversation-question-meta">
          <span>{editingField ? '답변 이어 쓰기' : step && `${step.label} ${step.number} / ${step.total}`}</span>
          <span>{question.label}</span>
        </div>
        <div className="question-copy">
          <h3 className="question-title" ref={questionHeading} tabIndex={-1} id={`${id}-question`}>{question.question}</h3>
          {editingField && currentConditions[editingField].trim() && <div className="note"><p className="small">이 항목에는 이미 조건이 있어요. 답변을 확정하면 아래 내용으로 바뀌고, 보류하면 현재 조건을 유지해요.</p><p className="small conversation-text">현재: {currentConditions[editingField]}</p><button type="button" className="ghost" onClick={() => onEdit(editingField)}>현재 조건 수정 →</button></div>}
          <div className="conversation-why" id={`${id}-why`}><p>{question.why}</p></div>
        </div>
        <div className="question-response conversation-response">
          <div className="conversation-response-heading"><label className="question-answer-label" htmlFor={`${id}-answer`}>내 답변</label><span className="small muted conversation-character-count">{answerText.length.toLocaleString()} / {COACHING_ANSWER_LIMIT.toLocaleString()}자</span></div>
          <details className="conversation-examples" key={question.field}>
            <summary>답변 예시 보기</summary>
            <p className="small muted">누르면 답변에 추가돼요. 내 장면에 맞게 고친 뒤 저장하세요.</p>
            <div className="conversation-example-list">{question.examples.map((example) => {
              const combined = answerText.trim() ? `${answerText}\n${example}` : example
              return <button key={example} type="button" className="conversation-example" disabled={!canContinue || combined.length > COACHING_ANSWER_LIMIT} aria-label={`예시 넣기: ${example}`} onClick={() => { saveDraft(combined); answerBox.current?.focus() }}><span>{example}</span><span aria-hidden="true">＋</span></button>
            })}</div>
          </details>
          <div className="conversation-answer"><textarea ref={answerBox} id={`${id}-answer`} aria-describedby={`${id}-question ${id}-why ${id}-autosave`} value={answerText} maxLength={COACHING_ANSWER_LIMIT} disabled={!canContinue} rows={3} placeholder="짧게 답해도 괜찮아요." onChange={(event) => saveDraft(event.target.value)} onCompositionStart={() => { answerComposing.current = true }} onCompositionEnd={(event) => { answerComposing.current = false; saveDraft(event.currentTarget.value) }} /></div>
          <div className="conversation-answer-actions">
            <button type="submit" disabled={!canContinue || !answerText.trim()}>{editingField ? '답변 확정 · 조건에 반영' : step?.last ? '저장하고 프롬프트 보기' : '저장하고 다음 질문'}</button>
            <button type="button" className="secondary" disabled={!canContinue} onClick={() => saveAnswer(true)}>{editingField ? '지금은 보류' : step?.last ? '건너뛰고 완성' : '건너뛰기'}</button>
            {editingField
              ? <button type="button" className="ghost" onClick={() => { requestFocus(); setEditing(null) }}>나중에 이어쓰기</button>
              : !step?.last && <button type="button" className="ghost finish-early" disabled={!canContinue} onClick={() => saveAnswer(false, true)}>{answerText.trim() ? '저장하고 프롬프트 보기' : '지금 내용으로 완성'}</button>}
          </div>
          {editingField && <p className="small muted">수정한 내용을 저장하기 전까지는 이전 답변이 유지돼요. 작성 중인 내용도 남아 있어요.</p>}
        </div>
      </form>}

      {history.length > 0 && <details className="conversation-history" open={stale || undefined}>
        <summary>답변 기록 <span className="small muted">{history.length}개</span></summary>
        <ol>{history.map((item) => {
          const saved = session!.answers[item.field]
          const draft = session!.drafts[item.field]
          return <li key={item.field}>
            <div className="conversation-history-title"><h3>{item.label}</h3><span className="small muted">{saved ? saved.status === 'deferred' ? '보류' : '답변 저장됨' : '작성 중'}</span></div>
            <p className="conversation-history-question">{item.question}</p>
            <p className="small muted">{item.why}</p>
            <p className="conversation-text conversation-history-answer">{saved ? saved.status === 'deferred' ? '아직 정하지 않았어요.' : saved.text : draft}</p>
            {saved && draft?.trim() && draft !== saved.text && <p className="small muted">작성 중인 내용도 보관돼 있어요.</p>}
            {!saved && <p className="small muted">아직 확정하지 않은 답변으로, 프롬프트에는 반영되지 않아요.</p>}
            {!stale && saved?.status === 'answered' && currentConditions[item.field] !== saved.text && <p className="small muted">현재 조건은 장면 설정에서 변경했어요. 위 내용은 답변 당시의 기록이에요.</p>}
            <div className="row">{saved?.status === 'answered' && <button type="button" className="ghost" onClick={() => onEdit(item.field)}>장면 설정에서 수정 →</button>}{(!saved || saved.status === 'deferred' || (draft !== undefined && draft !== saved.text)) && <button type="button" className="ghost" disabled={!canContinue} onClick={() => { requestFocus(); setEditing({ projectId, field: item.field }) }}>{saved?.status === 'answered' ? '작성 중인 답변 이어쓰기' : '이어서 답하기'}</button>}</div>
          </li>
        })}</ol>
      </details>}

      <footer className="conversation-footer"><p className="small muted" id={`${id}-autosave`}>건너뛴 답변은 기록에만 남아요. 저장한 답변은 프롬프트에 들어가요.</p>{!completed && <button type="button" className="ghost" onClick={onHandoff}>내 글을 읽고 질문하는 AI로 이어가기 →</button>}</footer>
      <span className="sr-only" role="status" aria-live="polite">{session ? stale ? '장면이 바뀌었어요. 이전 답변을 확인해 주세요.' : completed ? `정리 완료. 저장한 답변 ${answeredCount}개, 보류 ${deferredCount}개.` : `저장한 답변 ${answeredCount}개, 보류 ${deferredCount}개.` : ''}</span>
    </section>
  )
}
