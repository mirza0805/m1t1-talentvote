
import React, { useEffect, useState, useCallback, useRef } from 'react'
import * as THREE from 'three'
import { createClient } from '@supabase/supabase-js'
import {
  Trophy, Users, Vote, Plus, LogOut, Lock, BarChart3,
  RefreshCw, CheckCircle, XCircle, Trash2, Star, Pencil, Image as ImageIcon
} from 'lucide-react'
import './style.css'

const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_ANON_KEY
)


function getDisplayImageUrl(rawUrl) {
  if (!rawUrl) return ''
  try {
    const url = new URL(rawUrl.trim())
    if (!['http:', 'https:'].includes(url.protocol)) return ''
    const host = url.hostname.toLowerCase()
    if (host.endsWith('.supabase.co') && url.pathname.startsWith('/storage/v1/object/public/')) return url.toString()

    // Convert common share links into image-friendly URLs.
    if (host === 'drive.google.com' || host === 'docs.google.com') {
      const match = url.pathname.match(/\/file\/d\/([^/]+)/) || url.searchParams.get('id')?.match(/^(.+)$/)
      const fileId = Array.isArray(match) ? match[1] : match
      if (fileId) return `https://drive.google.com/uc?export=view&id=${encodeURIComponent(fileId)}`
    }
    if (host === 'dropbox.com' || host.endsWith('.dropbox.com')) {
      url.searchParams.set('raw', '1')
      return url.toString()
    }
    if (host === 'photos.app.goo.gl' || host === 'photos.google.com') {
      return url.toString()
    }

    // Proxy public image URLs so common hosts with restrictive hotlink rules can display.
    return `https://images.weserv.nl/?url=${encodeURIComponent(url.toString())}`
  } catch {
    return ''
  }
}

function getDeviceKey() {
  let key = localStorage.getItem('talentvote_device')
  if (!key) {
    key = crypto.randomUUID()
    localStorage.setItem('talentvote_device', key)
  }
  return key
}

const VOTIFY_SYMBOLS = [
  { code: 'red-triangle', name: 'Red Triangle', shape: '▲', color: '#FF304F', light: '#FF9AAA', videoUrl: '' },
  { code: 'cyan-cube', name: 'Cyan Cube', shape: '◆', color: '#27DFFF', light: '#A8F3FF', videoUrl: '' },
  { code: 'lime-sphere', name: 'Lime Sphere', shape: '●', color: '#B6FF35', light: '#E0FF9B', videoUrl: '' },
  { code: 'purple-star', name: 'Purple Star', shape: '★', color: '#A970FF', light: '#D9BCFF', videoUrl: '' },
  { code: 'orange-hexagon', name: 'Orange Hexagon', shape: '⬡', color: '#FF982E', light: '#FFD0A0', videoUrl: '' }
]
const VOTIFY_SYMBOL_VIDEO_URLS = {
  'red-triangle': 'https://vhqpynrmqmmuykeyrcch.supabase.co/storage/v1/object/public/lucky-draw-videos/nov/47309.mp4',
  'cyan-cube': 'https://vhqpynrmqmmuykeyrcch.supabase.co/storage/v1/object/public/lucky-draw-videos/nov/47310.mp4',
  'lime-sphere': 'https://vhqpynrmqmmuykeyrcch.supabase.co/storage/v1/object/public/lucky-draw-videos/nov/47311.mp4',
  'purple-star': 'https://vhqpynrmqmmuykeyrcch.supabase.co/storage/v1/object/public/lucky-draw-videos/nov/47312.mp4',
  'orange-hexagon': 'https://vhqpynrmqmmuykeyrcch.supabase.co/storage/v1/object/public/lucky-draw-videos/nov/47313.mp4'
}
const DEFAULT_LUCKY_VIDEO_URL = VOTIFY_SYMBOL_VIDEO_URLS['orange-hexagon']
const SYMBOL_CODES = new Set(VOTIFY_SYMBOLS.map(item => item.code))
function getStoredVotifySymbol(userId) {
  if (!userId) return null
  const key = `votify_symbol_${userId}`
  try {
    const stored = localStorage.getItem(key)
    if (stored && SYMBOL_CODES.has(stored)) return VOTIFY_SYMBOLS.find(item => item.code === stored)
    const chosen = VOTIFY_SYMBOLS[Math.floor(Math.random() * VOTIFY_SYMBOLS.length)]
    localStorage.setItem(key, chosen.code)
    return chosen
  } catch {
    return VOTIFY_SYMBOLS[Math.floor(Math.random() * VOTIFY_SYMBOLS.length)]
  }
}

export default function App() {
  const [tab, setTab] = useState('home')
  const [user, setUser] = useState(null)
  const [votifySymbol, setVotifySymbol] = useState(null)
  const [isAdmin, setIsAdmin] = useState(false)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [voterEmail, setVoterEmail] = useState(() => localStorage.getItem('talentvote_pending_email') || '')
  const [voterOtp, setVoterOtp] = useState('')
  const [otpSent, setOtpSent] = useState(() => localStorage.getItem('talentvote_otp_sent') === 'true')
  const [hasVoted, setHasVoted] = useState(false)
  const [competitions, setCompetitions] = useState([])
  const [selected, setSelected] = useState('')
  const [participants, setParticipants] = useState([])
  const [totals, setTotals] = useState({})
  const [newCompetition, setNewCompetition] = useState('')
  const [editedCompetitionName, setEditedCompetitionName] = useState('')
  const [showAdminLogin, setShowAdminLogin] = useState(false)
  const [imagePreviewError, setImagePreviewError] = useState(false)
  const [newParticipant, setNewParticipant] = useState('')
  const [imageUrl, setImageUrl] = useState('')
  const [participantImageFile, setParticipantImageFile] = useState(null)
  const [imagePreviewUrl, setImagePreviewUrl] = useState('')
  const [editingParticipantId, setEditingParticipantId] = useState(null)
  const [editingParticipantName, setEditingParticipantName] = useState('')
  const [editingParticipantImageFile, setEditingParticipantImageFile] = useState(null)
  const [editingParticipantImageUrl, setEditingParticipantImageUrl] = useState('')
  const [editingParticipantRemoveImage, setEditingParticipantRemoveImage] = useState(false)
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')
  const [voteReceipt, setVoteReceipt] = useState(false)
  const [pendingVoteParticipant, setPendingVoteParticipant] = useState(null)
  const [voteAgainStep, setVoteAgainStep] = useState(0)
  const [enlargedPhoto, setEnlargedPhoto] = useState(null)
  const [showMuslimPrompt, setShowMuslimPrompt] = useState(false)
  const [muslimPromptSeen, setMuslimPromptSeen] = useState(false)
  const [timelineDuration, setTimelineDuration] = useState(60)
  const [timelineBusy, setTimelineBusy] = useState(false)
  const [timelineProgress, setTimelineProgress] = useState(0)
  const [timelineVideoUrl, setTimelineVideoUrl] = useState('')
  const [publication, setPublication] = useState(null)
  const [publicResults, setPublicResults] = useState([])
  const [luckyPrize, setLuckyPrize] = useState('')
  const [luckyWinnerCount, setLuckyWinnerCount] = useState(1)
  const [luckyOverview, setLuckyOverview] = useState(null)
  const [luckyResult, setLuckyResult] = useState(null)
  const [luckyDrawing, setLuckyDrawing] = useState(false)
  const [luckyCountdown, setLuckyCountdown] = useState(null)
  const [luckyPendingResult, setLuckyPendingResult] = useState(null)
  const [luckyVideoReveal, setLuckyVideoReveal] = useState(false)
  const [luckyVideoSource, setLuckyVideoSource] = useState(DEFAULT_LUCKY_VIDEO_URL)
  const [luckyVideoError, setLuckyVideoError] = useState(false)
  const [luckyWheelNames, setLuckyWheelNames] = useState([])
  const [adminSection, setAdminSection] = useState('management')
  const [voterFullName, setVoterFullName] = useState('')
  const [voterProfileSaved, setVoterProfileSaved] = useState(false)
  const [voterProfileLoading, setVoterProfileLoading] = useState(true)
  const [voterProfileResolved, setVoterProfileResolved] = useState(false)
  const [voterNameConsent, setVoterNameConsent] = useState(false)
  const [liveCompetitionId, setLiveCompetitionId] = useState('')
  const [liveDraw, setLiveDraw] = useState(null)
  const [liveCountdown, setLiveCountdown] = useState(null)
  const [liveLoading, setLiveLoading] = useState(false)
  const [liveConnection, setLiveConnection] = useState('')
  const [liveVideoReveal, setLiveVideoReveal] = useState(false)
  const [liveVideoError, setLiveVideoError] = useState(false)
  const liveBroadcastRef = useRef(null)

  useEffect(() => {
    setVotifySymbol(user && !isAdmin ? getStoredVotifySymbol(user.id) : null)
  }, [user, isAdmin])

  const competition = competitions.find(c => c.id === selected)
  const totalVotes = Object.values(totals).reduce((a, b) => a + b, 0)
  const liveCompetition = competitions.find(c => c.id === liveCompetitionId)

  const notify = (text) => {
    setMessage(text)
    window.setTimeout(() => setMessage(''), 4500)
  }

  const toggleLiveBroadcastFullscreen = async () => {
    const stage = liveBroadcastRef.current
    if (!stage) return
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen()
      } else if (stage.requestFullscreen) {
        await stage.requestFullscreen()
      } else if (stage.webkitRequestFullscreen) {
        stage.webkitRequestFullscreen()
      }
    } catch (error) {
      notify('Mod skrin penuh tidak disokong oleh pelayar ini.')
    }
  }

  const checkAdmin = useCallback(async (currentUser) => {
    if (!currentUser) {
      setIsAdmin(false)
      return
    }
    const { data } = await supabase.from('admins').select('user_id')
      .eq('user_id', currentUser.id).maybeSingle()
    setIsAdmin(!!data)
  }, [])

  const loadCompetitions = useCallback(async () => {
    const { data, error } = await supabase.from('competitions').select('*')
      .order('created_at', { ascending: false })
    if (error) return notify(error.message)
    setCompetitions(data || [])
    if (!selected && data?.length) setSelected(data[0].id)
  }, [selected])

  const loadData = useCallback(async () => {
    if (!selected) {
      setParticipants([])
      setTotals({})
      return
    }
    const { data: people, error } = await supabase.from('participants').select('*')
      .eq('competition_id', selected).order('created_at')
    if (error) return notify(error.message)
    setParticipants(people || [])
    if (!isAdmin) {
      setTotals({})
      return
    }
    const { data: votes, error: voteError } = await supabase.rpc('get_vote_totals', {
      p_competition_id: selected
    })
    if (voteError) return notify(voteError.message)
    const result = {}
    ;(votes || []).forEach(v => { result[v.participant_id] = Number(v.total_votes) })
    setTotals(result)
  }, [selected, isAdmin])

  const refreshLuckyDrawOverview = useCallback(async () => {
    if (!isAdmin || !selected) {
      setLuckyOverview(null)
      return
    }
    const { data, error } = await supabase.rpc('get_lucky_draw_overview', {
      p_competition_id: selected
    })
    if (error) return notify('Could not load Lucky Draw: ' + error.message)
    setLuckyOverview(data || null)
  }, [isAdmin, selected])

  async function saveVoterProfile(e) {
    e.preventDefault()
    const fullName = voterFullName.trim().replace(/\s+/g, ' ')
    if (!user || fullName.length < 3 || fullName.length > 120) return notify('Sila masukkan nama penuh (3 hingga 120 aksara).')
    if (!voterNameConsent) return notify('Sila sahkan persetujuan penggunaan nama untuk Lucky Draw.')
    setLoading(true)
    const { error } = await supabase.from('voter_profiles').upsert({ user_id: user.id, full_name: fullName, symbol_code: votifySymbol?.code || getStoredVotifySymbol(user.id)?.code, updated_at: new Date().toISOString() }, { onConflict: 'user_id' })
    setLoading(false)
    if (error) return notify('Nama tidak dapat disimpan: ' + error.message)
    setVoterFullName(fullName)
    setVoterProfileSaved(true)
    notify('Nama penuh berjaya disimpan. Anda boleh mengundi sekarang.')
  }

  async function runLuckyDraw(e) {
    e.preventDefault()
    if (!isAdmin || !selected || luckyDrawing) return
    const count = Number(luckyWinnerCount)
    if (!luckyPrize.trim() || !Number.isInteger(count) || count < 1 || count > 100) {
      return notify('Enter a prize name and a winner count from 1 to 100.')
    }
    const confirmed = window.confirm(`Run a random draw for ${count} winner(s) for "${luckyPrize.trim()}" in ${competition?.name || 'this competition'}? Winners from earlier draws in this competition will be excluded.`)
    if (!confirmed) return
    setLuckyDrawing(true)
    setLuckyCountdown('RACE')
    setLuckyResult(null)
    setLuckyPendingResult(null)
    setLuckyVideoReveal(false)
    setLuckyVideoError(false)
    const { data, error } = await supabase.rpc('run_lucky_draw', {
      p_competition_id: selected,
      p_prize_label: luckyPrize.trim(),
      p_winner_count: count
    })
    if (error) {
      setLuckyDrawing(false)
      setLuckyCountdown(null)
      return notify('Lucky Draw failed: ' + error.message)
    }
    // Load the public-safe winner payload including the assigned symbol code.
    const { data: publicDraw, error: publicDrawError } = await supabase.rpc('get_public_lucky_draw', {
      p_competition_id: selected
    })
    const drawForReveal = !publicDrawError && publicDraw ? publicDraw : data
    const firstWinner = drawForReveal?.winners?.[0]
    const symbolCode = SYMBOL_CODES.has(firstWinner?.symbol_code) ? firstWinner.symbol_code : 'orange-hexagon'
    const selectedVideo = VOTIFY_SYMBOL_VIDEO_URLS[symbolCode] || DEFAULT_LUCKY_VIDEO_URL
    setLuckyVideoSource(selectedVideo)
    // Winner data stays hidden until the selected race clip reaches 9 seconds.
    setLuckyPendingResult(drawForReveal)
  }

  useEffect(() => {
    setLuckyResult(null)
    setLuckyCountdown(null)
    setLuckyPendingResult(null)
    setLuckyVideoReveal(false)
    setLuckyVideoError(false)
  }, [selected])

  useEffect(() => {
    let active = true
    async function loadVoterProfile() {
      if (!user || isAdmin) { setVoterProfileSaved(false); setVoterProfileLoading(false); setVoterProfileResolved(false); return }
      setVoterProfileResolved(false)
      setVoterProfileLoading(true)
      const { data, error } = await supabase.from('voter_profiles').select('full_name,symbol_code').eq('user_id', user.id).maybeSingle()
      if (!active) return
      if (error) notify('Could not load your voter profile: ' + error.message)
      setVoterFullName(data?.full_name || '')
      setVoterProfileSaved(!!data?.full_name)
      if (data?.symbol_code && SYMBOL_CODES.has(data.symbol_code)) {
        const savedSymbol = VOTIFY_SYMBOLS.find(item => item.code === data.symbol_code)
        setVotifySymbol(savedSymbol)
        try { localStorage.setItem(`votify_symbol_${user.id}`, savedSymbol.code) } catch {}
      } else if (user && !isAdmin) {
        const assignedSymbol = getStoredVotifySymbol(user.id)
        setVotifySymbol(assignedSymbol)
        if (data?.full_name && assignedSymbol) {
          const { error: symbolSaveError } = await supabase.from('voter_profiles').update({ symbol_code: assignedSymbol.code }).eq('user_id', user.id)
          if (symbolSaveError) console.warn('Votify symbol profile sync pending migration:', symbolSaveError.message)
        }
      }
      setVoterProfileLoading(false)
      setVoterProfileResolved(true)
    }
    loadVoterProfile()
    return () => { active = false }
  }, [user, isAdmin])

  useEffect(() => {
    if (tab === 'admin' && isAdmin && selected) refreshLuckyDrawOverview()
  }, [tab, isAdmin, selected, refreshLuckyDrawOverview])

  useEffect(() => {
    let active = true
    async function loadPublication() {
      if (!selected) {
        setPublication(null)
        setPublicResults([])
        setTimelineVideoUrl('')
        return
      }
      const { data, error } = await supabase
        .from('competition_publications')
        .select('competition_id,show_results,show_video,video_url,video_path,updated_at')
        .eq('competition_id', selected)
        .maybeSingle()
      if (!active) return
      if (error) {
        notify('Could not load publication settings: ' + error.message)
        setPublication({ competition_id: selected, show_results: false, show_video: false, video_url: null, video_path: null })
        setPublicResults([])
        return
      }
      const settings = data || { competition_id: selected, show_results: false, show_video: false, video_url: null, video_path: null }
      setPublication(settings)
      setTimelineVideoUrl(settings.video_url || '')
      if (settings.show_results && !isAdmin) {
        const { data: rows, error: resultError } = await supabase.from('public_competition_results').select('participant_id,participant_name,image_url,total_votes').eq('competition_id', selected).order('total_votes', { ascending: false })
        if (!active) return
        if (resultError) notify('Could not load published results: ' + resultError.message)
        setPublicResults(rows || [])
      } else {
        setPublicResults([])
      }
    }
    loadPublication()
    return () => { active = false }
  }, [selected, isAdmin])


  useEffect(() => {
    if (isAdmin || !selected || tab !== 'results') return
    let active = true
    const refreshPublicPublication = async () => {
      const { data, error } = await supabase
        .from('competition_publications')
        .select('competition_id,show_results,show_video,video_url,video_path,updated_at')
        .eq('competition_id', selected)
        .maybeSingle()
      if (!active || error) return
      const settings = data || { competition_id: selected, show_results: false, show_video: false, video_url: null, video_path: null }
      setPublication(settings)
      if (settings.show_results) {
        const { data: rows } = await supabase.from('public_competition_results').select('participant_id,participant_name,image_url,total_votes').eq('competition_id', selected).order('total_votes', { ascending: false })
        if (active) setPublicResults(rows || [])
      } else {
        setPublicResults([])
      }
    }
    refreshPublicPublication()
    const timer = window.setInterval(refreshPublicPublication, 10000)
    return () => { active = false; window.clearInterval(timer) }
  }, [selected, isAdmin, tab])

  useEffect(() => {
    if (!liveCompetitionId && competitions.length) setLiveCompetitionId(competitions[0].id)
  }, [competitions, liveCompetitionId])

  useEffect(() => {
    if (tab !== 'live-draw' || !liveCompetitionId) return
    let active = true
    let knownDrawId = null
    let firstLoad = true
    let busy = false
    setLiveLoading(true)
    setLiveConnection('Menyambung ke siaran cabutan...')
    setLiveDraw(null)
    setLiveCountdown(null)

    const poll = async () => {
      if (busy || !active || document.visibilityState !== 'visible') return
      busy = true
      const { data, error } = await supabase.rpc('get_public_lucky_draw', {
        p_competition_id: liveCompetitionId
      })
      if (!active) { busy = false; return }
      if (error) {
        setLiveConnection('Sambungan terganggu. Sedang cuba semula...')
        busy = false
        return
      }
      setLiveLoading(false)
      setLiveConnection('LIVE • Sambungan aktif')
      if (data?.id && data.id !== knownDrawId) {
        const isFirst = firstLoad
        knownDrawId = data.id
        firstLoad = false
        if (isFirst) {
          setLiveDraw(data)
        } else {
          for (const number of [3, 2, 1]) {
            if (!active) break
            setLiveCountdown(number)
            await new Promise(resolve => window.setTimeout(resolve, 900))
          }
          if (active) {
            setLiveCountdown(0)
            await new Promise(resolve => window.setTimeout(resolve, 650))
            if (active) setLiveDraw(data)
            setLiveCountdown(null)
          }
        }
      } else if (!data && firstLoad) {
        firstLoad = false
        setLiveDraw(null)
      }
      busy = false
    }

    poll()
    const timer = window.setInterval(poll, 2000)
    return () => {
      active = false
      window.clearInterval(timer)
    }
  }, [tab, liveCompetitionId])

  // Never let a failed or blocked Google Drive video hide the server-confirmed winners.
  useEffect(() => {
    if (!liveDraw) {
      setLiveVideoReveal(false)
      setLiveVideoError(false)
      return
    }
    setLiveVideoReveal(false)
    setLiveVideoError(false)
    const revealFallback = window.setTimeout(() => setLiveVideoReveal(true), 9000)
    return () => window.clearTimeout(revealFallback)
  }, [liveDraw?.id])

  async function acceptSessionUser(currentUser) {
    if (!currentUser) {
      setUser(null)
      setIsAdmin(false)
      return
    }
    // Do not bind the browser to an auth account here. Admins must still be
    // able to open their separate Google admin session on a voting device.
    // The database's unique (competition_id, device_key) constraint remains
    // the authoritative one-vote-per-device-per-competition protection.
    setUser(currentUser)
    await checkAdmin(currentUser)
  }

  useEffect(() => {
    let mounted = true
    async function initialize() {
      const { data } = await supabase.auth.getSession()
      if (!mounted) return
      const currentUser = data.session?.user || null
      if (currentUser) {
        await acceptSessionUser(currentUser)
      } else {
        const { data: anonymousData, error: anonymousError } = await supabase.auth.signInAnonymously()
        if (!mounted) return
        if (anonymousError) {
          notify('Tidak dapat memulakan sesi pengundi. Sila cuba muat semula halaman.')
        } else if (anonymousData?.user) {
          await acceptSessionUser(anonymousData.user)
        }
      }
      await loadCompetitions()
    }
    initialize()
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      const currentUser = session?.user || null
      window.setTimeout(() => {
        if (mounted) acceptSessionUser(currentUser)
      }, 0)
    })
    return () => {
      mounted = false
      listener.subscription.unsubscribe()
    }
  }, [checkAdmin, loadCompetitions])

  useEffect(() => {
    loadData()

    // Refresh competition status less frequently for all visitors.
    // Refresh vote totals only while the Results or Admin tab is visible.
    const competitionTimer = window.setInterval(() => {
      if (document.visibilityState === 'visible') loadCompetitions()
    }, 30000)

    const dataTimer = window.setInterval(() => {
      if (
        document.visibilityState === 'visible' &&
        (tab === 'results' || (tab === 'admin' && isAdmin))
      ) {
        loadData()
      }
    }, 15000)

    return () => {
      window.clearInterval(competitionTimer)
      window.clearInterval(dataTimer)
    }
  }, [loadData, loadCompetitions, tab, isAdmin])


  useEffect(() => {
    if (!participantImageFile) {
      setImagePreviewUrl('')
      return
    }
    const preview = URL.createObjectURL(participantImageFile)
    setImagePreviewUrl(preview)
    return () => URL.revokeObjectURL(preview)
  }, [participantImageFile])

  useEffect(() => {
    return () => {
      if (timelineVideoUrl) URL.revokeObjectURL(timelineVideoUrl)
    }
  }, [timelineVideoUrl])

  useEffect(() => {
    setEditedCompetitionName(competition?.name || '')
    setVoteAgainStep(0)
  }, [selected, competition?.name])

  useEffect(() => {
    let active = true
    async function checkVote() {
      if (!selected || !user) {
        if (active) {
          setHasVoted(false)
          setVoteReceipt(false)
        }
        return
      }
      const { data, error } = await supabase.rpc('has_voted', {
        p_competition_id: selected,
        p_device_key: getDeviceKey()
      })
      if (!active) return
      if (error) {
        notify('Could not check your voting status: ' + error.message)
        return
      }
      setHasVoted(!!data)
      setVoteReceipt(!!data)
    }
    checkVote()
    return () => { active = false }
  }, [selected, user])

  async function signInWithGoogle() {
    setLoading(true)
    // Admin Google login must be a separate account session, not linked to the
    // temporary anonymous voter identity on this browser.
    const { data: currentSession } = await supabase.auth.getSession()
    if (currentSession.session?.user?.is_anonymous) {
      await supabase.auth.signOut()
    }
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: window.location.origin }
    })
    if (error) {
      setLoading(false)
      return notify('Google sign-in is not available yet: ' + error.message)
    }
  }

  async function sendVoterOtp(e) {
    e.preventDefault()
    const normalizedEmail = voterEmail.trim().toLowerCase()
    if (!normalizedEmail) return notify('Please enter your email address.')
    setLoading(true)
    setMessage('')
    try {
      const { error } = await supabase.auth.signInWithOtp({
        email: normalizedEmail,
        options: { shouldCreateUser: true }
      })
      if (error) {
        notify('Could not send verification code: ' + error.message)
        return
      }
      localStorage.setItem('talentvote_pending_email', normalizedEmail)
      localStorage.setItem('talentvote_otp_sent', 'true')
      setVoterEmail(normalizedEmail)
      setOtpSent(true)
      notify('Verification code sent. Check your Inbox and Spam folder.')
    } catch (error) {
      notify('Could not send verification code. Please check your connection and try again.')
    } finally {
      setLoading(false)
    }
  }

  async function verifyVoterOtp(e) {
    e.preventDefault()
    if (!/^\d{6}$/.test(voterOtp.trim())) return notify('Please enter the 6-digit verification code.')
    setLoading(true)
    setMessage('')
    try {
      const { error } = await supabase.auth.verifyOtp({
        email: voterEmail.trim().toLowerCase(),
        token: voterOtp.trim(),
        type: 'email'
      })
      if (error) {
        notify('Verification failed: ' + error.message)
        return
      }
      localStorage.removeItem('talentvote_pending_email')
      localStorage.removeItem('talentvote_otp_sent')
      setVoterOtp('')
      setOtpSent(false)
      notify('Email verified. You can now vote.')
    } catch (error) {
      notify('Verification failed. Please check your connection and try again.')
    } finally {
      setLoading(false)
    }
  }

  async function logout() {
    await supabase.auth.signOut()
    setUser(null)
    setIsAdmin(false)
    setHasVoted(false)
    setVoteReceipt(false)
    setTab('home')
    // Return the browser to a fresh anonymous voter session after organizer logout.
    const { data: anonymousData, error: anonymousError } = await supabase.auth.signInAnonymously()
    if (!anonymousError && anonymousData?.user) await acceptSessionUser(anonymousData.user)
    notify('You have logged out')
  }

  async function createCompetition(e) {
    e.preventDefault()
    if (!newCompetition.trim()) return
    const { data, error } = await supabase.from('competitions')
      .insert({ name: newCompetition.trim(), status: 'draft' }).select().single()
    if (error) return notify(error.message)
    setNewCompetition('')
    await loadCompetitions()
    setSelected(data.id)
    notify('Competition created')
  }

  async function renameCompetition(e) {
    e.preventDefault()
    if (!selected || !editedCompetitionName.trim()) return
    const { error } = await supabase.from('competitions')
      .update({ name: editedCompetitionName.trim() }).eq('id', selected)
    if (error) return notify('Could not update competition: ' + error.message)
    await loadCompetitions()
    notify('Competition name updated')
  }

  async function addParticipant(e) {
    e.preventDefault()
    if (!newParticipant.trim() || !selected) return
    if (participantImageFile) {
      const allowedTypes = ['image/jpeg', 'image/png', 'image/webp']
      if (!allowedTypes.includes(participantImageFile.type)) return notify('Please choose a JPG, PNG or WEBP image.')
      if (participantImageFile.size > 5 * 1024 * 1024) return notify('Image must be 5 MB or smaller.')
    }
    if (!participantImageFile && imageUrl.trim() && imagePreviewError) {
      return notify('Please use a valid, publicly accessible image URL before adding this participant.')
    }

    setLoading(true)
    let finalImageUrl = imageUrl.trim() || null
    let uploadedPath = null
    if (participantImageFile) {
      const extension = participantImageFile.type === 'image/jpeg' ? 'jpg' : participantImageFile.type === 'image/png' ? 'png' : 'webp'
      uploadedPath = `${selected}/${crypto.randomUUID()}.${extension}`
      const { error: uploadError } = await supabase.storage
        .from('participant-images')
        .upload(uploadedPath, participantImageFile, {
          cacheControl: '3600',
          contentType: participantImageFile.type,
          upsert: false
        })
      if (uploadError) {
        setLoading(false)
        return notify('Image upload failed: ' + uploadError.message)
      }
      const { data: publicData } = supabase.storage.from('participant-images').getPublicUrl(uploadedPath)
      finalImageUrl = publicData.publicUrl
    }

    const { error } = await supabase.from('participants').insert({
      competition_id: selected,
      name: newParticipant.trim(),
      image_url: finalImageUrl
    })
    if (error) {
      if (uploadedPath) await supabase.storage.from('participant-images').remove([uploadedPath])
      setLoading(false)
      return notify('Could not add participant: ' + error.message)
    }
    setNewParticipant('')
    setImageUrl('')
    setParticipantImageFile(null)
    setImagePreviewError(false)
    setLoading(false)
    await loadData()
    notify('Participant and image added successfully')
  }

  function startEditingParticipant(person) {
    setEditingParticipantId(person.id)
    setEditingParticipantName(person.name || '')
    setEditingParticipantImageFile(null)
    setEditingParticipantImageUrl('')
    setEditingParticipantRemoveImage(false)
  }

  function cancelEditingParticipant() {
    setEditingParticipantId(null)
    setEditingParticipantName('')
    setEditingParticipantImageFile(null)
    setEditingParticipantImageUrl('')
    setEditingParticipantRemoveImage(false)
  }

  async function saveParticipantChanges(e, person) {
    e.preventDefault()
    if (!isAdmin || !person?.id || !editingParticipantName.trim()) {
      return notify('Please enter the participant name.')
    }
    const file = editingParticipantImageFile
    if (file) {
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
        return notify('Please choose a JPG, PNG or WEBP image.')
      }
      if (file.size > 5 * 1024 * 1024) return notify('Image must be 5 MB or smaller.')
    }

    setLoading(true)
    let nextImageUrl = person.image_url || null
    let uploadedPath = null
    if (file) {
      const extension = file.type === 'image/jpeg' ? 'jpg' : file.type === 'image/png' ? 'png' : 'webp'
      uploadedPath = `${selected}/${crypto.randomUUID()}.${extension}`
      const { error: uploadError } = await supabase.storage
        .from('participant-images')
        .upload(uploadedPath, file, {
          cacheControl: '3600',
          contentType: file.type,
          upsert: false
        })
      if (uploadError) {
        setLoading(false)
        return notify('Image upload failed: ' + uploadError.message)
      }
      nextImageUrl = supabase.storage.from('participant-images').getPublicUrl(uploadedPath).data.publicUrl
    } else if (editingParticipantImageUrl.trim()) {
      nextImageUrl = editingParticipantImageUrl.trim()
    } else if (editingParticipantRemoveImage) {
      nextImageUrl = null
    }

    const { error } = await supabase.from('participants')
      .update({ name: editingParticipantName.trim(), image_url: nextImageUrl })
      .eq('id', person.id)
      .eq('competition_id', selected)
    if (error) {
      if (uploadedPath) await supabase.storage.from('participant-images').remove([uploadedPath])
      setLoading(false)
      return notify('Could not update participant: ' + error.message)
    }

    cancelEditingParticipant()
    setLoading(false)
    await loadData()
    notify('Participant details updated successfully.')
  }

  async function removeParticipant(person) {
    if (!isAdmin || !person?.id) return
    const confirmed = window.confirm(
      `Remove "${person.name}" from this competition? Participants with recorded votes cannot be removed, to protect the results.`
    )
    if (!confirmed) return
    setLoading(true)
    const { error } = await supabase.rpc('admin_delete_participant', {
      p_participant_id: person.id
    })
    setLoading(false)
    if (error) return notify(error.message)
    if (editingParticipantId === person.id) cancelEditingParticipant()
    await loadData()
    notify('Participant removed.')
  }

  async function changeStatus(status) {
    if (!isAdmin || !selected || !['open', 'closed'].includes(status)) return
    if (competition?.status === status) {
      return notify(status === 'open' ? 'Voting is already OPEN.' : 'Voting is already CLOSED.')
    }

    setLoading(true)
    const { data, error } = await supabase.from('competitions')
      .update({ status })
      .eq('id', selected)
      .select('id, status')
      .single()
    setLoading(false)

    if (error) return notify('Could not change voting status: ' + error.message)
    if (!data || data.status !== status) {
      return notify('The voting status could not be verified. Please refresh and try again.')
    }

    setCompetitions(current => current.map(item =>
      item.id === data.id ? { ...item, status: data.status } : item
    ))
    await loadCompetitions()
    notify(status === 'open' ? 'Voting has been reopened. Existing votes are preserved.' : 'Voting has been closed. No new votes can be submitted.')
  }

  async function savePublicationSettings(patch) {
    if (!isAdmin || !selected || !user) return
    const current = publication || { show_results: false, show_video: false, video_url: null, video_path: null }
    const payload = {
      competition_id: selected,
      show_results: !!current.show_results,
      show_video: !!current.show_video,
      video_url: current.video_url || null,
      video_path: current.video_path || null,
      ...patch,
      updated_at: new Date().toISOString(),
      updated_by: user.id
    }
    const { data, error } = await supabase
      .from('competition_publications')
      .upsert(payload, { onConflict: 'competition_id' })
      .select('competition_id,show_results,show_video,video_url,video_path,updated_at')
      .single()
    if (error) return notify('Publication settings were not saved: ' + error.message)
    setPublication(data)
    if (data.show_results && !isAdmin) {
      const { data: rows } = await supabase.from('public_competition_results').select('participant_id,participant_name,image_url,total_votes').eq('competition_id', selected).order('total_votes', { ascending: false })
      setPublicResults(rows || [])
    }
    notify('Publication settings saved.')
  }

  async function generateVoteTimelineVideo() {
    if (!isAdmin || !competition || competition.status !== 'closed') return notify('Only the organizer can generate a video after voting has closed.')
    if (!window.MediaRecorder || !HTMLCanvasElement.prototype.captureStream) return notify('Video recording is not supported. Please use updated Chrome.')

    setTimelineBusy(true)
    setTimelineProgress(0)
    let audioContext
    let stream
    let recorder
    try {
      const { data: events, error } = await supabase.rpc('get_vote_timeline', { p_competition_id: selected })
      if (error) throw error
      if (!events?.length) throw new Error('There are no votes to include in this video.')
      const { data: officialTotals, error: totalsError } = await supabase.rpc('get_vote_totals', {
        p_competition_id: selected
      })
      if (totalsError) throw totalsError
      const officialTotal = (officialTotals || []).reduce((sum, row) => sum + Number(row.total_votes || 0), 0)
      if (officialTotal !== events.length) {
        throw new Error('Vote records and official totals do not match. Video generation stopped to protect result accuracy.')
      }

      const canvas = document.createElement('canvas')
      canvas.width = 1280
      canvas.height = 720
      const ctx = canvas.getContext('2d')
      if (!ctx) throw new Error('Could not prepare the video canvas.')
      const supportedFormats = [
        { mime: 'video/mp4;codecs="avc1.42E01E,mp4a.40.2"', ext: 'mp4' },
        { mime: 'video/mp4', ext: 'mp4' },
        { mime: 'video/webm;codecs=vp9,opus', ext: 'webm' },
        { mime: 'video/webm;codecs=vp8,opus', ext: 'webm' },
        { mime: 'video/webm', ext: 'webm' }
      ]
      const selectedFormat = supportedFormats.find(format => MediaRecorder.isTypeSupported(format.mime))
      if (!selectedFormat) throw new Error('MP4/WebM recording is not supported. Please use updated Chrome.')
      const mimeType = selectedFormat.mime
      const fileExtension = selectedFormat.ext

      const people = participants.map(p => ({ id: p.id, name: p.name, image_url: p.image_url, image: null }))
      await Promise.all(people.map(person => new Promise(resolve => {
        if (!person.image_url) return resolve()
        const img = new Image()
        img.crossOrigin = 'anonymous'
        img.onload = () => { person.image = img; resolve() }
        img.onerror = () => resolve()
        img.src = person.image_url
      })))

      // Original suspense soundtrack is synthesized locally and embedded in the exported video.
      const AudioContextClass = window.AudioContext || window.webkitAudioContext
      if (!AudioContextClass) throw new Error('Audio recording is not supported in this browser.')
      audioContext = new AudioContextClass()
      await audioContext.resume()
      if (audioContext.state !== 'running') throw new Error('Please allow audio playback in your browser and try again.')
      const master = audioContext.createGain()
      const compressor = audioContext.createDynamicsCompressor()
      const audioDestination = audioContext.createMediaStreamDestination()
      master.gain.value = 0.88
      compressor.threshold.value = -18
      compressor.knee.value = 18
      compressor.ratio.value = 8
      compressor.attack.value = 0.004
      compressor.release.value = 0.18
      master.connect(compressor)
      compressor.connect(audioDestination)
      const playTone = (frequency, startAt, duration, type, volume) => {
        const oscillator = audioContext.createOscillator()
        const gain = audioContext.createGain()
        oscillator.type = type || 'sine'
        oscillator.frequency.setValueAtTime(frequency, startAt)
        gain.gain.setValueAtTime(0.0001, startAt)
        gain.gain.exponentialRampToValueAtTime(volume || 0.15, startAt + 0.025)
        gain.gain.exponentialRampToValueAtTime(0.0001, startAt + duration)
        oscillator.connect(gain)
        gain.connect(master)
        oscillator.start(startAt)
        oscillator.stop(startAt + duration + 0.04)
      }
      // Synthetic stadium crowd bed: layered filtered noise plus rhythmic handclaps.
      const crowdBuffer = audioContext.createBuffer(1, audioContext.sampleRate * 2, audioContext.sampleRate)
      const crowdSamples = crowdBuffer.getChannelData(0)
      for (let i = 0; i < crowdSamples.length; i++) crowdSamples[i] = (Math.random() * 2 - 1) * 0.72
      const playCrowdRoar = (startAt, duration) => {
        ;[
          { type: 'lowpass', frequency: 520, q: 0.7, volume: 0.34 },
          { type: 'bandpass', frequency: 1450, q: 0.65, volume: 0.24 },
          { type: 'bandpass', frequency: 2850, q: 0.8, volume: 0.10 }
        ].forEach(layer => {
          const source = audioContext.createBufferSource()
          const filter = audioContext.createBiquadFilter()
          const gain = audioContext.createGain()
          source.buffer = crowdBuffer
          source.loop = true
          filter.type = layer.type
          filter.frequency.value = layer.frequency
          filter.Q.value = layer.q
          gain.gain.setValueAtTime(0.0001, startAt)
          gain.gain.linearRampToValueAtTime(layer.volume, startAt + 0.65)
          gain.gain.setValueAtTime(layer.volume, startAt + Math.max(0.7, duration - 0.75))
          gain.gain.linearRampToValueAtTime(0.0001, startAt + duration)
          source.connect(filter)
          filter.connect(gain)
          gain.connect(master)
          source.start(startAt)
          source.stop(startAt + duration + 0.05)
        })
        // Short broadband transients create a handclap rhythm over the crowd roar.
        for (let i = 0; i < 26; i++) {
          const at = startAt + 0.12 + i * 0.16
          const source = audioContext.createBufferSource()
          const filter = audioContext.createBiquadFilter()
          const gain = audioContext.createGain()
          source.buffer = crowdBuffer
          source.playbackRate.value = 1.4 + (i % 4) * 0.22
          filter.type = 'highpass'
          filter.frequency.value = 1050 + (i % 3) * 380
          gain.gain.setValueAtTime(0.0001, at)
          gain.gain.linearRampToValueAtTime(0.10 + (i % 3) * 0.025, at + 0.008)
          gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.105)
          source.connect(filter)
          filter.connect(gain)
          gain.connect(master)
          source.start(at)
          source.stop(at + 0.12)
        }
      }

      stream = canvas.captureStream(30)
      audioDestination.stream.getAudioTracks().forEach(track => stream.addTrack(track))
      recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 5200000 })
      const chunks = []
      // Keep the selected vote replay length, then add a real 3-second countdown
      // and a 3-second podium hold so every beat is visible in the exported file.
      const voteTimelineMs = Math.max(5, Number(timelineDuration)) * 1000
      const countdownDurationMs = 3000
      const podiumHoldMs = 3000
      const durationMs = voteTimelineMs + countdownDurationMs + podiumHoldMs
      const transitionStart = voteTimelineMs / durationMs
      const podiumStart = (voteTimelineMs + countdownDurationMs) / durationMs
      const counts = {}
      const finalCounts = {}
      events.forEach(event => { finalCounts[event.participant_id] = (finalCounts[event.participant_id] || 0) + 1 })
      const eventTotal = Object.values(finalCounts).reduce((sum, value) => sum + value, 0)
      const officialByParticipant = {}
      ;(officialTotals || []).forEach(row => { officialByParticipant[row.participant_id] = Number(row.total_votes || 0) })
      if (eventTotal !== officialTotal || people.some(person => (finalCounts[person.id] || 0) !== (officialByParticipant[person.id] || 0))) {
        throw new Error('Participant vote totals do not match the official results. Video generation stopped.')
      }
      const finalOrder = people.map(person => ({ ...person, votes: finalCounts[person.id] || 0 }))
        .sort((a, b) => b.votes - a.votes || a.name.localeCompare(b.name))
      const championId = finalOrder[0]?.id
      // Re-stage the reveal order, never the vote records: every real vote appears once.
      // Non-winners are revealed earlier; the eventual winner's real votes build later,
      // creating a genuine low-count start and a gradual climb to the verified final total.
      const groupedEvents = new Map()
      events.forEach(event => {
        if (!groupedEvents.has(event.participant_id)) groupedEvents.set(event.participant_id, [])
        groupedEvents.get(event.participant_id).push(event)
      })
      const replayEvents = []
      groupedEvents.forEach((personEvents, participantId) => {
        personEvents.sort((a, b) => new Date(a.voted_at).getTime() - new Date(b.voted_at).getTime())
        const exponent = participantId === championId ? 0.42 : 1.25
        personEvents.forEach((event, index) => {
          event._replayAt = Math.pow((index + 1) / personEvents.length, exponent)
          replayEvents.push(event)
        })
      })
      replayEvents.sort((a, b) => a._replayAt - b._replayAt)
      let replayIndex = 0
      let nextBeatAt = 0
      let finalChordPlayed = false
      let podiumSoundPlayed = false
      let lastCountdownStep = -1

      const roundedRect = (x, y, w, h, radius, fill) => {
        ctx.fillStyle = fill
        ctx.beginPath()
        ctx.roundRect(x, y, w, h, radius)
        ctx.fill()
      }
      const drawAvatar = (person, x, y, radius, ring) => {
        ctx.save()
        ctx.beginPath()
        ctx.arc(x, y, radius + 5, 0, Math.PI * 2)
        ctx.fillStyle = ring
        ctx.shadowColor = ring
        ctx.shadowBlur = 22
        ctx.fill()
        ctx.shadowBlur = 0
        ctx.beginPath()
        ctx.arc(x, y, radius, 0, Math.PI * 2)
        ctx.clip()
        if (person.image) {
          const img = person.image
          const scale = Math.max((radius * 2) / img.width, (radius * 2) / img.height)
          const iw = img.width * scale, ih = img.height * scale
          ctx.drawImage(img, x - iw / 2, y - ih / 2, iw, ih)
        } else {
          ctx.fillStyle = '#292052'
          ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2)
          ctx.fillStyle = '#ffffff'
          ctx.font = '800 48px Arial'
          ctx.textAlign = 'center'
          ctx.textBaseline = 'middle'
          ctx.fillText(person.name.slice(0, 1).toUpperCase(), x, y)
        }
        ctx.restore()
      }
      const drawBackground = progress => {
        const bg = ctx.createLinearGradient(0, 0, 1280, 720)
        bg.addColorStop(0, '#08091d')
        bg.addColorStop(.52, '#1b1045')
        bg.addColorStop(1, '#071d3c')
        ctx.fillStyle = bg
        ctx.fillRect(0, 0, 1280, 720)
        const glow = ctx.createRadialGradient(1030, 130, 12, 1030, 130, 520)
        glow.addColorStop(0, 'rgba(0,220,255,' + (0.35 + Math.sin(progress * Math.PI * 18) * 0.16) + ')')
        glow.addColorStop(1, 'rgba(0,220,255,0)')
        ctx.fillStyle = glow
        ctx.fillRect(500, 0, 780, 560)
        for (let i = 0; i < 52; i++) {
          const x = (i * 197 + 73 + progress * (i % 4 + 1) * 95) % 1280
          const y = (i * 113 + 41 + progress * (i % 3 + 1) * 55) % 720
          ctx.fillStyle = i % 3 === 0 ? 'rgba(96,220,255,.55)' : 'rgba(210,155,255,.35)'
          ctx.beginPath()
          ctx.arc(x, y, i % 4 === 0 ? 2.5 : 1.4, 0, Math.PI * 2)
          ctx.fill()
        }
      }
      const getRanking = () => people.map(person => ({ ...person, votes: counts[person.id] || 0 }))
        .sort((a, b) => (b.votes - a.votes) ||
          (a.id === championId ? 1 : b.id === championId ? -1 : a.name.localeCompare(b.name)))
      const drawAudience = progress => {
        ctx.save()
        const pulse = 0.5 + 0.5 * Math.sin(progress * Math.PI * 34)
        // Sweeping arena spotlights.
        ;[150, 1130].forEach((x, i) => {
          ctx.save()
          ctx.translate(x, 0)
          ctx.rotate((Math.sin(progress * 22 + i * 2) * 0.13) + (i ? -0.16 : 0.16))
          const beam = ctx.createLinearGradient(0, 0, 0, 620)
          beam.addColorStop(0, 'rgba(255,236,170,' + (0.12 + pulse * 0.07) + ')')
          beam.addColorStop(1, 'rgba(255,236,170,0)')
          ctx.fillStyle = beam
          ctx.beginPath()
          ctx.moveTo(-20, 0); ctx.lineTo(20, 0); ctx.lineTo(245, 620); ctx.lineTo(-245, 620)
          ctx.closePath(); ctx.fill()
          ctx.restore()
        })
        // Animated audience silhouettes with waving arms.
        for (let i = 0; i < 34; i++) {
          const x = 12 + i * 38
          const baseY = 700 + (i % 3) * 5
          const wave = Math.sin(progress * 78 + i * 1.73)
          const bob = Math.sin(progress * 65 + i * 2.1) * 4
          const skin = i % 3 === 0 ? '#ffd28a' : i % 3 === 1 ? '#a9c9ff' : '#f5a6c9'
          ctx.strokeStyle = skin
          ctx.lineWidth = 5
          ctx.lineCap = 'round'
          ctx.beginPath()
          ctx.moveTo(x - 7, baseY - 26 + bob); ctx.lineTo(x - 17 - wave * 7, baseY - 52 - Math.abs(wave) * 12)
          ctx.moveTo(x + 7, baseY - 26 + bob); ctx.lineTo(x + 17 + wave * 7, baseY - 52 - Math.abs(wave) * 12)
          ctx.stroke()
          ctx.fillStyle = i % 2 ? '#263b70' : '#3c2d68'
          ctx.beginPath(); ctx.arc(x, baseY - 34 + bob, 10, 0, Math.PI * 2); ctx.fill()
          roundedRect(x - 12, baseY - 24 + bob, 24, 34, 8, i % 2 ? '#263b70' : '#3c2d68')
        }
        // Confetti continuously falls while the podium is on screen.
        for (let i = 0; i < 58; i++) {
          const x = (i * 97 + Math.sin(progress * 42 + i) * 28) % 1280
          const y = 205 + ((progress * 560 + i * 53) % 420)
          ctx.save()
          ctx.translate(x, y)
          ctx.rotate(progress * 18 + i)
          ctx.fillStyle = ['#ffd65a', '#62eaff', '#ff78c8', '#a98bff'][i % 4]
          ctx.globalAlpha = 0.55 + (i % 4) * 0.1
          ctx.fillRect(-3, -7, 6, 14)
          ctx.restore()
        }
        // Cheering prompts animate with the crowd.
        ctx.textAlign = 'center'
        ctx.font = '900 20px Arial'
        ctx.fillStyle = '#ffe6a1'
        ctx.shadowColor = '#ffcf56'
        ctx.shadowBlur = 18
        ctx.fillText('MAKE SOME NOISE!', 640, 238 + Math.sin(progress * 60) * 4)
        ctx.shadowBlur = 0
        ctx.restore()
      }
      // WebGL awards stage: real 3D meshes, winner portraits and animated fog.
      let webglAwards = null
      const awardsTexture = (main, sub, color) => {
        const cv=document.createElement('canvas'); cv.width=512; cv.height=160
        const g=cv.getContext('2d'); g.textAlign='center'; g.textBaseline='middle'
        g.font='900 68px Arial'; g.fillStyle='#f7fbff'; g.shadowColor=color; g.shadowBlur=18; g.fillText(main,256,58)
        if(sub){g.font='800 29px Arial';g.fillStyle=color;g.shadowBlur=8;g.fillText(sub,256,122)}
        const tx=new THREE.CanvasTexture(cv);tx.colorSpace=THREE.SRGBColorSpace;return tx
      }
      const initAwards3D = () => {
        if (webglAwards) return webglAwards
        try {
          const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, preserveDrawingBuffer: true })
          renderer.setSize(1280, 720, false)
          renderer.setPixelRatio(1)
          renderer.outputColorSpace = THREE.SRGBColorSpace
          renderer.toneMapping = THREE.ACESFilmicToneMapping
          renderer.toneMappingExposure = 1.08
          renderer.shadowMap.enabled = true
          renderer.shadowMap.type = THREE.PCFSoftShadowMap

          const scene = new THREE.Scene()
          scene.background = new THREE.Color('#03050d')
          scene.fog = new THREE.FogExp2('#080d20', .018)
          const camera = new THREE.PerspectiveCamera(36, 1280 / 720, .1, 100)
          camera.position.set(0, 6.4, 20)
          camera.lookAt(0, 2.75, 0)

          scene.add(new THREE.HemisphereLight('#c7e5ff', '#111426', 1.05))
          scene.add(new THREE.AmbientLight('#a5b7d5', .42))
          const key = new THREE.DirectionalLight('#fff2d8', 3.1)
          key.position.set(-7, 12, 9)
          key.castShadow = true
          key.shadow.mapSize.set(2048, 2048)
          key.shadow.camera.left = -12
          key.shadow.camera.right = 12
          key.shadow.camera.top = 12
          key.shadow.camera.bottom = -8
          key.shadow.bias = -.00025
          scene.add(key)

          const blue = new THREE.PointLight('#39cfff', 95, 22)
          blue.position.set(-6, 4.2, 3)
          scene.add(blue)
          const violet = new THREE.PointLight('#9b72ff', 88, 22)
          violet.position.set(6, 4, -1)
          scene.add(violet)
          const warm = new THREE.PointLight('#ffd69a', 52, 16)
          warm.position.set(0, 7, 4)
          scene.add(warm)

          // A real awards-stage environment: curved LED wall, overhead truss and glossy floor.
          const wallCanvas = document.createElement('canvas')
          wallCanvas.width = 1024
          wallCanvas.height = 512
          const wallCtx = wallCanvas.getContext('2d')
          const wallGrad = wallCtx.createLinearGradient(0, 0, 1024, 512)
          wallGrad.addColorStop(0, '#080d1e')
          wallGrad.addColorStop(.5, '#10172d')
          wallGrad.addColorStop(1, '#08091b')
          wallCtx.fillStyle = wallGrad
          wallCtx.fillRect(0, 0, 1024, 512)
          for (let x = 0; x < 1024; x += 8) {
            wallCtx.fillStyle = x % 24 === 0 ? 'rgba(100,190,255,.10)' : 'rgba(255,255,255,.025)'
            wallCtx.fillRect(x, 0, 2, 512)
          }
          const wallGlow = wallCtx.createRadialGradient(512, 250, 20, 512, 250, 480)
          wallGlow.addColorStop(0, 'rgba(60,150,255,.22)')
          wallGlow.addColorStop(.52, 'rgba(105,65,180,.12)')
          wallGlow.addColorStop(1, 'rgba(0,0,0,0)')
          wallCtx.fillStyle = wallGlow
          wallCtx.fillRect(0, 0, 1024, 512)
          const wallTexture = new THREE.CanvasTexture(wallCanvas)
          wallTexture.colorSpace = THREE.SRGBColorSpace
          const wall = new THREE.Mesh(
            new THREE.PlaneGeometry(21, 8),
            new THREE.MeshBasicMaterial({ map: wallTexture, side: THREE.DoubleSide })
          )
          wall.position.set(0, 4.25, -5.8)
          scene.add(wall)

          const trussMat = new THREE.MeshStandardMaterial({ color: '#202b42', metalness: .88, roughness: .28 })
          const trussTop = new THREE.Mesh(new THREE.BoxGeometry(19, .22, .32), trussMat)
          trussTop.position.set(0, 8.15, -2.9)
          scene.add(trussTop)
          ;[-8.8, -5.9, -3, 0, 3, 5.9, 8.8].forEach((x, i) => {
            const fixture = new THREE.Mesh(
              new THREE.CylinderGeometry(.16, .22, .42, 24),
              new THREE.MeshStandardMaterial({ color: '#c4d2e5', metalness: .94, roughness: .18, emissive: i % 2 ? '#173b78' : '#5a3c85', emissiveIntensity: .28 })
            )
            fixture.rotation.x = Math.PI / 2
            fixture.position.set(x, 7.95, -2.65)
            scene.add(fixture)
          })

          // Soft volumetric spot beams and their matching stage lights.
          ;[[-6.8, '#5bdfff'], [0, '#fff0d0'], [6.8, '#a98aff']].forEach(([x, color], i) => {
            const spot = new THREE.SpotLight(color, 155, 24, .34, .72, 1.2)
            spot.position.set(x, 8, 4)
            spot.target.position.set(x * .38, 1.1, 0)
            spot.castShadow = i === 1
            scene.add(spot)
            scene.add(spot.target)
            const beam = new THREE.Mesh(
              new THREE.ConeGeometry(2.15, 8.6, 40, 1, true),
              new THREE.MeshBasicMaterial({ color, transparent: true, opacity: .055, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending })
            )
            beam.position.set(x * .72, 3.85, .8)
            beam.rotation.x = Math.PI
            scene.add(beam)
          })

          const floor = new THREE.Mesh(
            new THREE.PlaneGeometry(60, 60),
            new THREE.MeshPhysicalMaterial({ color: '#080d1c', metalness: .72, roughness: .19, clearcoat: 1, clearcoatRoughness: .12 })
          )
          floor.rotation.x = -Math.PI / 2
          floor.position.y = -.06
          floor.receiveShadow = true
          scene.add(floor)

          // Three broad concentric platform tiers, finished in dark polished metal.
          const platform = new THREE.Group()
          scene.add(platform)
          const platformLayers = [
            { radius: 6.9, height: .28, y: .12, color: '#10182c', metalness: .9, roughness: .2 },
            { radius: 6.42, height: .2, y: .34, color: '#17223d', metalness: .88, roughness: .17 },
            { radius: 5.98, height: .16, y: .52, color: '#080f22', metalness: .92, roughness: .15 }
          ]
          platformLayers.forEach((layer, i) => {
            const mesh = new THREE.Mesh(
              new THREE.CylinderGeometry(layer.radius, layer.radius + .16, layer.height, 128, 1),
              new THREE.MeshPhysicalMaterial({ color: layer.color, metalness: layer.metalness, roughness: layer.roughness, clearcoat: 1, clearcoatRoughness: .1, emissive: i === 1 ? '#102a5d' : '#07152d', emissiveIntensity: .12 })
            )
            mesh.position.y = layer.y
            mesh.receiveShadow = true
            mesh.castShadow = true
            platform.add(mesh)
          })
          ;[
            { r: 6.78, y: .27, color: '#b5d9ef', tube: .035 },
            { r: 6.35, y: .45, color: '#4e9fff', tube: .026 },
            { r: 5.95, y: .61, color: '#b78aff', tube: .022 }
          ].forEach(ring => {
            const mesh = new THREE.Mesh(
              new THREE.TorusGeometry(ring.r, ring.tube, 12, 160),
              new THREE.MeshStandardMaterial({ color: ring.color, metalness: .96, roughness: .16, emissive: ring.color, emissiveIntensity: .38 })
            )
            mesh.rotation.x = Math.PI / 2
            mesh.position.y = ring.y
            platform.add(mesh)
          })

          const roundedShape = (w, h, r) => {
            const s = new THREE.Shape()
            s.moveTo(-w / 2 + r, 0)
            s.lineTo(w / 2 - r, 0)
            s.quadraticCurveTo(w / 2, 0, w / 2, r)
            s.lineTo(w / 2, h - r)
            s.quadraticCurveTo(w / 2, h, w / 2 - r, h)
            s.lineTo(-w / 2 + r, h)
            s.quadraticCurveTo(-w / 2, h, -w / 2, h - r)
            s.lineTo(-w / 2, r)
            s.quadraticCurveTo(-w / 2, 0, -w / 2 + r, 0)
            s.closePath()
            return s
          }
          const makeExtruded = (w, h, depth, material, bevel) => {
            const geometry = new THREE.ExtrudeGeometry(roundedShape(w, h, Math.min(.16, w * .055)), {
              depth,
              bevelEnabled: true,
              bevelSegments: 4,
              steps: 1,
              bevelSize: bevel,
              bevelThickness: bevel,
              curveSegments: 8
            })
            geometry.computeVertexNormals()
            return new THREE.Mesh(geometry, material)
          }
          const numberTexture = (rank, color) => {
            const cv = document.createElement('canvas')
            cv.width = 256
            cv.height = 384
            const g = cv.getContext('2d')
            g.textAlign = 'center'
            g.textBaseline = 'middle'
            const grad = g.createLinearGradient(0, 28, 0, 360)
            grad.addColorStop(0, '#ffffff')
            grad.addColorStop(.2, '#dce8f5')
            grad.addColorStop(.42, color)
            grad.addColorStop(.68, '#758da9')
            grad.addColorStop(.84, '#f7fbff')
            grad.addColorStop(1, '#52657f')
            g.font = 'italic 900 310px Georgia,serif'
            g.lineWidth = 12
            g.strokeStyle = '#07101f'
            g.shadowColor = color
            g.shadowBlur = 18
            g.strokeText(String(rank), 128, 196)
            g.fillStyle = grad
            g.fillText(String(rank), 128, 196)
            const tx = new THREE.CanvasTexture(cv)
            tx.colorSpace = THREE.SRGBColorSpace
            return tx
          }

          const defs = [
            { rank: 2, x: -3.55, h: 1.78, w: 2.62, d: 1.72, color: '#a9dfff', edge: '#47cfff', face: '#0a1428' },
            { rank: 3, x: 3.55, h: 1.48, w: 2.62, d: 1.72, color: '#ffc79c', edge: '#b58aff', face: '#111329' },
            { rank: 1, x: 0, h: 2.58, w: 3.12, d: 1.92, color: '#f4fbff', edge: '#68e7ff', face: '#071326' }
          ]
          const podiums = defs.map(d => {
            const group = new THREE.Group()
            group.position.set(d.x, .60, .45)
            scene.add(group)

            const bodyMat = new THREE.MeshPhysicalMaterial({ color: d.face, metalness: .84, roughness: .23, clearcoat: .92, clearcoatRoughness: .13, emissive: d.edge, emissiveIntensity: .045 })
            const body = makeExtruded(d.w, d.h, d.d, bodyMat, .075)
            body.position.z = -d.d / 2
            body.castShadow = true
            body.receiveShadow = true
            group.add(body)

            const baseMat = new THREE.MeshPhysicalMaterial({ color: '#18253b', metalness: .96, roughness: .16, clearcoat: 1, emissive: d.edge, emissiveIntensity: .12 })
            const base = makeExtruded(d.w + .18, .2, d.d + .18, baseMat, .045)
            base.position.set(0, -.17, -(d.d + .18) / 2)
            base.castShadow = true
            group.add(base)

            const topCap = makeExtruded(d.w + .13, .12, d.d + .12,
              new THREE.MeshPhysicalMaterial({ color: '#c4d4e5', metalness: .98, roughness: .13, clearcoat: 1, emissive: d.edge, emissiveIntensity: .16 }), .035)
            topCap.position.set(0, d.h - .04, -(d.d + .12) / 2)
            topCap.castShadow = true
            group.add(topCap)

            // Recessed architectural front panel with a narrow machined-metal perimeter.
            const panel = makeExtruded(d.w * .82, d.h * .83, .045,
              new THREE.MeshPhysicalMaterial({ color: '#050b18', metalness: .72, roughness: .22, clearcoat: .85, emissive: '#10284b', emissiveIntensity: .12, side: THREE.DoubleSide }), .025)
            panel.position.set(0, .12, d.d / 2 + .018)
            group.add(panel)
            const trimMat = new THREE.MeshStandardMaterial({ color: d.edge, metalness: .95, roughness: .17, emissive: d.edge, emissiveIntensity: .42 })
            ;[-1, 1].forEach(sign => {
              const rail = new THREE.Mesh(new THREE.BoxGeometry(.045, d.h * .72, .055), trimMat)
              rail.position.set(sign * (d.w * .42), d.h * .51, d.d / 2 + .07)
              group.add(rail)
            })
            const topLine = new THREE.Mesh(new THREE.BoxGeometry(d.w * .72, .025, .035), trimMat)
            topLine.position.set(0, d.h * .88, d.d / 2 + .07)
            group.add(topLine)

            const numTx = numberTexture(d.rank, d.color)
            const rank = new THREE.Mesh(
              new THREE.PlaneGeometry(d.rank === 1 ? 1.18 : 1.02, d.rank === 1 ? 1.68 : 1.45),
              new THREE.MeshBasicMaterial({ map: numTx, transparent: true, side: THREE.DoubleSide })
            )
            rank.position.set(0, d.h * .57, d.d / 2 + .095)
            group.add(rank)

            // Fine metallic laurel leaves sit on the face, framing the embossed rank.
            const laurelMat = new THREE.MeshPhysicalMaterial({ color: '#dce8f3', metalness: .94, roughness: .19, clearcoat: .9, emissive: d.edge, emissiveIntensity: .1 })
            ;[-1, 1].forEach(sign => {
              const points = []
              for (let k = 0; k <= 18; k++) {
                const a = -1.12 + k / 18 * 2.24
                points.push(new THREE.Vector3(sign * (.64 + .15 * Math.cos(a)), d.h * .56 + .68 * Math.sin(a), d.d / 2 + .105))
              }
              group.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 36, .014, 6, false), laurelMat))
              for (let k = 0; k < 9; k++) {
                const a = -1.02 + k * .255
                const leaf = new THREE.Mesh(new THREE.SphereGeometry(.068, 16, 12), laurelMat)
                leaf.scale.set(.58, 1.85, .42)
                leaf.position.set(sign * (.64 + .15 * Math.cos(a)), d.h * .56 + .68 * Math.sin(a), d.d / 2 + .115)
                leaf.rotation.z = sign * (-a * .58)
                group.add(leaf)
              }
            })

            const avatarRing = new THREE.Mesh(
              new THREE.TorusGeometry(.36, .045, 12, 64),
              new THREE.MeshStandardMaterial({ color: d.edge, metalness: .88, roughness: .16, emissive: d.edge, emissiveIntensity: .7 })
            )
            avatarRing.position.set(0, d.h + .53, d.d / 2 + .08)
            group.add(avatarRing)
            const portrait = new THREE.Mesh(
              new THREE.CircleGeometry(.315, 64),
              new THREE.MeshBasicMaterial({ color: '#17243d', side: THREE.DoubleSide })
            )
            portrait.position.set(0, d.h + .53, d.d / 2 + .1)
            group.add(portrait)

            const plaque = new THREE.Mesh(
              new THREE.PlaneGeometry(d.w * .76, .38),
              new THREE.MeshStandardMaterial({ color: '#020711', metalness: .48, roughness: .28, side: THREE.DoubleSide })
            )
            plaque.position.set(0, .34, d.d / 2 + .085)
            group.add(plaque)
            const name = new THREE.Mesh(
              new THREE.PlaneGeometry(d.w * .72, .34),
              new THREE.MeshBasicMaterial({ transparent: true, side: THREE.DoubleSide })
            )
            name.position.set(0, .34, d.d / 2 + .105)
            group.add(name)
            return { ...d, group, portrait, name, nameTx: null, person: null, votes: null, avatarRing }
          })

          // A solid sculpted crown and a separate holographic halo above the champion.
          const crown = new THREE.Group()
          crown.position.set(0, 5.45, .42)
          scene.add(crown)
          const crownShape = new THREE.Shape()
          crownShape.moveTo(-.78, 0)
          crownShape.lineTo(-.63, .62)
          crownShape.lineTo(-.28, .28)
          crownShape.lineTo(0, .94)
          crownShape.lineTo(.28, .28)
          crownShape.lineTo(.63, .62)
          crownShape.lineTo(.78, 0)
          crownShape.closePath()
          const crownMesh = new THREE.Mesh(
            new THREE.ExtrudeGeometry(crownShape, { depth: .16, bevelEnabled: true, bevelSegments: 5, bevelSize: .055, bevelThickness: .055 }),
            new THREE.MeshPhysicalMaterial({ color: '#e5c77c', metalness: .98, roughness: .13, clearcoat: 1, emissive: '#bd873c', emissiveIntensity: .22 })
          )
          crownMesh.position.set(0, -.12, -.08)
          crown.add(crownMesh)
          const crownBase = new THREE.Mesh(new THREE.CylinderGeometry(.79, .84, .18, 64), new THREE.MeshPhysicalMaterial({ color: '#d8e8f3', metalness: .98, roughness: .12, clearcoat: 1 }))
          crownBase.position.y = -.12
          crown.add(crownBase)
          ;[-.48, 0, .48].forEach((x, i) => {
            const gem = new THREE.Mesh(new THREE.OctahedronGeometry(i === 1 ? .13 : .095, 1), new THREE.MeshPhysicalMaterial({ color: i === 1 ? '#e8fbff' : '#8beaff', metalness: .55, roughness: .12, emissive: '#3bbfff', emissiveIntensity: .5 }))
            gem.position.set(x, i === 1 ? .56 : .31, .04)
            crown.add(gem)
          })
          const halo = new THREE.Mesh(
            new THREE.TorusGeometry(1.42, .025, 10, 120),
            new THREE.MeshBasicMaterial({ color: '#a77bff', transparent: true, opacity: .85 })
          )
          halo.rotation.x = Math.PI / 2
          halo.position.set(0, -.28, 0)
          crown.add(halo)

          const smokeCanvas = document.createElement('canvas')
          smokeCanvas.width = 128
          smokeCanvas.height = 128
          const smokeCtx = smokeCanvas.getContext('2d')
          const smokeGrad = smokeCtx.createRadialGradient(64, 64, 2, 64, 64, 62)
          smokeGrad.addColorStop(0, 'rgba(190,220,255,.34)')
          smokeGrad.addColorStop(.4, 'rgba(100,130,255,.18)')
          smokeGrad.addColorStop(1, 'rgba(70,80,180,0)')
          smokeCtx.fillStyle = smokeGrad
          smokeCtx.fillRect(0, 0, 128, 128)
          const smokeTexture = new THREE.CanvasTexture(smokeCanvas)
          const smoke = []
          for (let i = 0; i < 26; i++) {
            const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: smokeTexture, color: i % 2 ? '#987aff' : '#55dfff', transparent: true, opacity: .35, depthWrite: false, blending: THREE.AdditiveBlending }))
            sprite.position.set((Math.random() - .5) * 12, .4 + Math.random() * 2.8, (Math.random() - .5) * 3)
            sprite.scale.set(1.5 + Math.random() * 1.3, 1.5 + Math.random() * 1.8, 1)
            scene.add(sprite)
            smoke.push({ s: sprite, x: sprite.position.x, y: sprite.position.y, seed: Math.random() * 6.28 })
          }

          const title = new THREE.Mesh(
            new THREE.PlaneGeometry(5.2, 1.05),
            new THREE.MeshBasicMaterial({ map: awardsTexture('TOP 3', 'WINNERS', '#a7eaff'), transparent: true, side: THREE.DoubleSide })
          )
          title.position.set(0, 7.05, -2.1)
          scene.add(title)

          webglAwards = { renderer, scene, camera, podiums, crown, halo, smoke, platform, blue, violet }
          return webglAwards
        } catch (err) {
          console.warn('3D podium unavailable; using fallback', err)
          return null
        }
      }
      const drawThreeAwards = (ordered,progress) => {
        const s=initAwards3D();if(!s)return false
        const t=progress*30;s.crown.position.y=5.45+Math.sin(t*1.8)*.12;s.crown.rotation.y=Math.sin(t*.6)*.16;s.halo.rotation.z=t*.55;s.platform.rotation.y=Math.sin(t*.15)*.025;s.blue.intensity=78+Math.sin(t*3)*18;s.violet.intensity=80+Math.cos(t*2.7)*20
        s.smoke.forEach(({s:sp,x,y,seed})=>{sp.position.x=x+Math.sin(t*.7+seed)*.7;sp.position.y=.2+((y+t*.24)%4);sp.position.z=Math.sin(t*.45+seed)*1.2;sp.material.opacity=.45+.25*Math.sin(t*1.3+seed)})
        const winners=ordered.slice(0,3)
        s.podiums.forEach(p=>{const person=winners[p.rank-1];p.group.position.y=.60+Math.sin(t*1.5+p.rank)*.018;if(!person){p.group.visible=false;return}p.group.visible=true
          if(p.person!==person||p.votes!==person.votes){p.person=person;p.votes=person.votes
            const tx=awardsTexture((person.name||'Winner').slice(0,18),person.votes.toLocaleString()+' VOTES',p.color);if(p.nameTx)p.nameTx.dispose();p.nameTx=tx;p.name.material.map=tx;p.name.material.needsUpdate=true
            if(person.image){const cv=document.createElement('canvas');cv.width=256;cv.height=256;const g=cv.getContext('2d');g.beginPath();g.arc(128,128,124,0,Math.PI*2);g.clip();const im=person.image,scale=Math.max(256/im.width,256/im.height),sw=256/scale,sh=256/scale;g.drawImage(im,(im.width-sw)/2,(im.height-sh)/2,sw,sh,0,0,256,256);const tex=new THREE.CanvasTexture(cv);tex.colorSpace=THREE.SRGBColorSpace;if(p.portrait.material.map)p.portrait.material.map.dispose();p.portrait.material.map=tex;p.portrait.material.needsUpdate=true}
          }})
        s.renderer.render(s.scene,s.camera);ctx.drawImage(s.renderer.domElement,0,0,1280,720);return true
      }
      const drawPodium = (ordered, progress) => {
        if (drawThreeAwards(ordered, progress)) return
        drawAudience(progress)
        const rise = Math.min(1, Math.max(0, (progress - podiumStart) / 0.07))
        const shimmer = 0.5 + 0.5 * Math.sin(progress * 38)
        // A cinematic grand-stage backdrop with layered gold and blue lighting.
        const stageGlow = ctx.createRadialGradient(640, 320, 25, 640, 320, 610)
        stageGlow.addColorStop(0, 'rgba(255,205,105,.24)')
        stageGlow.addColorStop(.42, 'rgba(112,91,255,.16)')
        stageGlow.addColorStop(1, 'rgba(5,8,30,0)')
        ctx.fillStyle = stageGlow
        ctx.fillRect(0, 0, 1280, 720)

        // 3D award-show portal, LED trusses and a perspective stage floor.
        ctx.save()
        const portal = ctx.createLinearGradient(180, 160, 1100, 440)
        portal.addColorStop(0, '#4deaff')
        portal.addColorStop(.48, '#b58aff')
        portal.addColorStop(1, '#ffd86b')
        ctx.lineWidth = 16
        ctx.strokeStyle = portal
        ctx.shadowColor = '#8a6bff'
        ctx.shadowBlur = 30
        ctx.beginPath()
        ctx.moveTo(205, 430); ctx.lineTo(205, 245)
        ctx.quadraticCurveTo(205, 175, 280, 175)
        ctx.lineTo(1000, 175)
        ctx.quadraticCurveTo(1075, 175, 1075, 245)
        ctx.lineTo(1075, 430)
        ctx.stroke()
        ctx.shadowBlur = 0
        // Twin illuminated side towers with stacked LED segments.
        ;[185, 1095].forEach((x, side) => {
          const tower = ctx.createLinearGradient(x, 220, x + 28, 500)
          tower.addColorStop(0, '#fff0b2')
          tower.addColorStop(.35, side ? '#35e8ff' : '#b58aff')
          tower.addColorStop(1, '#5735e8')
          roundedRect(x, 225, 28, 260, 9, tower)
          for (let j = 0; j < 9; j++) {
            ctx.fillStyle = j % 2 ? 'rgba(255,255,255,.75)' : 'rgba(255,220,100,.9)'
            roundedRect(x + 5, 238 + j * 27, 18, 4, 2, ctx.fillStyle)
          }
        })
        // Deep perspective floor: top plane, front fascia and converging light lanes.
        const floorGrad = ctx.createLinearGradient(0, 430, 0, 690)
        floorGrad.addColorStop(0, '#382078')
        floorGrad.addColorStop(.48, '#191b56')
        floorGrad.addColorStop(1, '#070d2b')
        ctx.fillStyle = floorGrad
        ctx.beginPath()
        ctx.moveTo(145, 425); ctx.lineTo(1135, 425); ctx.lineTo(1280, 670); ctx.lineTo(0, 670)
        ctx.closePath(); ctx.fill()
        ctx.strokeStyle = 'rgba(91,232,255,.65)'
        ctx.lineWidth = 3
        ctx.beginPath()
        ctx.moveTo(145, 425); ctx.lineTo(0, 670)
        ctx.moveTo(1135, 425); ctx.lineTo(1280, 670)
        ctx.stroke()
        for (let lane = -5; lane <= 5; lane++) {
          ctx.strokeStyle = lane % 2 ? 'rgba(173,142,255,.20)' : 'rgba(255,218,112,.25)'
          ctx.lineWidth = 2
          ctx.beginPath()
          ctx.moveTo(640 + lane * 55, 425)
          ctx.lineTo(640 + lane * 125, 670)
          ctx.stroke()
        }
        for (let row = 0; row < 5; row++) {
          const y = 450 + row * row * 8
          ctx.strokeStyle = 'rgba(120,210,255,' + (0.18 + row * .035) + ')'
          ctx.beginPath(); ctx.moveTo(100 - row * 20, y); ctx.lineTo(1180 + row * 20, y); ctx.stroke()
        }
        // Animated overhead beams sweep across the winner portal.
        ;[320, 640, 960].forEach((x, i) => {
          ctx.save()
          ctx.translate(x, 180)
          ctx.rotate(Math.sin(progress * 12 + i * 2) * .22)
          const beam = ctx.createLinearGradient(0, 0, 0, 390)
          beam.addColorStop(0, 'rgba(255,255,255,.42)')
          beam.addColorStop(1, 'rgba(105,220,255,0)')
          ctx.fillStyle = beam
          ctx.beginPath(); ctx.moveTo(-13, 0); ctx.lineTo(13, 0); ctx.lineTo(155, 390); ctx.lineTo(-155, 390); ctx.closePath(); ctx.fill()
          ctx.restore()
        })
        ctx.restore()

        // Animated drifting smoke + winner aura, matching the reference's neon blue/purple atmosphere.
        ctx.save()
        ctx.globalCompositeOperation = 'screen'
        const smokePuffs = [
          [110, 575, 155, 0.30], [260, 610, 180, 0.25], [440, 590, 145, 0.20],
          [840, 590, 150, 0.22], [1030, 610, 190, 0.28], [1180, 570, 150, 0.30],
          [350, 470, 115, 0.13], [930, 475, 125, 0.15]
        ]
        smokePuffs.forEach((puff, i) => {
          const drift = Math.sin(progress * 15 + i * 1.7) * 36
          const riseSmoke = (progress * 95 + i * 37) % 100
          const x = puff[0] + drift
          const y = puff[1] - riseSmoke
          const radius = puff[2] * (0.78 + 0.18 * Math.sin(progress * 18 + i))
          const fog = ctx.createRadialGradient(x, y, 3, x, y, radius)
          fog.addColorStop(0, i % 2 ? 'rgba(142,105,255,' + puff[3] + ')' : 'rgba(74,205,255,' + puff[3] + ')')
          fog.addColorStop(.48, i % 2 ? 'rgba(112,91,255,' + (puff[3] * .48) + ')' : 'rgba(65,152,255,' + (puff[3] * .45) + ')')
          fog.addColorStop(1, 'rgba(30,70,180,0)')
          ctx.fillStyle = fog
          ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2)
        })
        // Rotating luminous rings and a pulsing vertical energy column behind first place.
        ctx.translate(640, 425)
        for (let ring = 0; ring < 4; ring++) {
          ctx.save()
          ctx.rotate(progress * (ring % 2 ? -1 : 1) * (0.7 + ring * .18))
          ctx.scale(1 + Math.sin(progress * 24 + ring) * .025, .62 + ring * .09)
          ctx.beginPath()
          ctx.arc(0, 0, 235 + ring * 30, 0, Math.PI * 2)
          ctx.strokeStyle = ring % 2 ? 'rgba(174,100,255,.36)' : 'rgba(61,210,255,.42)'
          ctx.lineWidth = ring === 0 ? 5 : 2
          ctx.shadowColor = ring % 2 ? '#a76bff' : '#36dfff'
          ctx.shadowBlur = 22
          ctx.stroke()
          ctx.restore()
        }
        const aura = ctx.createRadialGradient(0, -65, 12, 0, -65, 205)
        aura.addColorStop(0, 'rgba(66,222,255,' + (.24 + shimmer * .12) + ')')
        aura.addColorStop(.35, 'rgba(111,90,255,.16)')
        aura.addColorStop(1, 'rgba(40,60,180,0)')
        ctx.fillStyle = aura
        ctx.fillRect(-230, -300, 460, 450)
        ctx.restore()

        ctx.save()
        ctx.strokeStyle = 'rgba(255,220,150,.32)'
        ctx.lineWidth = 2
        ctx.beginPath()
        ctx.moveTo(90, 205); ctx.lineTo(1190, 205)
        ctx.stroke()
        ctx.strokeStyle = 'rgba(106,222,255,.25)'
        ctx.beginPath()
        ctx.moveTo(130, 500); ctx.lineTo(1150, 500)
        ctx.stroke()
        ctx.restore()

        ctx.textAlign = 'center'
        // Reference-inspired metallic TOP 3 title plate.
        ctx.save()
        const titleMetal = ctx.createLinearGradient(310, 62, 970, 148)
        titleMetal.addColorStop(0, '#52e9ff')
        titleMetal.addColorStop(.48, '#e9f6ff')
        titleMetal.addColorStop(1, '#b17aff')
        ctx.shadowColor = '#378eff'
        ctx.shadowBlur = 24
        ctx.fillStyle = 'rgba(7,13,39,.92)'
        ctx.beginPath()
        ctx.moveTo(350, 54); ctx.lineTo(930, 54); ctx.lineTo(970, 102)
        ctx.lineTo(930, 150); ctx.lineTo(350, 150); ctx.lineTo(310, 102); ctx.closePath(); ctx.fill()
        ctx.strokeStyle = titleMetal
        ctx.lineWidth = 5
        ctx.stroke()
        ctx.shadowBlur = 0
        ctx.textAlign = 'center'
        ctx.fillStyle = titleMetal
        ctx.font = 'italic 900 58px Arial'
        ctx.shadowColor = '#5aaaff'
        ctx.shadowBlur = 20
        ctx.fillText('TOP 3', 640, 119)
        ctx.shadowBlur = 0
        ctx.restore()
        ctx.fillStyle = '#d9dcff'
        ctx.font = '500 17px Arial'
        ctx.fillText(competition.name, 640, 158)

        const top = ordered.slice(0, 3)
        const lift = (1 - rise) * 70

        // Wide circular, multi-tier award platform like the supplied reference image.
        ctx.save()
        ctx.globalCompositeOperation = 'screen'
        const floorAura = ctx.createRadialGradient(640, 600, 30, 640, 600, 610)
        floorAura.addColorStop(0, 'rgba(42,190,255,.34)')
        floorAura.addColorStop(.45, 'rgba(110,75,255,.20)')
        floorAura.addColorStop(1, 'rgba(20,20,90,0)')
        ctx.fillStyle = floorAura
        ctx.fillRect(0, 380, 1280, 340)
        ctx.restore()

        // Floating crown and a holographic halo over the first-place podium.
        ctx.save()
        ctx.translate(640, 300 + lift * .35)
        ctx.scale(1 + Math.sin(progress * 8) * .035, 1 + Math.sin(progress * 8) * .035)
        ctx.strokeStyle = '#75eaff'
        ctx.lineWidth = 5
        ctx.shadowColor = '#32cfff'
        ctx.shadowBlur = 26
        ctx.beginPath()
        ctx.ellipse(0, 42, 168, 38, 0, 0, Math.PI * 2)
        ctx.stroke()
        ctx.strokeStyle = 'rgba(174,108,255,.85)'
        ctx.lineWidth = 3
        ctx.beginPath()
        ctx.ellipse(0, 42, 195, 48, 0, Math.PI * .08, Math.PI * .92)
        ctx.stroke()
        const crownGrad = ctx.createLinearGradient(-100, -20, 100, 70)
        crownGrad.addColorStop(0, '#ffffff')
        crownGrad.addColorStop(.35, '#9defff')
        crownGrad.addColorStop(.7, '#3c9fff')
        crownGrad.addColorStop(1, '#c5a5ff')
        ctx.fillStyle = crownGrad
        ctx.beginPath()
        ctx.moveTo(-92, 55); ctx.lineTo(-78, -5); ctx.lineTo(-35, 30)
        ctx.lineTo(0, -55); ctx.lineTo(35, 30); ctx.lineTo(78, -5)
        ctx.lineTo(92, 55); ctx.closePath(); ctx.fill()
        ctx.strokeStyle = '#e8fcff'
        ctx.lineWidth = 3
        ctx.stroke()
        ctx.fillRect(-92, 58, 184, 12)
        ctx.restore()

        // Wide circular three-step platform with glossy rings and mirrored floor.
        ctx.save()
        ctx.shadowColor = '#35dfff'
        ctx.shadowBlur = 30
        const platform = ctx.createLinearGradient(0, 610, 0, 690)
        platform.addColorStop(0, '#c9f5ff')
        platform.addColorStop(.16, '#254f91')
        platform.addColorStop(.45, '#0b1741')
        platform.addColorStop(1, '#03091d')
        ctx.fillStyle = platform
        ctx.beginPath()
        ctx.ellipse(640, 625, 590, 62, 0, 0, Math.PI * 2)
        ctx.fill()
        ctx.strokeStyle = '#43e8ff'
        ctx.lineWidth = 8
        ctx.stroke()
        ctx.shadowColor = '#a879ff'
        ctx.strokeStyle = '#a879ff'
        ctx.lineWidth = 4
        ctx.beginPath()
        ctx.ellipse(640, 650, 540, 43, 0, 0, Math.PI * 2)
        ctx.stroke()
        ctx.shadowBlur = 0
        ctx.fillStyle = '#080e2c'
        ctx.beginPath()
        ctx.ellipse(640, 672, 505, 25, 0, 0, Math.PI * 2)
        ctx.fill()
        ctx.strokeStyle = 'rgba(100,210,255,.75)'
        ctx.lineWidth = 3
        ctx.stroke()
        ctx.restore()


        // Three podiums are drawn as large solid award blocks, not the previous small columns.
        // Order is intentional: side podiums first, the oversized champion podium last.
        const podiums = [
          { rank: 2, x: 340, top: 430 + lift, bottom: 612, width: 330, label: '2ND', votes: top[1]?.votes || 0, person: top[1], edge: '#57dfff', face: '#07132f', side: '#102754', number: '#dcefff' },
          { rank: 3, x: 940, top: 445 + lift, bottom: 612, width: 320, label: '3RD', votes: top[2]?.votes || 0, person: top[2], edge: '#b77aff', face: '#100d2d', side: '#30205c', number: '#ffd9c0' },
          { rank: 1, x: 640, top: 365 + lift, bottom: 612, width: 420, label: '1ST', votes: top[0]?.votes || 0, person: top[0], edge: '#39dfff', face: '#06112e', side: '#102d65', number: '#7beeff' }
        ]
        podiums.forEach((p, index) => {
          if (!p.person) return
          const left = p.x - p.width / 2
          const right = p.x + p.width / 2
          const height = p.bottom - p.top
          const bevel = Math.min(34, p.width * .09)
          const sideDepth = 28
          const face = ctx.createLinearGradient(left, p.top, right, p.bottom)
          face.addColorStop(0, '#172a56')
          face.addColorStop(.25, p.face)
          face.addColorStop(1, '#03091d')

          // Thick 3D side extrusion, angled shoulders and large front panel.
          ctx.save()
          ctx.shadowColor = p.edge
          ctx.shadowBlur = p.rank === 1 ? 32 : 22
          ctx.fillStyle = p.side
          ctx.beginPath()
          ctx.moveTo(right - 18, p.top + 18)
          ctx.lineTo(right + sideDepth, p.top - 12)
          ctx.lineTo(right + sideDepth, p.bottom - 28)
          ctx.lineTo(right - 12, p.bottom + 8)
          ctx.closePath()
          ctx.fill()
          ctx.fillStyle = face
          ctx.beginPath()
          ctx.moveTo(left + bevel, p.top)
          ctx.lineTo(right - bevel, p.top)
          ctx.lineTo(right, p.top + bevel)
          ctx.lineTo(right, p.bottom - bevel)
          ctx.lineTo(right - bevel, p.bottom)
          ctx.lineTo(left + bevel, p.bottom)
          ctx.lineTo(left, p.bottom - bevel)
          ctx.lineTo(left, p.top + bevel)
          ctx.closePath()
          ctx.fill()
          ctx.restore()

          // Metallic beveled top cap.
          const cap = ctx.createLinearGradient(left, p.top - 25, right, p.top + 20)
          cap.addColorStop(0, '#f5fdff')
          cap.addColorStop(.22, p.edge)
          cap.addColorStop(.58, '#243c70')
          cap.addColorStop(1, '#060c27')
          ctx.fillStyle = cap
          ctx.beginPath()
          ctx.moveTo(left - 16, p.top + 8)
          ctx.lineTo(left + bevel, p.top - 25)
          ctx.lineTo(right - bevel, p.top - 25)
          ctx.lineTo(right + 16, p.top + 8)
          ctx.lineTo(right - 2, p.top + 22)
          ctx.lineTo(left + 2, p.top + 22)
          ctx.closePath()
          ctx.fill()

          // Inner angular neon frame and reflective inset.
          ctx.save()
          ctx.strokeStyle = p.edge
          ctx.lineWidth = p.rank === 1 ? 5 : 4
          ctx.shadowColor = p.edge
          ctx.shadowBlur = 22
          ctx.beginPath()
          ctx.moveTo(left + bevel + 10, p.top + 18)
          ctx.lineTo(right - bevel - 10, p.top + 18)
          ctx.lineTo(right - 12, p.top + bevel + 8)
          ctx.lineTo(right - 12, p.bottom - bevel - 8)
          ctx.lineTo(right - bevel - 10, p.bottom - 14)
          ctx.lineTo(left + bevel + 10, p.bottom - 14)
          ctx.lineTo(left + 12, p.bottom - bevel - 8)
          ctx.lineTo(left + 12, p.top + bevel + 8)
          ctx.closePath()
          ctx.stroke()
          ctx.strokeStyle = 'rgba(224,246,255,.65)'
          ctx.lineWidth = 2
          ctx.shadowBlur = 8
          ctx.strokeRect(left + 26, p.top + 38, p.width - 52, Math.max(50, height - 78))
          ctx.restore()

          // Large chrome rank number and laurel wreath, matching the reference artwork.
          const numY = p.top + height * .55
          ctx.textAlign = 'center'
          ctx.font = 'italic 900 ' + (p.rank === 1 ? '150' : '118') + 'px Arial'
          const chrome = ctx.createLinearGradient(p.x, numY - 100, p.x, numY + 24)
          chrome.addColorStop(0, '#ffffff')
          chrome.addColorStop(.4, p.number)
          chrome.addColorStop(.75, '#8bbcff')
          chrome.addColorStop(1, '#f0fbff')
          ctx.fillStyle = chrome
          ctx.shadowColor = p.edge
          ctx.shadowBlur = 28
          ctx.fillText(String(p.rank), p.x, numY)
          ctx.shadowBlur = 0
          ;[-1, 1].forEach(side => {
            for (let leaf = 0; leaf < 8; leaf++) {
              const lx = p.x + side * (p.rank === 1 ? 91 : 72 + leaf * 1.5)
              const ly = numY + 10 - leaf * 16
              ctx.save()
              ctx.translate(lx, ly)
              ctx.rotate(side * (0.28 + leaf * .065))
              ctx.fillStyle = '#e4f7ff'
              ctx.shadowColor = p.edge
              ctx.shadowBlur = 9
              ctx.beginPath()
              ctx.ellipse(0, 0, 7, 15, 0, 0, Math.PI * 2)
              ctx.fill()
              ctx.restore()
            }
          })

          // Winner appears as a real participant portrait standing above the podium block.
          // The podium remains a drawn 3D object; the uploaded reference is never pasted as a flat backdrop.
          const avatarY = p.top - 54 + Math.sin(progress * 8 + p.rank) * 4
          ctx.save()
          ctx.globalCompositeOperation = 'source-over'
          ctx.beginPath()
          ctx.arc(p.x, avatarY, p.rank === 1 ? 35 : 29, 0, Math.PI * 2)
          ctx.fillStyle = '#07132f'
          ctx.shadowColor = p.edge
          ctx.shadowBlur = 25
          ctx.fill()
          ctx.save()
          ctx.beginPath()
          ctx.arc(p.x, avatarY, p.rank === 1 ? 30 : 25, 0, Math.PI * 2)
          ctx.clip()
          if (p.person.image) {
            const image = p.person.image
            const size = p.rank === 1 ? 60 : 50
            const scale = Math.max(size / image.width, size / image.height)
            const sw = size / scale, sh = size / scale
            ctx.drawImage(image, (image.width - sw) / 2, (image.height - sh) / 2, sw, sh,
              p.x - size / 2, avatarY - size / 2, size, size)
          } else {
            ctx.fillStyle = '#243d70'
            ctx.fillRect(p.x - 32, avatarY - 32, 64, 64)
            ctx.fillStyle = '#ffffff'
            ctx.font = '900 25px Arial'
            ctx.textAlign = 'center'
            ctx.textBaseline = 'middle'
            ctx.fillText((p.person.name || '?').charAt(0).toUpperCase(), p.x, avatarY)
          }
          ctx.restore()
          ctx.strokeStyle = p.edge
          ctx.lineWidth = 4
          ctx.shadowColor = p.edge
          ctx.shadowBlur = 20
          ctx.beginPath()
          ctx.arc(p.x, avatarY, p.rank === 1 ? 32 : 27, 0, Math.PI * 2)
          ctx.stroke()
          ctx.restore()

          // Result details sit on the lower face of each podium, readable but secondary.
          ctx.textAlign = 'center'
          ctx.fillStyle = '#f7fbff'
          ctx.font = '900 20px Arial'
          ctx.shadowColor = '#000'
          ctx.shadowBlur = 8
          ctx.fillText(p.person.name.slice(0, 22), p.x, p.bottom - 48)
          ctx.fillStyle = p.edge
          ctx.font = '900 16px Arial'
          ctx.fillText(p.votes.toLocaleString() + ' VOTES', p.x, p.bottom - 22)
          ctx.shadowBlur = 0
        })

        // Every remaining participant gets a photo card in the final frame, not just the podium.
        const remaining = ordered.slice(3)
        if (remaining.length) {
          const columns = Math.min(7, Math.max(1, Math.ceil(Math.sqrt(remaining.length * 1.7))))
          const rows = Math.ceil(remaining.length / columns)
          const cardAreaTop = 535
          const cardAreaHeight = 118
          const rowHeight = Math.min(39, cardAreaHeight / rows)
          const cardWidth = 1160 / columns
          remaining.forEach((person, index) => {
            const col = index % columns
            const row = Math.floor(index / columns)
            const x = 60 + col * cardWidth + cardWidth / 2
            const y = cardAreaTop + row * rowHeight + rowHeight / 2
            const cardH = Math.max(27, rowHeight - 5)
            roundedRect(x - cardWidth / 2 + 3, y - cardH / 2, cardWidth - 6, cardH, 9, 'rgba(12,18,48,.88)')
            ctx.strokeStyle = 'rgba(180,190,255,.35)'
            ctx.lineWidth = 1
            ctx.strokeRect(x - cardWidth / 2 + 3, y - cardH / 2, cardWidth - 6, cardH)
            const avatarRadius = Math.max(10, Math.min(15, rowHeight * .34))
            drawAvatar(person, x - cardWidth * .36, y, avatarRadius, '#9b8bff')
            ctx.textAlign = 'left'
            ctx.fillStyle = '#ffffff'
            ctx.font = '700 ' + (columns >= 6 ? '10' : '12') + 'px Arial'
            ctx.fillText((index + 4) + '. ' + person.name.slice(0, columns >= 6 ? 12 : 17), x - cardWidth * .23, y - 2)
            ctx.fillStyle = '#bfcaff'
            ctx.font = '700 10px Arial'
            ctx.fillText(person.votes.toLocaleString() + ' votes', x - cardWidth * .23, y + 12)
          })
        }

        ctx.textAlign = 'left'
        ctx.fillStyle = '#ffffff'
        ctx.font = '800 13px Arial'
        ctx.fillText('VERIFIED TOTAL  •  ' + Object.values(counts).reduce((sum, value) => sum + value, 0).toLocaleString() + ' VOTES', 72, 690)
        ctx.textAlign = 'right'
        ctx.fillStyle = '#ffe5a3'
        ctx.font = '700 11px Arial'
        ctx.fillText('ALL PARTICIPANTS FEATURED', 1208, 690)
        ctx.textAlign = 'left'
      }
      const drawTransition = (ordered, progress, total) => {
        const t = Math.max(0, Math.min(1, (progress - transitionStart) / (podiumStart - transitionStart)))
        const ease = t * t * (3 - 2 * t)
        ctx.save()
        ctx.fillStyle = 'rgba(5, 4, 24, ' + (0.20 + ease * 0.48) + ')'
        ctx.fillRect(0, 0, 1280, 720)
        const pulse = 1 + Math.sin(t * Math.PI * 10) * 0.06
        const radius = 80 + ease * 420
        const cx = 640, cy = 350
        const burst = ctx.createRadialGradient(cx, cy, 8, cx, cy, radius)
        burst.addColorStop(0, 'rgba(255,225,150,' + (0.34 * (1 - t * 0.45)) + ')')
        burst.addColorStop(0.35, 'rgba(160,110,255,' + (0.22 * (1 - t * 0.3)) + ')')
        burst.addColorStop(1, 'rgba(20,220,255,0)')
        ctx.fillStyle = burst
        ctx.fillRect(0, 0, 1280, 720)
        for (let i = 0; i < 5; i++) {
          ctx.beginPath()
          ctx.arc(cx, cy, radius * (0.35 + i * 0.18) * pulse, 0, Math.PI * 2)
          ctx.strokeStyle = 'rgba(120,225,255,' + (0.55 - i * 0.08) * (1 - t * 0.35) + ')'
          ctx.lineWidth = 3 + (1 - t) * 4
          ctx.stroke()
        }
        ctx.save()
        ctx.translate(cx, cy)
        ctx.rotate((1 - t) * 0.20)
        ctx.scale(1 + ease * 0.22, 1 + ease * 0.22)
        ctx.textAlign = 'center'
        const countdownNumber = 3 - Math.min(2, Math.floor(t * 3))
        ctx.fillStyle = '#9fefff'
        ctx.font = '900 ' + Math.round(23 + ease * 13) + 'px Arial'
        ctx.shadowColor = '#38cfff'
        ctx.shadowBlur = 26
        ctx.fillText('WINNERS REVEAL IN', 0, -100)
        ctx.shadowBlur = 0
        // Futuristic HUD countdown: metallic lettering, electric-blue rings and violet aura.
        ctx.beginPath()
        ctx.arc(0, 0, 88 + Math.sin(t * Math.PI * 12) * 8, 0, Math.PI * 2)
        ctx.strokeStyle = 'rgba(61,220,255,.92)'
        ctx.lineWidth = 5
        ctx.shadowColor = '#55dfff'
        ctx.shadowBlur = 24
        ctx.stroke()
        ctx.beginPath()
        ctx.arc(0, 0, 104, -Math.PI * .78, Math.PI * (.78 + t * .44))
        ctx.strokeStyle = 'rgba(177,102,255,.85)'
        ctx.lineWidth = 8
        ctx.stroke()
        ctx.shadowBlur = 0
        ctx.fillStyle = '#ffffff'
        ctx.font = '900 116px Arial'
        const countChrome = ctx.createLinearGradient(0, -80, 0, 60)
        countChrome.addColorStop(0, '#ffffff')
        countChrome.addColorStop(.45, '#9deeff')
        countChrome.addColorStop(1, '#5d7fff')
        ctx.fillStyle = countChrome
        ctx.shadowColor = '#4a8dff'
        ctx.shadowBlur = 34
        ctx.fillText(String(countdownNumber), 0, 42)
        ctx.shadowBlur = 0
        ctx.fillStyle = '#d8c6ff'
        ctx.font = '900 30px Arial'
        ctx.shadowColor = '#a96cff'
        ctx.shadowBlur = 20
        ctx.fillText('TOP 3', 0, 145)
        ctx.shadowBlur = 0
        ctx.restore()
        // Ranking bars sweep into the centre as the stage doors open.
        const top = ordered.slice(0, 3)
        top.forEach((person, index) => {
          const fromX = index === 0 ? 90 : index === 1 ? 640 : 1190
          const x = fromX + (640 - fromX) * ease
          const y = 500 + index * 48 + (index - 1) * (1 - ease) * 45
          ctx.globalAlpha = 1 - ease * 0.65
          roundedRect(x - 170, y, 340 * (1 - ease * 0.35), 12, 8, index === 0 ? '#ffd65a' : '#8b68ff')
          ctx.globalAlpha = 1
        })
        ctx.fillStyle = '#ffffff'
        ctx.font = '700 18px Arial'
        ctx.textAlign = 'center'
        ctx.fillText(total.toLocaleString() + ' VERIFIED VOTES', 640, 660)
        ctx.restore()
      }
      const drawFrame = progress => {
        drawBackground(progress)
        const ordered = getRanking()
        const total = Object.values(counts).reduce((sum, value) => sum + value, 0)
        if (progress >= podiumStart) {
          drawPodium(ordered, progress)
          return
        }
        if (progress >= transitionStart) {
          drawTransition(ordered, progress, total)
          return
        }
        const displayOrdered = ordered
        ctx.fillStyle = '#73eaff'
        ctx.font = '800 19px Arial'
        ctx.fillText('M1T1  •  TALENTVOTE', 72, 62)
        ctx.fillStyle = '#ffffff'
        ctx.font = '900 43px Arial'
        ctx.fillText(progress < 0.08 ? 'THE VOTE IS ON' : progress > 0.70 ? 'THE COMEBACK IS ON!' : 'LIVE VOTE TIMELINE', 72, 119)
        ctx.fillStyle = '#c9c6f2'
        ctx.font = '500 19px Arial'
        ctx.fillText(competition.name, 74, 154)
        const topThree = ordered.slice(0, 3)
        const gap = topThree.length > 1 ? Math.abs(topThree[0].votes - topThree[1].votes) : 0
        const closeRace = total > 0 && gap / Math.max(1, total) < 0.055
        if (progress > 0.72 && closeRace) {
          ctx.fillStyle = '#ff83bb'
          ctx.font = '900 22px Arial'
          ctx.fillText('⚡ THE TOP 3 ARE NECK AND NECK!', 74, 190)
        }
        const maxVotes = Math.max(1, ...ordered.map(p => p.votes))
        const rowTop = 235
        const rowGap = Math.min(67, 405 / Math.max(1, ordered.length))
        displayOrdered.forEach((person, index) => {
          const y = rowTop + index * rowGap
          const isTopThree = index < 3
          const ring = index === 0 ? '#ffd65a' : index === 1 ? '#c7d5ed' : index === 2 ? '#d99562' : '#8b68ff'
          drawAvatar(person, 112, y - 4, isTopThree ? 23 : 18, ring)
          ctx.fillStyle = isTopThree ? '#ffffff' : '#d5d1f5'
          ctx.font = isTopThree ? '800 20px Arial' : '600 17px Arial'
          ctx.fillText((index + 1) + '. ' + person.name.slice(0, 22), 160, y + 5)
          ctx.textAlign = 'right'
          ctx.fillStyle = '#ffffff'
          ctx.font = '800 20px Arial'
          ctx.fillText(person.votes.toLocaleString(), 1160, y + 5)
          ctx.textAlign = 'left'
          const barX = 410, barMax = 640, barY = y + 15
          const track = ctx.createLinearGradient(barX, 0, barX + barMax, 0)
          track.addColorStop(0, index === 0 ? '#ffcf56' : '#8b68ff')
          track.addColorStop(1, index === 0 ? '#ff7dba' : '#37d9ef')
          roundedRect(barX, barY, barMax, 14, 8, 'rgba(255,255,255,.12)')
          roundedRect(barX, barY, Math.max(3, (person.votes / maxVotes) * barMax), 14, 8, track)
        })
        ctx.fillStyle = '#c9c6f2'
        ctx.font = '600 17px Arial'
        ctx.fillText('TOTAL VOTES', 76, 664)
        ctx.fillStyle = '#ffffff'
        ctx.font = '900 31px Arial'
        ctx.fillText(total.toLocaleString(), 76, 699)
        ctx.fillStyle = 'rgba(255,255,255,.17)'
        ctx.fillRect(410, 665, 640, 8)
        const progressGradient = ctx.createLinearGradient(410, 0, 1050, 0)
        progressGradient.addColorStop(0, '#a879ff')
        progressGradient.addColorStop(1, '#46e7f2')
        ctx.fillStyle = progressGradient
        ctx.fillRect(410, 665, 640 * progress, 8)
        ctx.fillStyle = '#b9b5e7'
        ctx.font = '600 14px Arial'
        ctx.textAlign = 'right'
        ctx.fillText('VOTES ACCUMULATING', 1160, 699)
        ctx.textAlign = 'left'
      }

      const streamPromise = new Promise((resolve, reject) => {
        recorder.ondataavailable = event => { if (event.data && event.data.size) chunks.push(event.data) }
        recorder.onerror = () => reject(new Error('The browser could not record the video.'))
        recorder.onstop = () => resolve()
      })
      drawFrame(0)
      recorder.start(1000)
      const startedAt = performance.now()
      let lastReported = -1
      await new Promise(resolve => {
        const render = now => {
          const elapsed = Math.min(durationMs, now - startedAt)
          const progress = Math.min(1, elapsed / durationMs)
          const voteProgress = Math.min(1, progress / transitionStart)
          while (replayIndex < replayEvents.length && replayEvents[replayIndex]._replayAt <= voteProgress) {
            const event = replayEvents[replayIndex++]
            counts[event.participant_id] = (counts[event.participant_id] || 0) + 1
          }
          const ranking = getRanking()
          const gap = ranking.length > 1 ? Math.abs(ranking[0].votes - ranking[1].votes) : 0
          const total = Object.values(counts).reduce((sum, value) => sum + value, 0)
          const closeRace = total > 0 && gap / Math.max(1, total) < 0.055
          const audioNow = audioContext.currentTime
          if (progress < podiumStart && audioNow >= nextBeatAt) {
            const comeback = progress > 0.70 && progress < transitionStart
            const tense = (closeRace && progress > 0.55) || comeback
            // Audible repeating low pulse plus brighter rhythmic hit, mixed at a healthy level.
            playTone(comeback ? 110 : tense ? 82 : 64, audioNow, 0.34, 'sawtooth', comeback ? 0.32 : tense ? 0.28 : 0.24)
            playTone(comeback ? 220 : tense ? 164 : 128, audioNow + 0.025, 0.30, 'sine', comeback ? 0.24 : 0.18)
            playTone(comeback ? 880 : tense ? 660 : 440, audioNow + 0.055, 0.16, 'triangle', comeback ? 0.20 : 0.14)
            nextBeatAt = audioNow + (comeback ? 0.22 : tense ? 0.34 : 0.62)
          }
          if (progress >= transitionStart && !finalChordPlayed) {
            finalChordPlayed = true
            const at = audioContext.currentTime + 0.05
            ;[392, 523.25, 659.25, 783.99, 1046.5].forEach((hz, i) => playTone(hz, at + i * 0.16, 1.55, 'triangle', 0.24))
            playTone(98, at, 1.8, 'sine', 0.30)
          }
          // Audible, evenly spaced 3-2-1 countdown: one descending hit each full second.
          if (progress >= transitionStart && progress < podiumStart) {
            const countdownT = (progress - transitionStart) / (podiumStart - transitionStart)
            const countdownStep = Math.min(2, Math.floor(countdownT * 3))
            if (countdownStep !== lastCountdownStep) {
              lastCountdownStep = countdownStep
              const frequencies = [659.25, 523.25, 392]
              const beatAt = audioContext.currentTime + 0.025
              playTone(frequencies[countdownStep], beatAt, 0.42, 'triangle', 0.28)
              playTone(frequencies[countdownStep] / 2, beatAt, 0.32, 'sine', 0.20)
            }
          }
          if (progress >= podiumStart && !podiumSoundPlayed) {
            podiumSoundPlayed = true
            playCrowdRoar(audioContext.currentTime + 0.03, Math.max(2.2, durationMs / 1000 * 0.095))
            const at = audioContext.currentTime + 0.08
            ;[523.25, 659.25, 783.99, 1046.5].forEach((hz, i) => playTone(hz, at + i * 0.12, 2.1, 'triangle', 0.13))
          }
          drawFrame(progress)
          const percent = Math.floor(progress * 100)
          if (percent !== lastReported) {
            lastReported = percent
            setTimelineProgress(percent)
          }
          if (progress >= 1) resolve()
          else requestAnimationFrame(render)
        }
        requestAnimationFrame(render)
      })
      await new Promise(resolve => setTimeout(resolve, 1200))
      recorder.stop()
      await streamPromise
      stream.getTracks().forEach(track => track.stop())
      audioDestination.stream.getTracks().forEach(track => track.stop())
      await audioContext.close()
      audioContext = null

      const blob = new Blob(chunks, { type: mimeType })
      if (!blob.size) throw new Error('The video file was empty. Please try again.')
      const finalDisplayedTotal = Object.values(finalCounts).reduce((sum, value) => sum + value, 0)
      if (finalDisplayedTotal !== events.length || replayIndex !== events.length) {
        throw new Error('Vote count verification failed. Please regenerate the video; no results were changed.')
      }
      const videoPath = `${selected}/timeline-${Date.now()}-${crypto.randomUUID()}.${fileExtension}`
      const { error: uploadError } = await supabase.storage
        .from('competition-result-videos')
        .upload(videoPath, blob, { contentType: fileExtension === 'mp4' ? 'video/mp4' : 'video/webm', cacheControl: '3600', upsert: false })
      if (uploadError) throw new Error('Video generated, but could not be saved for public viewing: ' + uploadError.message)
      const { data: publicVideo } = supabase.storage.from('competition-result-videos').getPublicUrl(videoPath)
      const publicVideoUrl = publicVideo.publicUrl
      const currentPublication = publication || { show_results: false, show_video: false }
      const { data: savedPublication, error: publicationError } = await supabase
        .from('competition_publications')
        .upsert({
          competition_id: selected,
          show_results: !!currentPublication.show_results,
          show_video: false,
          video_url: publicVideoUrl,
          video_path: videoPath,
          updated_at: new Date().toISOString(),
          updated_by: user.id
        }, { onConflict: 'competition_id' })
        .select('competition_id,show_results,show_video,video_url,video_path,updated_at')
        .single()
      if (publicationError) throw new Error('Video uploaded, but its admin publication record could not be saved: ' + publicationError.message)
      setPublication(savedPublication)
      setTimelineVideoUrl(publicVideoUrl)
      const link = document.createElement('a')
      link.href = publicVideoUrl
      link.download = 'Votify-Talent-Show-Timeline.' + fileExtension
      document.body.appendChild(link)
      link.click()
      link.remove()
      notify(fileExtension === 'mp4'
        ? 'MP4 thriller comeback video generated and downloaded.'
        : 'This browser cannot record MP4 directly, so a WebM video was generated instead. Try another updated browser for MP4.')
    } catch (error) {
      if (recorder && recorder.state !== 'inactive') recorder.stop()
      if (stream) stream.getTracks().forEach(track => track.stop())
      if (audioContext && audioContext.state !== 'closed') await audioContext.close()
      notify(error.message || 'Could not generate the timeline video.')
    } finally {
      setTimelineBusy(false)
    }
  }
  async function deleteCompetition() {
    if (!selected || !competition) return
    const confirmed = window.confirm(
      'Delete "' + competition.name + '" permanently? This may also remove its participants and votes. This action cannot be undone.'
    )
    if (!confirmed) return
    const { error } = await supabase.from('competitions').delete().eq('id', selected)
    if (error) return notify('Could not delete competition: ' + error.message)
    setSelected('')
    setVoteReceipt(false)
    await loadCompetitions()
    notify('Competition deleted')
  }

  function requestVote(participantId) {
    if (!user) return notify('Sesi pengundi sedang disediakan. Sila cuba sebentar lagi.')
    if (!voterProfileSaved) return notify('Sila simpan nama penuh sebelum mengundi.')
    if (!selected || competition?.status !== 'open') return notify('Voting is not open right now.')
    if (hasVoted) return notify('This device has already voted in this competition.')
    const participant = participants.find(item => item.id === participantId)
    if (!participant) return notify('Participant could not be found. Please refresh and try again.')
    setPendingVoteParticipant(participant)
  }

  async function castVote(participantId) {
    if (!participantId || loading) return
    setPendingVoteParticipant(null)
    setLoading(true)

    try {
      const { data: sessionData, error: sessionError } = await supabase.auth.getSession()
      if (sessionError) throw sessionError
      const accessToken = sessionData.session?.access_token
      if (!accessToken) {
        setLoading(false)
        return notify('Your voter session expired. Please refresh and try again.')
      }

      // Use the Worker origin explicitly so voting also works when the app
      // is opened through a custom domain or a separate Pages hostname.
      const response = await fetch('https://m1t1-talentvote.bluefire12345876.workers.dev/api/cast-vote', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'apikey': import.meta.env.VITE_SUPABASE_ANON_KEY,
          'Authorization': `Bearer ${accessToken}`
        },
        body: JSON.stringify({
          p_competition_id: selected,
          p_participant_id: participantId,
          p_device_key: getDeviceKey()
        })
      })

      const responseText = await response.text()
      let data = {}
      try {
        data = responseText ? JSON.parse(responseText) : {}
      } catch {
        throw new Error(`Voting server returned an unreadable response (HTTP ${response.status}). Please contact the organizer.`)
      }

      setLoading(false)
      if (!response.ok) return notify(data?.message || data?.msg || `Vote submission failed (HTTP ${response.status}). Please try again.`)
      if (!data?.success) {
        const serverMessage = data?.message || 'You have already voted in this competition.'
        setVoteReceipt(true)
        setVoteAgainStep(0)
        return notify(serverMessage)
      }
      setHasVoted(true)
      setVoteReceipt(true)
      setVoteAgainStep(0)

      // Sync this confirmed vote to Google Sheets in the background.
      // A Sheets outage must never undo or block the vote already saved in Supabase.
      supabase.functions.invoke('votify-sheets-sync', {
        body: { competition_id: selected, participant_id: participantId }
      }).then(({ error: syncError }) => {
        if (syncError) console.warn('Google Sheets sync pending:', syncError.message)
      }).catch(syncError => {
        console.warn('Google Sheets sync pending:', syncError)
      })

      // Avoid an extra participants + totals read for every successful vote.
      // Results are refreshed when the Results tab is opened or its timer runs.
    } catch (error) {
      setLoading(false)
      console.error('Votify vote submission error:', error)
      return notify(error?.message || 'Could not connect to the voting server. Please try again.')
    }
  }

  const voteAgainJokes = [
    'Nice try! Your vote is already safely recorded 😄',
    'The voting box says: one vote only! 📦',
    'Are you sure? The button is getting nervous.',
    'Still here? Your dedication is impressive 😂',
    'The system checked twice. Still one vote!',
    'Even the trophy is asking you to stop 🏆',
    'Your finger is working harder than the contestants!',
    'Plot twist: clicking does not add another vote.',
    'The vote counter is not fooled. Nice try!',
    'Almost there... the button needs a holiday.',
    'One more? The button is starting to sweat...',
    'STRESS? CLICK HERE'
  ]

  function handleVoteAgain() {
    if (voteAgainStep === 12) {
      setShowMuslimPrompt(true)
      return
    }
    if (voteAgainStep > 12) {
      setVoteAgainStep(current => current + 1)
      return
    }
    setVoteAgainStep(current => Math.min(current + 1, 12))
  }

  const extendedVoteJokes = [
  "Why did the computer go to the doctor? It caught a virus.",
  "Why was the maths book sad? It had too many problems.",
  "Why did the Wi-Fi break up with the router? The connection was weak.",
  "Why did the phone wear glasses? It lost its contacts.",
  "Why was the calculator so confident? It knew it could count on itself.",
  "Why did the keyboard win an award? It had all the right keys.",
  "Why was the clock always calm? It knew how to take its time.",
  "Why did the printer get annoyed? Everyone kept pushing its buttons.",
  "Why did the cloud bring an umbrella? It heard there might be a forecast.",
  "Why did the bread go to school? It wanted to be a little smarter.",
  "Why was the fan so popular? Everyone thought it was cool.",
  "Why did the shoes never get lost? They always followed the right steps.",
  "Why did the door get promoted? It was always open to new opportunities.",
  "Why did the ruler do well in class? It knew how to measure up.",
  "Why did the mirror get a good review? It reflected well on everyone.",
  "Why did the moon skip overtime? It only works night shifts.",
  "Why did the ice cube avoid arguments? It didn't want things to heat up.",
  "Why did the egg stay out of trouble? It didn't want to crack under pressure.",
  "Why was the tree good at maths? It knew its roots.",
  "Why was the history book tired? It had too many old stories.",
  "Why was the backpack strong? It carried everyone's problems.",
  "Why was the eraser so helpful? It always fixed mistakes.",
  "Why did the chair stay quiet? It preferred to sit this one out.",
  "Why was the table relaxed? It had everything under control.",
  "Why did the elevator get promoted? It was always moving up.",
  "Why did the map never panic? It always knew the way.",
  "Why did the umbrella get a medal? It stood up for people in the rain.",
  "Why did the fish avoid the internet? It was afraid of phishing.",
  "Why did the cat sit near the computer? It wanted to keep an eye on the mouse.",
  "Why did the bee get hired? It was always buzzing with ideas.",
  "Why did the turtle never rush? It believed in a slow and steady pace.",
  "Why did the octopus multitask so well? It had everything handled.",
  "Why did the bicycle fall over? It was two-tired.",
  "Why did the car love music? It had a great stereo.",
  "Why did the airplane feel confident? It had a solid flight plan.",
  "Why did the rocket arrive early? It wanted to make a quick launch.",
  "Why did the scientist bring a ladder? To reach a higher level.",
  "Why was the atom so friendly? It was positive about making bonds.",
  "Why did the magnet make friends easily? It was attractive.",
  "Why was gravity so serious? It always brought everyone down to earth.",
  "Why are stars so good at their jobs? They always shine.",
  "Why did the rainbow feel cheerful? It saw the bright side in every colour.",
  "Why did calculus need a break? It was reaching its limit.",
  "Why did the integral invite everyone? It liked bringing things together.",
  "Why was the graph so confident? It knew where things were heading.",
  "Why did the fraction feel incomplete? It had not been simplified.",
  "Why is zero so important? It never lets anyone down.",
  "Why did the triangle stay calm? It had three points to make.",
  "Why did the circle avoid arguments? It didn't want any sharp corners.",
  "Why did physics students stay curious? They always wanted to know the force behind things.",
  "Why did chemistry students make good friends? They knew how to bond.",
  "Why did the biology book get popular? It had a lot of cell stories.",
  "Why did the engineer bring a pencil? To draw a better future.",
  "Why did the welder pay attention? A good connection matters.",
  "Why was the screw so dependable? It always held things together.",
  "Why was the sponge a good listener? It absorbed every detail.",
  "Why did the soap feel proud? It made a clean getaway.",
  "Why was the cup relaxed? It knew when to let things go.",
  "Why did the battery feel tired? It was running low.",
  "Why did the charger have so many friends? It gave everyone energy.",
  "Why was the app always busy? It kept getting updates.",
  "Why did the programmer smile? The bug finally left.",
  "Why was the robot polite? It was programmed to be nice.",
  "Why did the AI stay awake? It had too many tabs open.",
  "Why did the pencil get promoted? It had a point.",
  "Why did the notebook look confident? It had everything written down.",
  "Why did the orange stop rolling? It ran out of juice.",
  "Why did the cookie go to the doctor? It felt crumby.",
  "Why did the banana wear sunscreen? It didn't want to peel.",
  "Why did the tomato blush? It saw the salad dressing.",
  "Why did the coffee file a police report? It got mugged.",
  "Why did the tea call its friend? It needed a little support.",
  "Why did the sandwich go to the gym? To get better buns.",
  "Why did the computer get cold? It left its Windows open.",
  "Why did the smartphone need a holiday? It had too many apps to handle.",
  "Why did the camera get promoted? It focused on the details.",
  "Why did the calendar look nervous? Its days were numbered.",
  "Why did the music teacher need a ladder? To reach the high notes.",
  "Why did the piano get locked out? It lost its keys.",
  "Why did the football team bring string? To tie the score.",
  "Why did the goalkeeper bring a pencil? To draw the line.",
  "Why did the student eat their homework? The teacher said it was a piece of cake.",
  "Why did the student bring a ladder to school? They wanted to go to high school.",
  "Why did the exam paper look worried? It was under a lot of pressure.",
  "Why did the library stay quiet? It had too many bookworms.",
  "Why did the dictionary win the argument? It had the last word.",
  "Why did the broom get a promotion? It swept the competition.",
  "Why did the light bulb feel smart? It had a bright idea.",
  "Why did the ocean say hello? It waved.",
  "Why did the river keep moving? It was going with the flow.",
  "Why did the mountain never gossip? It kept everything rock solid.",
  "Why did the cloud get good grades? It was above average.",
  "Why did the clock get invited to every party? It always had the time.",
  "Why did the computer sing? It had a good motherboard.",
  "Why did the mouse bring a suitcase? It was going on a click trip.",
  "Why did the web developer go broke? They used up all their cache.",
  "Why did the website visit the doctor? It had a broken link.",
  "Why did the button feel famous? Everyone kept clicking with it.",
  "Why did the joke cross the road? To get to the punchline.",
  "Why did the trophy smile? It was having a winning day.",
  "Why did the vote button take a break? It was tired of being pressed.",
  "Why are you still clicking? The button is starting to think you're best friends. 😂"
]

  const muslimNoJokes = [
  "Alamak, butang NO pun terkejut. 😂",
  "Awak tekan NO, tapi soalan masih setia menunggu.",
  "NO diterima. Sistem sedang pura-pura kecewa.",
  "Kenapa komputer sejuk? Sebab banyak Windows. 🪟",
  "Kenapa buku matematik sedih? Banyak sangat masalah.",
  "Wi-Fi pergi terapi sebab hubungan asyik terputus.",
  "Kenapa telefon pakai cermin mata? Sebab hilang contacts.",
  "Saya nak buat lawak pasal elektrik, tapi takut mengejutkan.",
  "Kenapa kalkulator yakin? Semua jawapan ada dalam genggamannya.",
  "Keyboard masuk pertandingan sebab ada banyak keyakinan.",
  "Kenapa pensel tak bergaduh? Dia suka berdamai dan menggaris.",
  "Jam dinding selalu sibuk. Masa tak pernah menunggunya.",
  "Kenapa komputer suka muzik? Sebab ada banyak byte.",
  "Printer marah sebab semua orang asyik tekan dia.",
  "Kenapa awan tak pandai simpan rahsia? Semua benda dia luahkan sebagai hujan.",
  "Kenapa roti pergi sekolah? Nak jadi lebih berisi.",
  "Kenapa kipas popular? Semua orang suka dia bila panas.",
  "Kenapa lampu selalu jujur? Dia terang-terangan.",
  "Kenapa kasut tak pernah sesat? Dia ikut langkah.",
  "Kenapa nasi lemak tenang? Sebab hidupnya cukup lengkap.",
  "Kenapa sudu tak boleh menyimpan rahsia? Mulutnya selalu terbuka.",
  "Kenapa pintu pandai berkawan? Dia selalu terbuka.",
  "Kenapa pembaris disiplin? Dia tahu batas.",
  "Kenapa cermin tak menipu? Dia pantulkan keadaan sebenar.",
  "Kenapa bulan tak buat kerja lebih masa? Dia cuma kerja syif malam.",
  "Kenapa kipas tak pandai berlari? Dia cuma berpusing di tempat sama.",
  "Kenapa ais tak suka drama? Dia cepat cair.",
  "Kenapa telur tak suka bergaduh? Takut retak hubungan.",
  "Kenapa pokok pandai matematik? Banyak akar.",
  "Kenapa buku sejarah penat? Banyak kenangan.",
  "Kenapa beg sekolah kuat? Dia tanggung banyak perkara.",
  "Kenapa pemadam selalu membantu? Dia suka betulkan kesilapan.",
  "Kenapa marker terkenal? Sebab dia meninggalkan tanda.",
  "Kenapa kerusi tak bercakap? Dia lebih suka duduk diam.",
  "Kenapa meja tak pernah panik? Dia sentiasa stabil.",
  "Kenapa lif pandai naik pangkat? Kerjanya memang naik turun.",
  "Kenapa bas tak pernah bersendirian? Sentiasa ada penumpang.",
  "Kenapa lampu isyarat tegas? Dia tahu bila perlu berhenti.",
  "Kenapa peta tak keliru? Dia ada hala tuju.",
  "Kenapa kasut sukan rajin? Selalu bergerak ke hadapan.",
  "Kenapa payung baik hati? Dia melindungi orang ketika susah.",
  "Kenapa hujan tak datang awal? Dia tunggu awan beri lampu hijau.",
  "Kenapa ikan tak guna telefon? Takut kena phishing.",
  "Kenapa kucing suka komputer? Sebab ada mouse.",
  "Kenapa ayam lintas jalan? Nak pergi ke seberang, klasik betul.",
  "Kenapa itik tak pandai berahsia? Semua benda quack-quack.",
  "Kenapa lebah rajin? Dia sentiasa busy.",
  "Kenapa kura-kura tak tergesa-gesa? Dia ikut pace sendiri.",
  "Kenapa zirafah nampak jauh? Perspektif dia tinggi.",
  "Kenapa panda suka rehat? Dia memang pakar bertenang.",
  "Kenapa sotong pandai multitasking? Banyak tangan, banyak kerja.",
  "Kenapa gunung tak bergosip? Dia simpan semuanya dalam batu.",
  "Kenapa laut luas? Sebab dia tak suka berkira.",
  "Kenapa sungai tak berhenti? Dia ada banyak aliran.",
  "Kenapa basikal jatuh? Sebab dia dua-tayar-ed.",
  "Kenapa kereta suka muzik? Ada stereo.",
  "Kenapa motosikal tak suka rahsia? Ekzosnya kuat.",
  "Kenapa kapal terbang yakin? Dia sentiasa ada flight plan.",
  "Kenapa roket tak lambat? Dia suka launch awal.",
  "Kenapa saintis bawa tangga? Nak capai tahap lebih tinggi.",
  "Kenapa atom tak kesunyian? Dia ada electron.",
  "Kenapa proton positif? Memang personalitinya begitu.",
  "Kenapa neutron neutral? Dia tak mahu masuk campur.",
  "Kenapa magnet popular? Semua orang tertarik kepadanya.",
  "Kenapa graviti serius? Dia tak suka benda melayang.",
  "Kenapa bulan tak bayar sewa? Dia tinggal di orbit.",
  "Kenapa bintang rajin? Setiap malam dia muncul bekerja.",
  "Kenapa matahari tak main sorok-sorok? Semua orang boleh nampak.",
  "Kenapa pelangi ceria? Banyak warna dalam hidupnya.",
  "Kenapa kalkulus susah move on? Masih mencari limit.",
  "Kenapa integral suka berkawan? Dia suka mengumpulkan semuanya.",
  "Kenapa graf yakin? Dia tahu arah trend.",
  "Kenapa pecahan tak lengkap? Sebab belum dipermudahkan.",
  "Kenapa nombor 8 tenang? Dia sudah seimbang.",
  "Kenapa sifar penting? Jangan pandang rendah pada dia.",
  "Kenapa nombor 1 yakin? Dia percaya pada diri sendiri.",
  "Kenapa segi tiga stabil? Ada tiga point sokongan.",
  "Kenapa bulatan tak ada sudut? Dia tak suka konflik tajam.",
  "Kenapa segi empat kemas? Semua sudut tersusun.",
  "Kenapa fizik suka teka-teki? Semua ada sebab dan kesan.",
  "Kenapa kimia romantik? Mereka suka bonding.",
  "Kenapa biologi suka cerita? Banyak cell plot twist.",
  "Kenapa jurutera bawa pensel? Untuk melakar masa depan.",
  "Kenapa welding perlukan fokus? Sambungan mesti tepat.",
  "Kenapa skru setia? Dia sentiasa memegang janji.",
  "Kenapa span pandai mendengar? Dia menyerap cerita.",
  "Kenapa sabun bersih hati? Dia suka hilangkan masalah.",
  "Kenapa cawan tak stress? Dia tahu cara mengosongkan fikiran.",
  "Kenapa sudut 90 darjah tenang? Hidupnya right angle.",
  "Kenapa komputer tak tidur? Banyak proses berjalan.",
  "Kenapa bateri penat? Tenaganya semakin low.",
  "Kenapa pengecas disukai? Dia selalu memberi tenaga.",
  "Kenapa aplikasi rajin? Sentiasa ada update.",
  "Kenapa kod programmer tersenyum? Akhirnya tiada bug.",
  "Kenapa robot sopan? Dia ikut program.",
  "Kenapa AI tak ponteng? Dia sentiasa online.",
  "Kenapa butang NO tak berhenti? Sebab cerita belum sampai 100!",
  "Ini lawak ke-100! Tahniah, anda berjaya menguji kesabaran butang. 🏆"
]

  return (
    <div className="app" data-symbol={votifySymbol?.code || undefined} style={votifySymbol ? { "--symbol-color": votifySymbol.color, "--symbol-light": votifySymbol.light } : undefined}>
      <header className="site-header">
        <div className="brand">
          <div className="logo"><img src="/votify-logo.svg" alt="Votify logo" /></div>
          <div><h1>Votify</h1><p>VOTE • SUPPORT • CELEBRATE</p></div>
        </div>
        {user && !isAdmin && votifySymbol && (
          <div className="votify-symbol-badge" aria-label={`Your assigned Votify symbol: ${votifySymbol.name}`}>
            <span className="votify-symbol-icon" aria-hidden="true">{votifySymbol.shape}</span>
            <span><small>YOUR VOTIFY THEME</small><strong>{votifySymbol.name}</strong></span>
          </div>
        )}
        <nav className="top-nav" aria-label="Main navigation">
          <button className={tab === 'home' ? 'active' : ''} onClick={() => setTab('home')}><span>⌂</span> Home</button>
          <button className={tab === 'vote' ? 'active' : ''} onClick={() => setTab('vote')}><Trophy size={18} /> Competition</button>
          <button className={tab === 'results' ? 'active' : ''} onClick={() => setTab('results')}><BarChart3 size={18} /> Results</button>
          <button className={tab === 'live-draw' ? 'active' : ''} onClick={() => setTab('live-draw')}><span>🔴</span> Live Draw</button>
          <button className={tab === 'about' ? 'active' : ''} onClick={() => setTab('about')}><span>ⓘ</span> About</button>
        </nav>

      </header>

      <main>
        {tab === 'home' && (
          <div className="home-landing">
            <section className="votify-hero">
              <div className="hero-copy">
                <div className="hero-kicker"><i></i> ONE PLATFORM • EVERY COMPETITION</div>
                <div className="hero-brand-lockup">
                  <img src="/votify-logo.svg" alt="" />
                  <span>Votify</span>
                </div>
                <h2><span>Vote.</span> Support. <span>Celebrate!</span></h2>
                <p className="hero-description">Every competition gets its own voting arena.<br className="desktop-break" /> Choose your event. Make your vote count.</p>
                <button className="hero-vote-button" onClick={() => setTab('choose')}>Vote Now <span>➜</span></button>
              </div>
              <div className="hero-stage-art" aria-hidden="true">
                <div className="stage-spark spark-a">✦</div>
                <div className="stage-spark spark-b">✦</div>
                <div className="music-note note-a">♫</div>
                <div className="music-note note-b">♪</div>
                <div className="mic-art">🎤</div>
                <div className="clapper-art">🎬</div>
                <div className="trophy-art">🏆</div>
                <div className="stage-platform platform-one"></div>
                <div className="stage-platform platform-two"></div>
                <div className="stage-platform platform-three"></div>
                <div className="support-plaque">Show Your Support!</div>
              </div>
            </section>

            <section className="votify-symbol-line" aria-label="Five Votify symbol identities">
              <div className="symbol-line-heading"><span>THE VOTIFY FIVE</span><small>ONE PLATFORM • FIVE IDENTITIES</small></div>
              <div className="symbol-line-grid">
                {VOTIFY_SYMBOLS.map(symbol => (
                  <div className="symbol-line-item" key={symbol.code} data-symbol-code={symbol.code} style={{ '--symbol-color': symbol.color, '--symbol-light': symbol.light }}>
                    <span className="symbol-line-shape" aria-hidden="true">{symbol.shape}</span>
                    <strong>{symbol.name}</strong>
                  </div>
                ))}
              </div>
            </section>

            <section className="feature-grid" aria-label="Votify features">
              <article className="feature-card">
                <div className="feature-icon lightning">ϟ</div>
                <div><h3>Easy Voting</h3><p>Vote with just<br />one click!</p></div>
              </article>
              <article className="feature-card">
                <div className="feature-icon secure">✓</div>
                <div><h3>Fair &amp; Secure</h3><p>1 device = 1 vote</p></div>
              </article>
              <article className="feature-card">
                <div className="feature-icon live-results">▥</div>
                <div><h3>Live Results</h3><p>Watch the results<br />in real-time!</p></div>
              </article>
              <article className="feature-card">
                <div className="feature-icon favourite">🏆</div>
                <div><h3>Support Your<br />Favourite Talent!</h3></div>
              </article>
              <article className="feature-card competition-isolation-feature">
                <div className="feature-icon">◎</div>
                <div><h3>Separate Events</h3><p>Each competition has its own voters and Lucky Draw.</p></div>
              </article>
            </section>
            <div className="home-tagline"><span></span> Votify — Because Talent Deserves Your Voice! <span></span></div>
            <div className="home-wave" aria-hidden="true"><i></i><b></b></div>
          </div>
        )}

        {message && <div className="toast" role="status">{message}</div>}

        {competitions.length > 0 && tab !== 'home' && tab !== 'about' && tab !== 'choose' && tab !== 'live-draw' && (
          <section className="panel competition-picker">
            <label htmlFor="competition-select">SELECT COMPETITION</label>
            <select id="competition-select" value={selected}
              disabled={luckyDrawing || !!luckyPendingResult}
              onChange={e => setSelected(e.target.value)}>
              {competitions.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            {isAdmin && competition && (
              <button className="edit-next-to-name" onClick={() => { setTab('admin'); setShowAdminLogin(true) }}>
                <Pencil size={13} /> EDIT COMPETITION
              </button>
            )}
          </section>
        )}





        {tab === 'choose' && (
          <section className="panel choose-competition-panel">
            <h2><Trophy /> Choose Competition</h2>
            <p>Select the competition you want to vote in.</p>
            {competitions.length === 0 ? (
              <p>No competitions are available yet.</p>
            ) : (
              <div className="choose-competition-list">
                {competitions.map(c => (
                  <button key={c.id}
                    className={selected === c.id ? 'choose-competition-card selected' : 'choose-competition-card'}
                    onClick={() => setSelected(c.id)}>
                    <span className="choose-card-trophy">🏆</span>
                    <span className="choose-card-text">
                      <strong>{c.name}</strong>
                      <small>{c.status === 'open' ? 'Voting is open' : 'Voting is not open'}</small>
                    </span>
                    <span className="choose-card-check">{selected === c.id ? '✓' : '›'}</span>
                  </button>
                ))}
              </div>
            )}
            <button className="primary continue-vote-button" disabled={!selected || competitions.length === 0}
              onClick={() => setTab('vote')}>Continue to Vote <span>→</span></button>
          </section>
        )}

        {tab === 'vote' && (
          <section className="panel">
            <div className="competition-context-banner">
              <span className="context-icon">🏁</span>
              <div><small>YOU ARE VOTING IN</small><strong>{competition?.name || 'No competition selected'}</strong><span>Undian ini hanya dikira untuk pertandingan ini.</span></div>
              <span className={competition?.status === 'open' ? 'context-status is-open' : 'context-status'}>{competition?.status === 'open' ? 'LIVE' : 'CLOSED'}</span>
            </div>
            <h2><Vote /> Choose Your Favourite</h2>
            {!competition && <p>Create a competition first.</p>}
            {competition && competition.status !== 'open' && <p className="closed-note">Voting is currently not open.</p>}

            {user && !isAdmin && (
              <div className="voter-session">
                <p>Sesi pengundi aktif pada peranti ini. Anda tidak perlu log masuk Google atau e-mel.</p>
              </div>
            )}

            {user && !isAdmin && voterProfileSaved && (
              <div className="voter-name-card">
                <p className="voter-name-saved"><CheckCircle size={16} /> Nama pengundi: <strong>{voterFullName}</strong></p>
              </div>
            )}

            {voteReceipt && (
              <div className="vote-success-combined">
              <div className="thankyou vote-success-card" role="status" aria-live="polite">
                <div className="vote-success-icon"><CheckCircle size={30} /></div>
                <div className="vote-success-copy">
                  <span className="vote-success-kicker">VOTIFY • VOTE CONFIRMED</span>
                  <h3>Thank you for your support!</h3>
                  <p>Your vote has been securely recorded for <strong>{competition?.name}</strong>.</p>
                  <div className="vote-lock-note"><Lock size={14} /> This device has used its vote for this competition.</div>
                </div>
              </div>
              <div className="vote-again-panel">
                <div className="vote-again-copy">
                  <strong>Already voted? 😄</strong>
                  <span>{voteAgainStep === 0
                    ? 'You can only vote once in this competition — but you can still have a little fun.'
                    : voteAgainStep <= voteAgainJokes.length
                      ? voteAgainJokes[voteAgainStep - 1]
                      : extendedVoteJokes[Math.min(voteAgainStep - voteAgainJokes.length - 1, extendedVoteJokes.length - 1)]}</span>
                </div>
                <button type="button" className="vote-again" onClick={handleVoteAgain}>
                  {voteAgainStep === 12 ? 'CLICK HERE' : voteAgainStep > 12 ? 'NEXT JOKE 😆' : voteAgainStep === 0 ? 'VOTE AGAIN?' : 'TRY AGAIN 😆'}
                </button>
              </div>
              </div>
            )}

            {participants.map((p, index) => (
              <div className="participant" key={p.id}>
                {p.image_url ? (
                  <button className="participant-photo-button" type="button" onClick={() => setEnlargedPhoto({ url: getDisplayImageUrl(p.image_url), name: p.name })} aria-label={`View ${p.name}'s photo`}>
                    <img src={getDisplayImageUrl(p.image_url)} alt={p.name} />
                    <span>VIEW</span>
                  </button>
                ) : <div className="avatar">{p.name.charAt(0).toUpperCase()}</div>}
                <div className="person"><strong>{p.name}</strong><small>CONTESTANT #{index + 1}</small></div>
                <button className="primary vote-button"
                  disabled={loading || competition?.status !== 'open' || !user || !voterProfileSaved || hasVoted}
                  onClick={() => requestVote(p.id)}>{loading ? 'PLEASE WAIT…' : 'VOTE'}</button>
              </div>
            ))}
          </section>
        )}

        {tab === 'results' && (isAdmin || publication?.show_results || publication?.show_video) && (
          <section className="panel">
            <div className="competition-context-banner">
              <span className="context-icon">📊</span>
              <div><small>OFFICIAL RESULTS FOR</small><strong>{competition?.name || 'No competition selected'}</strong><span>Keputusan ini tidak digabungkan dengan pertandingan lain.</span></div>
            </div>
            <h2><Trophy /> Final Results</h2>
            <p>{isAdmin ? 'Private organizer view. You control when these results are released to the public.' : 'Official results published by the organizer.'}</p>
            {(isAdmin || publication?.show_results) ? (
              (isAdmin
                ? [...participants].sort((a, b) => (totals[b.id] || 0) - (totals[a.id] || 0)).map(p => ({ id: p.id, name: p.name, total_votes: totals[p.id] || 0 }))
                : publicResults.map(p => ({ id: p.participant_id, name: p.participant_name, total_votes: Number(p.total_votes || 0) }))
              ).map((p, index) => (
                <div className="result" key={p.id}>
                  <strong>#{index + 1} {p.name}</strong><span>{p.total_votes} votes</span>
                </div>
              ))
            ) : <p className="publication-inline-note">The organizer has not published the official vote totals yet.</p>}
            {isAdmin && <button className="primary" onClick={loadData}><RefreshCw size={14} /> REFRESH</button>}
            {!isAdmin && publication?.show_video && publication?.video_url && (
              <div className="published-timeline-video">
                <div><strong>OFFICIAL VOTING TIMELINE</strong><span>Video published by the organizer</span></div>
                <video src={publication.video_url} controls playsInline preload="metadata" />
                <a href={publication.video_url} target="_blank" rel="noreferrer">OPEN / DOWNLOAD VIDEO</a>
              </div>
            )}
            {isAdmin && publication?.show_video && publication?.video_url && (
              <div className="published-timeline-video">
                <div><strong>PUBLIC VIDEO PREVIEW</strong><span>This video is currently visible to users</span></div>
                <video src={publication.video_url} controls playsInline preload="metadata" />
              </div>
            )}
            {isAdmin && competition?.status === 'closed' && (
              <div className="timeline-export">
                <h3>Vote Timeline Video</h3>
                <p>Create a thriller-style replay with a staged last-minute comeback, suspense audio, participant photos and an official Top 3 finale. The comeback changes the visual order only; the final vote totals remain accurate.</p>
                <label htmlFor="timeline-duration">VIDEO DURATION</label>
                <select id="timeline-duration" value={timelineDuration}
                  onChange={e => setTimelineDuration(Number(e.target.value))} disabled={timelineBusy}>
                  <option value="30">30 seconds</option>
                  <option value="60">1 minute</option>
                  <option value="90">1 minute 30 seconds</option>
                  <option value="120">2 minutes</option>
                  <option value="180">3 minutes (maximum)</option>
                </select>
                <button className="primary form-button" onClick={generateVoteTimelineVideo} disabled={timelineBusy}>
                  {timelineBusy ? 'GENERATING VIDEO ' + timelineProgress + '%' : 'GENERATE TIMELINE VIDEO'}
                </button>
                {timelineBusy && <div className="timeline-progress"><span style={{ width: timelineProgress + '%' }} /></div>}
                {timelineVideoUrl && (
                  <div className="timeline-preview">
                    <video src={timelineVideoUrl} controls playsInline />
                    <a href={timelineVideoUrl} download="Votify-Talent-Show-Timeline">DOWNLOAD VIDEO AGAIN</a>
                    <small>Format: MP4 when supported by your browser (otherwise WebM) · 16:9 · Up to 3 minutes</small>
                  </div>
                )}
                <small className="upload-hint">Available to the organizer after voting closes. Use an updated Chrome browser to generate and save the video.</small>
              </div>
            )}
          </section>
        )}

        {tab === 'results' && !isAdmin && !publication?.show_results && !publication?.show_video && (
          <section className="panel publication-locked">
            <div className="publication-locked-icon"><Lock size={28} /></div>
            <h2>Results Not Published Yet</h2>
            <p>The organizer has not released the official results or timeline video for this competition.</p>
          </section>
        )}

        {tab === 'live-draw' && (
          <section className="panel public-live-draw">
            <div className="public-live-head">
              <span className="public-live-pill"><i></i> LIVE BROADCAST</span>
              <h2>🎁 LIVE LUCKY DRAW</h2>
              <p>Tonton pengumuman cabutan bertuah Votify secara langsung.</p>
            </div>
            <label htmlFor="live-competition-select">PILIH PERTANDINGAN</label>
            <select id="live-competition-select" value={liveCompetitionId} onChange={e => setLiveCompetitionId(e.target.value)}>
              <option value="">Pilih pertandingan</option>
              {competitions.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <div className="public-live-status">{liveConnection || 'Pilih pertandingan untuk menyertai siaran.'}</div>
            {liveLoading ? <div className="public-live-empty">Sedang menyambung ke siaran...</div> : !liveDraw && liveCountdown === null ? (
              <div className="public-live-empty"><div>🎟️</div><h3>MENUNGGU CABUTAN</h3><p>Apabila organizer memulakan Lucky Draw, countdown dan keputusan akan muncul di sini secara automatik. Biarkan halaman ini terbuka.</p></div>
            ) : null}
            {liveCountdown !== null && (
              <div className="lucky-countdown-stage public-countdown" role="status" aria-live="assertive">
                <div className="lucky-stage-beam"></div><span className="lucky-stage-kicker">VOTIFY • LIVE BROADCAST</span>
                <div className="lucky-count-number" key={liveCountdown}>{liveCountdown === 0 ? 'REVEAL' : liveCountdown}</div>
                <h4>{liveCountdown === 0 ? 'PEMENANG DISAHKAN!' : 'SEDANG MEMILIH PEMENANG'}</h4>
                <p>{liveCompetition?.name || 'Votify'} • Cabutan bertuah</p>
                <div className="lucky-stage-pulse"><i></i><i></i><i></i></div>
              </div>
            )}
            {liveDraw && liveCountdown === null && (
              <div className="public-race-reveal">
                <div className="public-race-video-frame" ref={liveBroadcastRef}>
                  <button type="button" className="public-race-fullscreen" onClick={toggleLiveBroadcastFullscreen} aria-label="Paparkan siaran skrin penuh">
                    ⛶ <span>FULL SCREEN</span>
                  </button>
                  <video
                    key={liveDraw.id}
                    className="public-race-video"
                    src={VOTIFY_SYMBOL_VIDEO_URLS[liveDraw.winners?.[0]?.symbol_code] || DEFAULT_LUCKY_VIDEO_URL}
                    autoPlay
                    controls
                    playsInline
                    preload="auto"
                    aria-label="Video cabutan bertuah dengan audio"
                    onTimeUpdate={e => {
                      const duration = e.currentTarget.duration
                      if (Number.isFinite(duration) && duration > 0 && e.currentTarget.currentTime >= Math.min(9, duration - 0.2)) {
                        setLiveVideoReveal(true)
                      }
                    }}
                    onEnded={() => setLiveVideoReveal(true)}
                    onError={() => {
                      setLiveVideoError(true)
                      setLiveVideoReveal(true)
                    }}
                  />
                  {liveVideoError && (
                    <div className="public-race-video-error">
                      <strong>VIDEO TIDAK DAPAT DIMUATKAN</strong>
                      <span>Keputusan cabutan tetap dipaparkan di atas.</span>
                    </div>
                  )}
                  {liveVideoReveal && (
                    <div className="public-race-winner-overlay" aria-live="polite" data-symbol={liveDraw.winners?.[0]?.symbol_code || 'orange-hexagon'}>
                      <span>🏁 LUCKY DRAW WINNER</span>
                      {(liveDraw.winners || []).map(w => {
                        const symbol = VOTIFY_SYMBOLS.find(item => item.code === w.symbol_code) || VOTIFY_SYMBOLS[4]
                        return <strong key={w.winner_order}><i aria-hidden="true">{symbol.shape}</i> {w.display_label}</strong>
                      })}
                    </div>
                  )}
                </div>
                <div className="public-race-caption">
                  <strong>{liveDraw.prize_label}</strong>
                  <span>{liveDraw.competition_name}</span>
                  <small>Nama pemenang muncul apabila video sampai ke garisan penamat. Frame terakhir video kekal sebagai latar keputusan.</small>
                </div>
                <p className="public-live-privacy">Nama pemenang dipaparkan kepada semua penonton. E-mel dan maklumat akaun dirahsiakan.</p>
              </div>
            )}
          </section>
        )}

        {tab === 'about' && (
          <section className="panel about-panel">
            <h2><Star /> About Votify</h2>
            <p>Votify is a talent show voting platform created to help audiences support their favourite performers.</p>
            <p className="status-line">VOTE • SUPPORT • CELEBRATE</p>
            <button className="primary" onClick={() => setTab('vote')}>EXPLORE COMPETITION <span>→</span></button>
          </section>
        )}

        {tab === 'admin' && (
          <section className="panel">
            <h2><Lock /> Admin Panel</h2>
            {!isAdmin && showAdminLogin && (
              <div className="email-login">
                <p>Organizer access is restricted to the approved Google admin account. Pengundi biasa tidak perlu log masuk Google.</p>
                <button className="primary form-button" disabled={loading} onClick={signInWithGoogle}>
                  {loading ? 'CONNECTING...' : 'SIGN IN WITH GOOGLE'}
                </button>
              </div>
            )}
            {!user && !showAdminLogin && <p>Organizer access only.</p>}
            {user && !isAdmin && !showAdminLogin && <p>Organizer access only. Tekan butang Organizer Login untuk akses admin.</p>}
            {user && isAdmin && (
              <>
                <p className="admin-email">Logged in as: {user.email}</p>
                <button className="secondary" onClick={logout}><LogOut size={14} /> LOGOUT</button>
                <div className="admin-section-switch" role="tablist" aria-label="Admin sections">
                  <button type="button" className={adminSection === 'management' ? 'active' : ''} onClick={() => setAdminSection('management')}>⚙️ COMPETITION MANAGEMENT</button>
                  <button type="button" className={adminSection === 'publication' ? 'active' : ''} onClick={() => setAdminSection('publication')}>📣 PUBLICATION CONTROL</button>
                  <button type="button" className={adminSection === 'lucky' ? 'active' : ''} onClick={() => { setAdminSection('lucky'); refreshLuckyDrawOverview() }}>🎁 LUCKY DRAW</button>
                </div>

                {adminSection === 'management' && competition && (
                  <div className="edit-competition">
                    <div className="edit-title"><Pencil size={16} /><strong>EDIT SELECTED COMPETITION</strong></div>
                    <form onSubmit={renameCompetition} className="inline-edit">
                      <input aria-label="Competition name" value={editedCompetitionName}
                        onChange={e => setEditedCompetitionName(e.target.value)} required />
                      <button className="primary" type="submit">SAVE NAME</button>
                    </form>
                  </div>
                )}

                {adminSection === 'management' && <>
                <h3>Create Competition</h3>
                <form onSubmit={createCompetition}>
                  <input placeholder="Competition name" value={newCompetition}
                    onChange={e => setNewCompetition(e.target.value)} required />
                  <button className="primary form-button"><Plus size={14} /> CREATE COMPETITION</button>
                </form>
                </>}

                {competition && (
                  <>
                    {adminSection === 'management' && <>
                    <h3>Competition Management</h3>
                    <p className="status-line">CURRENT STATUS: <strong>{competition.status?.toUpperCase()}</strong></p>
                    <div className="admin-actions">
                      {competition.status === 'open' ? (
                        <button className="secondary" disabled={loading} onClick={() => changeStatus('closed')}>
                          <XCircle size={14} /> {loading ? 'UPDATING...' : 'CLOSE VOTING'}
                        </button>
                      ) : (
                        <button className="primary" disabled={loading} onClick={() => changeStatus('open')}>
                          <CheckCircle size={14} /> {loading ? 'UPDATING...' : competition.status === 'closed' ? 'REOPEN VOTING' : 'OPEN VOTING'}
                        </button>
                      )}
                      <button className="danger" disabled={loading} onClick={deleteCompetition}><Trash2 size={14} /> DELETE COMPETITION</button>
                    </div>

                    <h3>Participants in this Competition ({participants.length})</h3>
                    {participants.length === 0 && <p>No participants added yet.</p>}
                    <div className="admin-participants">
                      {participants.map((p, i) => (
                        <div className="admin-person participant-admin-card" key={p.id}>
                          {p.image_url ? <img src={getDisplayImageUrl(p.image_url)} alt="" /> : <div className="avatar">{p.name.charAt(0).toUpperCase()}</div>}
                          <div className="participant-admin-info">
                            <strong>#{i + 1} {p.name}</strong>
                            <small>{p.image_url ? 'Image added' : 'No image'}</small>
                            <div className="participant-admin-actions">
                              <button type="button" className="secondary" onClick={() => editingParticipantId === p.id ? cancelEditingParticipant() : startEditingParticipant(p)}>
                                <Pencil size={13} /> {editingParticipantId === p.id ? 'CANCEL' : 'EDIT'}
                              </button>
                              <button type="button" className="danger" disabled={loading} onClick={() => removeParticipant(p)}>
                                <Trash2 size={13} /> REMOVE
                              </button>
                            </div>
                          </div>
                          {editingParticipantId === p.id && (
                            <form className="participant-edit-form" onSubmit={e => saveParticipantChanges(e, p)}>
                              <label htmlFor={`edit-participant-name-${p.id}`}>PARTICIPANT NAME</label>
                              <input id={`edit-participant-name-${p.id}`} value={editingParticipantName}
                                onChange={e => setEditingParticipantName(e.target.value)} required />
                              <label htmlFor={`edit-participant-file-${p.id}`}>REPLACE PHOTO FROM GALLERY</label>
                              <input id={`edit-participant-file-${p.id}`} type="file" accept="image/jpeg,image/png,image/webp"
                                onChange={e => { setEditingParticipantImageFile(e.target.files?.[0] || null); setEditingParticipantImageUrl(''); setEditingParticipantRemoveImage(false) }} />
                              <small className="upload-hint">JPG, PNG or WEBP, maximum 5 MB. Leave unchanged to keep the current photo.</small>
                              {!editingParticipantImageFile && (
                                <input type="url" placeholder="Or enter a new public photo URL"
                                  value={editingParticipantImageUrl}
                                  onChange={e => { setEditingParticipantImageUrl(e.target.value); setEditingParticipantRemoveImage(false) }} />
                              )}
                              {p.image_url && (
                                <label className="remove-photo-option">
                                  <input type="checkbox" checked={editingParticipantRemoveImage}
                                    onChange={e => { setEditingParticipantRemoveImage(e.target.checked); if (e.target.checked) { setEditingParticipantImageFile(null); setEditingParticipantImageUrl('') } }} />
                                  Remove current photo
                                </label>
                              )}
                              <button className="primary form-button" disabled={loading}>
                                <CheckCircle size={13} /> {loading ? 'SAVING...' : 'SAVE CHANGES'}
                              </button>
                            </form>
                          )}
                        </div>
                      ))}
                    </div>

                    <h3>Add Participant</h3>
                    <form onSubmit={addParticipant}>
                      <input placeholder="Participant name" value={newParticipant}
                        onChange={e => setNewParticipant(e.target.value)} required />
                      <label htmlFor="participant-image-file">UPLOAD PARTICIPANT PHOTO</label>
                      <input id="participant-image-file" type="file" accept="image/jpeg,image/png,image/webp"
                        onChange={e => { setParticipantImageFile(e.target.files?.[0] || null); setImageUrl(''); setImagePreviewError(false) }} />
                      <small className="upload-hint">Choose JPG, PNG or WEBP. Maximum 5 MB. You can upload directly from your phone gallery.</small>
                      {!participantImageFile && <input type="url" placeholder="Or paste a public image URL (optional)" value={imageUrl}
                        onChange={e => { setImageUrl(e.target.value); setImagePreviewError(false) }} />}
                      {(imagePreviewUrl || (imageUrl.trim() && !imagePreviewError)) && (
                        <div className="image-preview">
                          <img src={imagePreviewUrl || getDisplayImageUrl(imageUrl)} alt="Participant image preview"
                            onError={() => setImagePreviewError(true)} />
                          <small>IMAGE PREVIEW — this is how voters will see the photo</small>
                        </div>
                      )}
                      {imagePreviewError && <p className="image-error">Image could not be loaded. Please choose another image or check the public URL.</p>}
                      <button className="primary form-button" disabled={loading}><Plus size={14} /> {loading ? 'UPLOADING...' : 'ADD PARTICIPANT'}</button>
                    </form>

                    </>}
                    {adminSection === 'publication' && <section className="publication-control-panel" aria-labelledby="publication-control-title">
                      <div className="publication-control-heading">
                        <div className="publication-control-icon"><BarChart3 size={22} /></div>
                        <div><h3 id="publication-control-title">Publication Control</h3><p>Choose what visitors can see for this competition</p></div>
                      </div>
                      <div className="publication-competition-label">
                        <small>SELECTED COMPETITION</small><strong>{competition.name}</strong>
                      </div>
                      <div className="publication-control-card">
                        <div className="publication-control-copy">
                          <strong>Official Competition Results</strong>
                          <span>Allow visitors to view the final vote totals and participant ranking.</span>
                          <small className={publication?.show_results ? 'publication-state is-published' : 'publication-state'}>{publication?.show_results ? '● PUBLISHED TO USERS' : '○ HIDDEN FROM USERS'}</small>
                        </div>
                        <button type="button" className={publication?.show_results ? 'publication-toggle is-on' : 'publication-toggle'} disabled={loading} onClick={() => savePublicationSettings({ show_results: !publication?.show_results })}>
                          {publication?.show_results ? 'UNPUBLISH RESULTS' : 'PUBLISH RESULTS'}
                        </button>
                      </div>
                      <div className="publication-control-card">
                        <div className="publication-control-copy">
                          <strong>Generated Timeline Video</strong>
                          <span>{publication?.video_url ? 'A saved video is ready. You can publish or hide it at any time.' : 'Generate a Vote Timeline Video in the Results tab first. It will be saved here automatically.'}</span>
                          <small className={publication?.show_video && publication?.video_url ? 'publication-state is-published' : 'publication-state'}>{publication?.show_video && publication?.video_url ? '● PUBLISHED TO USERS' : publication?.video_url ? '○ SAVED — NOT PUBLISHED' : '○ NO VIDEO SAVED YET'}</small>
                        </div>
                        <button type="button" className={publication?.show_video ? 'publication-toggle is-on' : 'publication-toggle'} disabled={loading || !publication?.video_url} onClick={() => savePublicationSettings({ show_video: !publication?.show_video })}>
                          {publication?.show_video ? 'HIDE VIDEO' : 'PUBLISH VIDEO'}
                        </button>
                      </div>
                      {publication?.video_url && (
                        <div className="publication-video-preview">
                          <video src={publication.video_url} controls playsInline preload="metadata" />
                          <a href={publication.video_url} target="_blank" rel="noreferrer">OPEN SAVED VIDEO</a>
                        </div>
                      )}
                      <p className="publication-control-note"><Lock size={14} /> Only approved admins can change publication settings. Users can only view content you publish. Unpublishing never deletes the saved video or vote records.</p>
                    </section>}
                    {adminSection === 'lucky' && <section className="lucky-draw-panel" aria-labelledby="lucky-draw-title">
                      <div className="lucky-draw-heading">
                        <div className="lucky-draw-icon">🎁</div>
                        <div><h3 id="lucky-draw-title">Votify Lucky Draw</h3><p>Cabutan hanya untuk pengundi unik pertandingan ini.</p></div>
                      </div>
                      <div className="lucky-competition-lock"><span>🔒 CABUTAN KHAS UNTUK</span><strong>{competition?.name || 'Tiada pertandingan dipilih'}</strong><small>Pengundi daripada pertandingan lain tidak akan dimasukkan.</small></div>
                      <div className="lucky-draw-stats">
                        <div><strong>{luckyOverview?.eligible_count ?? '—'}</strong><small>Pengundi layak</small></div>
                        <div><strong>{luckyOverview?.previous_winner_count ?? 0}</strong><small>Pemenang terdahulu</small></div>
                        <div><strong>{luckyOverview?.anonymous_voter_count ?? '—'}</strong><small>Rekod lama tanpa akaun</small></div>
                        <div><strong>{luckyOverview?.missing_name_count ?? '—'}</strong><small>Akaun tanpa nama penuh</small></div>
                      </div>
                      <p className="lucky-draw-note">Setiap pengundi hanya boleh menang sekali bagi pertandingan ini. Cabutan dibuat secara rawak di server. Nama penuh pemenang hanya dipaparkan kepada organizer, bukan kepada umum.</p>
                      {((luckyOverview?.anonymous_voter_count || 0) > 0 || (luckyOverview?.missing_name_count || 0) > 0) && <p className="lucky-draw-warning">Perhatian: terdapat undian lama yang belum mempunyai nama penuh. Pengundi ini masih boleh terpilih, tetapi sistem hanya boleh memaparkan kod pengundi atau e-mel bertopeng. Pengundi berakaun boleh log masuk dan melengkapkan nama sebelum cabutan.</p>}
                      <form className="lucky-draw-form" onSubmit={runLuckyDraw}>
                        <label htmlFor="lucky-prize">NAMA HADIAH / CABUTAN</label>
                        <input id="lucky-prize" maxLength={100} placeholder="Contoh: Hadiah Utama" value={luckyPrize} onChange={e => setLuckyPrize(e.target.value)} required />
                        <label htmlFor="lucky-winner-count">BILANGAN PEMENANG</label>
                        <input id="lucky-winner-count" type="number" min="1" max="100" step="1" value={luckyWinnerCount} onChange={e => setLuckyWinnerCount(e.target.value)} required />
                        <button className="primary form-button" type="submit" disabled={luckyDrawing || !selected || !(luckyOverview?.eligible_count > 0)}>{luckyDrawing ? 'SEDANG MEMBUAT CABUTAN...' : '🎉 START LUCKY DRAW'}</button>
                      </form>
                      {luckyDrawing && (
                        <div className="lucky-countdown-stage public-race-reveal" role="status" aria-live="assertive">
                          <span className="lucky-stage-kicker">VOTIFY • GRAND LUCKY DRAW</span>
                          <div className="public-race-video-frame">
                            {!luckyVideoError ? (
                              <video
                                className="public-race-video"
                                src={luckyVideoSource}
                                autoPlay
                                controls
                                playsInline
                                preload="auto"
                                onTimeUpdate={e => {
                                  const duration = e.currentTarget.duration
                                  const revealAt = Number.isFinite(duration) && duration > 0 ? Math.min(9, duration - 0.2) : 9
                                  if (e.currentTarget.currentTime >= revealAt && luckyPendingResult && !luckyVideoReveal) {
                                    setLuckyVideoReveal(true)
                                    setLuckyResult(luckyPendingResult)
                                    setLuckyPendingResult(null)
                                    setLuckyCountdown(null)
                                    setLuckyDrawing(false)
                                    setLuckyPrize('')
                                    refreshLuckyDrawOverview()
                                    notify('Lucky Draw completed successfully.')
                                  }
                                }}
                                onEnded={() => {
                                  if (luckyPendingResult) {
                                    setLuckyVideoReveal(true)
                                    setLuckyResult(luckyPendingResult)
                                    setLuckyPendingResult(null)
                                    setLuckyCountdown(null)
                                    setLuckyDrawing(false)
                                    setLuckyPrize('')
                                    refreshLuckyDrawOverview()
                                    notify('Lucky Draw completed successfully.')
                                  }
                                }}
                                onError={() => {
                                  setLuckyVideoError(true)
                                  if (luckyPendingResult) {
                                    setLuckyVideoReveal(true)
                                    setLuckyResult(luckyPendingResult)
                                    setLuckyPendingResult(null)
                                    setLuckyCountdown(null)
                                    setLuckyDrawing(false)
                                    setLuckyPrize('')
                                    refreshLuckyDrawOverview()
                                    notify('Video gagal dimuatkan. Keputusan Lucky Draw tetap tersedia.')
                                  }
                                }}
                              />
                            ) : (
                              <div className="public-race-video-error">
                                <strong>VIDEO TIDAK DAPAT DIMUATKAN</strong>
                                <span>Semak sambungan internet atau cuba semula. Pemenang belum dipaparkan.</span>
                              </div>
                            )}
                            {luckyVideoReveal && luckyResult && (
                              <div className="public-race-winner-overlay" aria-live="polite" data-symbol={luckyResult.winners?.[0]?.symbol_code || 'orange-hexagon'}>
                                <span>🏁 LUCKY DRAW WINNER</span>
                                {(luckyResult.winners || []).map(w => {
                                  const symbol = VOTIFY_SYMBOLS.find(item => item.code === w.symbol_code) || VOTIFY_SYMBOLS[4]
                                  return <strong key={w.winner_order}><i aria-hidden="true">{symbol.shape}</i> {w.display_label}</strong>
                                })}
                              </div>
                            )}
                          </div>
                          <p className="public-race-caption"><strong>GARISAN PENAMAT • 9 SAAT</strong><span>Nama pemenang akan muncul selepas video mencapai saat ke-9.</span></p>
                        </div>
                      )}
                      {luckyResult && (
                        <div className="lucky-winner-reveal" aria-live="polite">
                          <span className="lucky-winner-kicker">CABUTAN SELESAI</span>
                          <h4>{luckyResult.prize_label}</h4>
                          {(luckyResult.winners || []).map(w => <div className="lucky-winner-row" key={w.winner_order}><span>#{w.winner_order}</span><strong>{w.display_label}</strong><small>PEMENANG</small></div>)}
                        </div>
                      )}
                      <div className="lucky-draw-history-head"><h4>Sejarah Cabutan</h4><button type="button" className="secondary" onClick={refreshLuckyDrawOverview}>REFRESH</button></div>
                      {!luckyOverview?.draws?.length && <p className="lucky-draw-empty">Belum ada cabutan untuk pertandingan ini.</p>}
                      {(luckyOverview?.draws || []).map(draw => (
                        <div className="lucky-history-item" key={draw.id}>
                          <div><strong>{draw.prize_label}</strong><small>{new Date(draw.created_at).toLocaleString('ms-MY')} • {draw.winner_count} pemenang</small></div>
                          <div className="lucky-history-winners">{(draw.winners || []).map(w => <span key={w.winner_order}>#{w.winner_order} {w.display_label}</span>)}</div>
                        </div>
                      ))}
                    </section>}
                  </>
                )}
              </>
            )}
          </section>
        )}
      </main>
      {user && !isAdmin && voterProfileResolved && !voterProfileLoading && !voterProfileSaved && !(tab === 'admin' && showAdminLogin) && (
        <div className="voter-registration-backdrop" role="dialog" aria-modal="true" aria-labelledby="voter-registration-title">
          <section className="voter-name-card voter-registration-modal">
            <div className="voter-registration-mark">V</div>
            <span className="voter-registration-kicker">WELCOME TO VOTIFY</span>
            <h2 id="voter-registration-title">Daftar Nama Pengundi</h2>
            <p>Sebelum meneruskan, sila masukkan nama penuh anda. Nama ini akan digunakan untuk rekod undian dan pengurusan cabutan bertuah.</p>
            <form onSubmit={saveVoterProfile}>
              <div className="voter-name-reminder"><strong>PENTING:</strong> Pastikan ejaan nama tepat dan betul seperti pada MyKad. Nama yang salah mungkin menyukarkan pengesahan jika anda terpilih sebagai pemenang. Anda tidak perlu memasukkan nombor MyKad atau memuat naik gambar kad pengenalan.</div>
              <label htmlFor="voter-full-name">NAMA PENUH SEPERTI DALAM MYKAD</label>
              <input id="voter-full-name" type="text" autoComplete="name" minLength="3" maxLength="120" placeholder="Masukkan nama penuh anda" value={voterFullName} onChange={e => setVoterFullName(e.target.value)} required autoFocus />
              <label className="voter-consent"><input type="checkbox" checked={voterNameConsent} onChange={e => setVoterNameConsent(e.target.checked)} /> Saya mengesahkan nama yang dimasukkan adalah betul dan bersetuju nama ini direkodkan bersama undian serta boleh dilihat oleh admin untuk pengurusan pertandingan dan cabutan bertuah.</label>
              <button className="primary form-button" type="submit" disabled={loading || !voterNameConsent}>{loading ? 'MENYIMPAN...' : 'SIMPAN NAMA & TERUSKAN'}</button>
            </form>
            <button type="button" className="voter-organizer-link" onClick={() => { setTab('admin'); setShowAdminLogin(true) }}>Penganjur? Log masuk di sini</button>
            <small className="voter-registration-footnote">Tiada log masuk Google, e-mel atau kata laluan diperlukan untuk mengundi.</small>
          </section>
        </div>
      )}
      {pendingVoteParticipant && (
        <div className="vote-confirm-backdrop" role="presentation" onClick={() => !loading && setPendingVoteParticipant(null)}>
          <section className="vote-confirm-modal" role="dialog" aria-modal="true" aria-labelledby="vote-confirm-title" onClick={e => e.stopPropagation()}>
            <button className="vote-confirm-close" type="button" aria-label="Close confirmation" disabled={loading} onClick={() => setPendingVoteParticipant(null)}>×</button>
            <div className="vote-confirm-emblem"><Vote size={25} /></div>
            <span className="vote-confirm-kicker">FINAL CONFIRMATION</span>
            <h2 id="vote-confirm-title">Confirm your vote</h2>
            <p className="vote-confirm-intro">You are about to support this contestant:</p>
            <div className="vote-confirm-contestant">
              {pendingVoteParticipant.image_url
                ? <img src={getDisplayImageUrl(pendingVoteParticipant.image_url)} alt="" />
                : <div className="vote-confirm-avatar">{pendingVoteParticipant.name?.charAt(0)?.toUpperCase()}</div>}
              <div><strong>{pendingVoteParticipant.name}</strong><small>{competition?.name}</small></div>
            </div>
            <div className="vote-confirm-voter">
              <span>REGISTERED VOTER NAME</span>
              <strong>{voterFullName}</strong>
              <small>This name will be saved with your vote and visible to the organizer.</small>
            </div>
            <div className="vote-confirm-warning"><Lock size={16} /><span><strong>One device. One vote.</strong>Your vote cannot be changed after submission.</span></div>
            <div className="vote-confirm-actions">
              <button type="button" className="secondary" disabled={loading} onClick={() => setPendingVoteParticipant(null)}>GO BACK</button>
              <button type="button" className="primary" disabled={loading} onClick={() => castVote(pendingVoteParticipant.id)}>
                {loading ? 'SUBMITTING…' : 'CONFIRM VOTE'}
              </button>
            </div>
          </section>
        </div>
      )}
      {showMuslimPrompt && (
        <div className="photo-lightbox muslim-prompt-backdrop" role="dialog" aria-modal="true" aria-labelledby="muslim-prompt-title" onClick={() => setShowMuslimPrompt(false)}>
          <div className="muslim-prompt" onClick={e => e.stopPropagation()}>
            <div className="muslim-prompt-icon">☪</div>
            <h2 id="muslim-prompt-title">Are you a Muslim?</h2>
            <p>We have something useful to share with you.</p>
            <div className="muslim-prompt-actions">
              <button type="button" className="primary" onClick={() => { setShowMuslimPrompt(false); window.open('https://dhikrmath.pages.dev', '_blank', 'noopener,noreferrer') }}>YES</button>
              <button type="button" className="secondary" onClick={() => {
                setShowMuslimPrompt(false)
                setVoteAgainStep(13)
              }}>NO</button>
            </div>
          </div>
        </div>
      )}
      {enlargedPhoto && (
        <div className="photo-lightbox" role="dialog" aria-modal="true" aria-label={`${enlargedPhoto.name} photo`} onClick={() => setEnlargedPhoto(null)}>
          <button className="photo-lightbox-close" type="button" onClick={() => setEnlargedPhoto(null)} aria-label="Close photo">×</button>
          <div className="photo-lightbox-content" onClick={e => e.stopPropagation()}>
            <img src={enlargedPhoto.url} alt={enlargedPhoto.name} />
            <strong>{enlargedPhoto.name}</strong>
            <small>Tap outside the photo to close</small>
          </div>
        </div>
      )}
      <footer>VOTIFY <span>•</span> POWERED BY M1T1
        <button className="organizer-link" onClick={() => { setTab('admin'); setShowAdminLogin(true) }}>ORGANIZER LOGIN</button>
      </footer>
    </div>
  )
}
