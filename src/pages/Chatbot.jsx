import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Bot, RefreshCw, Send } from 'lucide-react'
import { Button, Card, Loader } from '../ui'
import AnswerCard from '../ui/AnswerCard'
import { chatKey } from '../core/privacy'
import { api } from '../core/api'
import { useAuth } from '../core/auth'
import './chatbot.css'

const GREETING = { sender: 'bot', text: 'Hello 👋 I’m the SVES AI assistant. Ask me about equipment and labs, for example “GPU server specification”, “Which labs have projectors?” or “How many computers are in VWU?”' }

/** Each person gets their own chat: it is replaced when someone signs in or out, and never shown to anyone else. */
export default function Chatbot() {
  const { user, ready } = useAuth()
  if (!ready) return <div style={{ padding: 48, textAlign: 'center' }}><Loader label="Loading…" /></div>
  return <Chat key={chatKey(user)} user={user} />
}

/** For the central administrator: whether the AI help for unusual wording is connected. */
function AiStatus() {
  const [s, setS] = useState(null)
  useEffect(() => { let on = true; api('/chatbot/ai-status').then((r) => on && setS(r)).catch(() => {}); return () => { on = false } }, [])
  if (!s) return null
  return <p className="muted chat-ai" role="status">{s.state === 'ok' ? `AI help for unusual wording: connected (${s.model}).`
    : s.state === 'missing' ? 'AI help for unusual wording: off, because GROK_API_KEY is not set on the server. Common questions still work.'
    : `AI help for unusual wording: not working. ${s.reason} Common questions still work.`}</p>
}

function Chat({ user }) {
  const internal = user && ['principal', 'hod', 'lab_incharge', 'admin', 'college_admin', 'chairman'].includes(user.role)
  const wholeSociety = user?.role === 'chairman' || user?.role === 'admin'
  const [pubChoice, setPub] = useState(null) // null = follow the default for this user
  const pub = pubChoice ?? !internal
  const KEY = chatKey(user)
  const [messages, setMessages] = useState(() => {
    try { const s = sessionStorage.getItem(KEY); return s ? JSON.parse(s) : [GREETING] } catch { return [GREETING] }
  })
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const bottomRef = useRef(null)

  useEffect(() => {
    const last = messages[messages.length - 1]
    if (messages.length > 1) bottomRef.current?.parentElement?.querySelector(last.sender === 'bot' && !loading ? '[data-last]' : '[data-end]')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
  }, [messages, loading])
  useEffect(() => { try { if (messages.length > 1) sessionStorage.setItem(KEY, JSON.stringify(messages)) } catch { /* storage unavailable */ } }, [messages, KEY])

  const clearChat = () => { try { sessionStorage.removeItem(KEY) } catch { /* ignore */ } setMessages([GREETING]) }

  const sendMessage = async () => {
    const q = input.trim()
    if (!q || loading) return
    setMessages((p) => [...p, { sender: 'user', text: q }])
    setInput(''); setLoading(true)
    try {
      const res = await api('/chatbot/chat', { method: 'POST', body: { question: q, scope: pub ? 'public' : 'mine' } })
      setMessages((p) => [...p, { sender: 'bot', text: res.answer, card: res.card, sources: res.sources }])
    } catch (e) {
      setMessages((p) => [...p, { sender: 'bot', text: e.message || 'Something went wrong. Please try again.' }])
    }
    setLoading(false)
  }

  return (
    <div className="chat-wrap fade-up">
      {user?.role === 'admin' && <AiStatus />}
      <Card className="chat">
        <div className="chat-head"><Bot size={22} /><div><b>SVES AI Assistant</b><small>{pub ? 'Answers from published labs and equipment' : wholeSociety ? 'Answers from the records of all colleges' : 'Answers from your college / department records'}</small></div>
          {internal && <span className="spacer" />}
          {internal && <div className="row" style={{ gap: 6 }}><button className={`chip ${!pub ? 'on' : ''}`} onClick={() => setPub(false)}>{wholeSociety ? 'All colleges' : 'Mine'}</button><button className={`chip ${pub ? 'on' : ''}`} onClick={() => setPub(true)}>All published</button></div>}</div>
        <div className="chat-body" aria-live="polite">
          {messages.map((m, i) => (
            <div key={i} className={`bubble ${m.sender} ${m.card ? 'wide' : ''}`} data-last={i === messages.length - 1 ? '' : undefined}>{m.card ? <AnswerCard answer={m.card} /> : m.text}
              {m.sources?.length > 0 && <div className="sources">{m.sources.map((s) => <Link key={`${s.kind}-${s.id}`} to={s.url} className="src">{s.title}</Link>)}</div>}
            </div>))}
          {loading && <div className="bubble bot typing"><span /><span /><span /></div>}
          <div ref={bottomRef} data-end="" />
        </div>
        <div className="chat-foot">
          <input className="input" placeholder="Type your question…" value={input} onChange={(e) => setInput(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && sendMessage()} aria-label="Your question" />
          <Button onClick={sendMessage} disabled={loading}><Send size={16} /> Send</Button>
          <Button variant="ghost" onClick={clearChat} aria-label="Clear chat"><RefreshCw size={16} /></Button>
        </div>
      </Card>
    </div>
  )
}
