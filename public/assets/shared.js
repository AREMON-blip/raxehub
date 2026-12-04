export const PK = window.RAXEHUB_CLERK_PUBLISHABLE_KEY || ''

export const APK_SEED = [
  {
    slug: 'kroma', name: 'KROMA', tagline: 'Pemutar musik lokal, tanpa akun',
    description: 'Pemutar musik buat berkas audio lokal di HP. Susun antrian sendiri, pasang sleep timer, putar offline. Gak ada akun, gak ada iklan, gak ngumpulin data.', status: 'released',
  },
  {
    slug: 'tabungku', name: 'Tabungku', tagline: 'Tabungan dengan tujuan',
    description: 'Satu tujuan, satu tabungan. Bikin target, catat setoran, sisa target kelihatan langsung di layar utama. Semua data disimpan di HP, gak ada cloud.', status: 'released',
  },
  {
    slug: 'gps-tracker', name: 'GPS Tracker', tagline: 'Catat jejak perjalanan HP',
    description: 'Lacak posisi HP otomatis: rute harian, jarak tempuh, riwayat bisa diputar ulang. Data 100% lokal, tanpa server, tanpa orang lain yang bisa lihat.', status: 'released',
  },
]

export const WEB_SEED = [
  {
    slug: 'tahun-baru-countdown', name: 'Tahun Baru Countdown', tagline: 'Hitung mundur tahun baru',
    description: 'Angka live tersinkron lewat Firebase — semua yang buka lihat hitungan yang sama persis. Dipakai buat countdown bareng grup.',
    stack: ['Next.js', 'Firebase', 'Vercel'],
    live_url: 'https://tahun-baru-countdown-eosin.vercel.app/', repo_url: '',
  },
  {
    slug: 'crypto-blog', name: 'Crypto Blog', tagline: 'Catatan tulisan crypto',
    description: 'Kumpulan analisis dan catatan teknis crypto yang gw pelajari. Bukan sinyal trading, bukan ajakan beli apa pun.',
    stack: ['Next.js 16', 'Vercel'],
    live_url: 'https://crypto-blog-ten.vercel.app/beranda', repo_url: '',
  },
]

export class ApiFailure extends Error {
  constructor(status, code, message) {
    super(message)
    this.status = status
    this.code = code
  }
}

export const esc = (value = '') =>
  String(value).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[c])

export const isReduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches
export const finePointer = () => window.matchMedia('(hover: hover) and (pointer: fine)').matches
const isLocalHost = () =>
  /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname) || location.hostname.endsWith('.localhost')

export function loadScript(src, attributes = {}) {
  return new Promise((resolve, reject) => {
    const tag = document.createElement('script')
    tag.src = src
    for (const [name, value] of Object.entries(attributes)) tag.setAttribute(name, value)
    tag.onload = resolve
    tag.onerror = () => reject(new Error(`load failed: ${src}`))
    document.head.appendChild(tag)
  })
}

export function fatal(message) {
  const main = document.getElementById('main')
  if (main) main.innerHTML = `<section class="section wrap"><div class="card"><h1 class="h2">RaxeHub</h1><p class="lead" style="margin-top:12px">${esc(message)}</p></div></section>`
}

let clerkLoad
function loadClerk() {
  if (!clerkLoad) {
    clerkLoad = (async () => {
      const clerkDomain = atob(PK.split('_')[2]).slice(0, -1)
      await Promise.all([
        loadScript(`https://${clerkDomain}/npm/@clerk/clerk-js@6/dist/clerk.browser.js`, {
          'data-clerk-publishable-key': PK,
          crossorigin: 'anonymous',
        }),
        loadScript(`https://${clerkDomain}/npm/@clerk/ui@1/dist/ui.browser.js`, {
          crossorigin: 'anonymous',
        }),
      ])
      await window.Clerk.load({
        ui: { ClerkUI: window.__internal_ClerkUICtor },
      })
      return window.Clerk
    })()
  }
  return clerkLoad
}

export async function ensureIdentity(mountEl = null) {
  if (!PK && !isLocalHost()) {
    fatal('Publishable key Clerk belum dikonfigurasi. Hubungi admin.')
    return null
  }
  if (PK) {
    const clerk = await loadClerk()
    if (!clerk.user) {
      if (mountEl) {
        mountEl.innerHTML = '<div id="clerk-signin" style="display:flex;justify-content:center;padding-block:24px"></div>'
        clerk.mountSignIn(mountEl.querySelector('#clerk-signin'), {
          forceRedirectUrl: '/admin',
          fallbackRedirectUrl: '/admin',
        })
      } else {
        await clerk.redirectToSignIn({
          signInFallbackRedirectUrl: '/admin',
          signInForceRedirectUrl: '/admin',
        })
      }
      return null
    }
    return { email: clerk.user.primaryEmailAddress?.emailAddress || '', dev: false }
  }
  const requested = new URLSearchParams(location.search).get('as')
  if (requested) localStorage.setItem('raxehub_test_email', requested)
  if (localStorage.getItem('raxehub_signed_out') === '1') return null
  return { email: localStorage.getItem('raxehub_test_email') || 'circle@raxehub.test', dev: true }
}

export async function signOut() {
  if (PK) {
    const clerk = await loadClerk()
    await clerk.signOut()
    return
  }
  localStorage.setItem('raxehub_signed_out', '1')
  location.href = '/rejected?code=SIGNOUT'
}

export async function api(path, { identity, method = 'GET', body, headers = {} } = {}) {
  const requestHeaders = { ...headers }
  if (identity?.dev) requestHeaders.Authorization = `Bearer test:${identity.email}`
  else if (window.Clerk?.session) {
    const token = await window.Clerk.session.getToken()
    if (token) requestHeaders.Authorization = `Bearer ${token}`
  }
  if (body !== undefined) requestHeaders['content-type'] = 'application/json'
  const response = await fetch(path, {
    method,
    headers: requestHeaders,
    body: body === undefined ? undefined : JSON.stringify(body),
    credentials: 'same-origin',
  })
  const raw = await response.text()
  let data = null
  try { data = JSON.parse(raw) } catch { /* non-JSON */ }
  if (!response.ok) {
    const code = data?.code || ''
    if (response.status === 403 && path.startsWith('/api/admin')) {
      location.replace('/rejected?code=E-NOTADMIN')
    }
    throw new ApiFailure(response.status, code, data?.error || raw || response.statusText)
  }
  return data
}

export function renderChrome(active, footerCopy, { showSignOut = false } = {}) {
  const nav = document.getElementById('nav-mount')
  if (nav) {
    const tabs = [['home', '/', 'Home'], ['apk', '/apk', 'APK'], ['web', '/web', 'Web']]
    nav.innerHTML = `<nav class="nav" aria-label="Utama"><div class="nav-inner wrap"><span class="nav-word">Raxe Studio</span><div class="nav-grid"><span class="nav-pill" aria-hidden="true"></span>
      ${tabs.map(([key, href, label]) => `<a class="nav-link" href="${href}"${key === active ? ' aria-current="page"' : ''}>${label}</a>`).join('')}
      ${showSignOut ? '<button class="nav-link nav-signout" id="signout" type="button">Keluar</button>' : ''}
    </div></div><div class="scroll-progress" aria-hidden="true"></div></nav>`
    document.getElementById('signout')?.addEventListener('click', () => { signOut() })
  }
  const foot = document.getElementById('footer-mount')
  if (foot) {
    foot.innerHTML = `<footer class="footer"><div class="wrap"><div class="footer-grid">
      ${footerCopy.map((line) => `<span>${esc(line)}</span>`).join('')}
      <span class="label">© ${new Date().getFullYear()} Raxe Workshop</span>
    </div></div></footer>`
  }
  const update = () => document.querySelector('.nav')?.classList.toggle('is-scrolled', window.scrollY > 48)
  update()
  window.addEventListener('scroll', update, { passive: true })
}

export function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '—'
  const units = ['B', 'KB', 'MB', 'GB']
  let value = bytes
  let i = 0
  while (value >= 1024 && i < units.length - 1) { value /= 1024; i += 1 }
  return `${value.toFixed(i ? 1 : 0)} ${units[i]}`
}

export function skeletonCards(count = 3) {
  return Array.from({ length: count }, () => '<div class="skeleton skeleton-card" aria-hidden="true"></div>').join('')
}

export async function listApps(identity, type) {
  const data = await api(`/api/apps${type ? `?type=${encodeURIComponent(type)}` : ''}`, { identity })
  const rows = Array.isArray(data?.apps) ? data.apps : []
  return type ? rows.filter((item) => (item.type || 'apk') === type) : rows
}

// DB-first union: live rows win; seed only fills slugs missing from DB (or everything when DB is down/empty).
export function mergeCatalog(seed, live) {
  if (!Array.isArray(live) || !live.length) return seed
  const seedBySlug = new Map((seed || []).map((item) => [item.slug, item]))
  const merged = live.map((row) => {
    const base = seedBySlug.get(row.slug) || {}
    return {
      ...base,
      ...row,
      name: row.name || base.name,
      tagline: row.tagline || base.tagline || '',
      description: row.description || base.description || '',
      icon_key: row.icon_key || null,
      preview_key: row.preview_key || null,
      live_url: row.live_url || base.live_url || '',
      repo_url: row.repo_url ?? base.repo_url ?? '',
      stack: Array.isArray(row.stack) && row.stack.length ? row.stack : base.stack || [],
      latestVersion: row.latestVersion || null,
    }
  })
  const liveSlugs = new Set(live.map((row) => row.slug))
  return merged.concat((seed || []).filter((item) => !liveSlugs.has(item.slug)))
}

export function wireCards() {
  const pulseSelect = (el) => {
    if (!el) return
    el.classList.remove('is-picking')
    void el.offsetWidth
    el.classList.add('is-picking')
    window.setTimeout(() => el.classList.remove('is-picking'), 360)
  }
  document.querySelectorAll('[data-detail-link]').forEach((link) => {
    link.addEventListener('click', () => {
      const card = link.closest('.card')
      pulseSelect(card)
      const icon = link.closest('.card')?.querySelector('.tile-icon') || link.querySelector('.tile-icon')
      if (icon && 'viewTransitionName' in icon.style) icon.style.viewTransitionName = 'app-icon'
    })
  })
  document.querySelectorAll('.web-card .btn, .nav-link').forEach((control) => {
    control.addEventListener('pointerdown', () => pulseSelect(control.closest('.card') || control))
  })
  document.querySelectorAll('select').forEach((sel) => {
    if (sel.dataset.pickWired) return
    sel.dataset.pickWired = '1'
    sel.addEventListener('change', () => pulseSelect(sel))
  })
  if (!finePointer() || isReduced()) return
  document.querySelectorAll('.card').forEach((card) => {
    card.addEventListener('pointermove', (event) => {
      const rect = card.getBoundingClientRect()
      card.style.setProperty('--mx', `${(((event.clientX - rect.left) / rect.width) * 100).toFixed(1)}%`)
      card.style.setProperty('--my', `${(((event.clientY - rect.top) / rect.height) * 100).toFixed(1)}%`)
    })
  })
  document.querySelectorAll('[data-tilt]').forEach((card) => {
    card.addEventListener('pointermove', (event) => {
      const rect = card.getBoundingClientRect()
      const x = (event.clientX - rect.left) / rect.width - 0.5
      const y = (event.clientY - rect.top) / rect.height - 0.5
      card.style.transform = `rotateX(${(-y * 10).toFixed(2)}deg) rotateY(${(x * 10).toFixed(2)}deg) translateY(-4px)`
    })
    card.addEventListener('pointerleave', () => { card.style.transform = '' })
  })
}

function scrambleText(el, durationMs = 520) {
  if (!el || isReduced()) return
  const target = el.dataset.scrambleOrig || el.textContent || ''
  el.dataset.scrambleOrig = target
  const glyphs = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789/+-'
  const start = performance.now()
  const step = (now) => {
    const progress = Math.min(1, (now - start) / durationMs)
    const lockCount = Math.floor(progress * target.length)
    let out = ''
    for (let i = 0; i < target.length; i += 1) {
      const ch = target[i]
      if (ch === ' ' || ch === '/' || i < lockCount) out += ch
      else out += glyphs[Math.floor(Math.random() * glyphs.length)]
    }
    el.textContent = out
    if (progress < 1) requestAnimationFrame(step)
    else el.textContent = target
  }
  requestAnimationFrame(step)
}

function wireNavPill(gsap) {
  if (!finePointer() || isReduced()) return
  const grid = document.querySelector('.nav-grid')
  const pill = grid?.querySelector('.nav-pill')
  if (!grid || !pill || grid.dataset.pillWired) return
  grid.dataset.pillWired = '1'
  const xTo = gsap.quickTo(pill, 'x', { duration: 0.28, ease: 'power3.out' })
  const wTo = gsap.quickTo(pill, 'width', { duration: 0.28, ease: 'power3.out' })
  grid.querySelectorAll('.nav-link').forEach((link) => {
    link.addEventListener('pointerenter', () => {
      const gRect = grid.getBoundingClientRect()
      const lRect = link.getBoundingClientRect()
      xTo(lRect.left - gRect.left)
      wTo(lRect.width)
      pill.style.opacity = '1'
    })
  })
  grid.addEventListener('pointerleave', () => { pill.style.opacity = '0' })
}

function wireInteractiveChars(root, gsap) {
  if (!root || isReduced()) return
  const chars = [...root.querySelectorAll('.char-in')]
  if (!chars.length) return
  const triggerWave = (originIdx) => {
    chars.forEach((ch, idx) => {
      const dist = Math.abs(idx - originIdx)
      if (dist > 3) return
      const amp = 1 - dist * 0.26
      gsap.killTweensOf(ch, 'y,rotation,scale')
      gsap.timeline()
        .to(ch, {
          y: -9 * amp,
          rotation: (idx % 2 === 0 ? -1 : 1) * 5 * amp,
          scale: 1 + 0.08 * amp,
          duration: 0.16,
          delay: dist * 0.025,
          ease: 'power2.out',
        })
        .to(ch, { y: 0, rotation: 0, scale: 1, duration: 0.55, ease: 'elastic.out(1, 0.45)' })
    })
  }
  chars.forEach((ch, idx) => {
    ch.addEventListener('pointerenter', () => triggerWave(idx))
    ch.addEventListener('click', () => triggerWave(idx))
  })
}

function wireKineticRoles(stage, gsap) {
  const btn = stage?.querySelector('.kinetic-role')
  if (!btn || btn.dataset.roleWired) return
  const roles = (btn.dataset.roles || '').split('|').map((s) => s.trim()).filter(Boolean)
  if (roles.length < 2) return
  btn.dataset.roleWired = '1'
  let idx = 0
  const cycle = () => {
    idx = (idx + 1) % roles.length
    const next = roles[idx]
    if (isReduced()) {
      btn.textContent = next
      return
    }
    gsap.to(btn, {
      y: -6, opacity: 0.2, duration: 0.14, ease: 'power2.in',
      onComplete: () => {
        btn.textContent = next
        btn.dataset.scrambleOrig = next
        scrambleText(btn, 360)
        gsap.fromTo(btn, { y: 6, opacity: 0.2 }, { y: 0, opacity: 1, duration: 0.24, ease: 'power3.out' })
      },
    })
  }
  let timer = window.setInterval(cycle, 2800)
  btn.addEventListener('click', () => {
    window.clearInterval(timer)
    cycle()
    timer = window.setInterval(cycle, 2800)
  })
}

function wireConstellation(stage) {
  if (!stage || isReduced() || stage.querySelector('.constellation-canvas')) return
  const canvas = document.createElement('canvas')
  canvas.className = 'constellation-canvas'
  canvas.setAttribute('aria-hidden', 'true')
  stage.prepend(canvas)
  const ctx = canvas.getContext('2d')
  if (!ctx) return

  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  let width = 0
  let height = 0
  const count = finePointer() ? 22 : 12
  const nodes = Array.from({ length: count }, (_, i) => ({
    x: ((i * 97) % 100) / 100,
    y: ((i * 53 + 17) % 100) / 100,
    vx: ((i % 2 === 0 ? 1 : -1) * (0.14 + (i % 4) * 0.06)),
    vy: ((i % 3 === 0 ? 1 : -1) * (0.12 + (i % 5) * 0.05)),
    r: 1.3 + (i % 3) * 0.55,
  }))
  const ripples = []
  const mouse = { x: -9999, y: -9999, active: false }
  let visible = true
  let rafId = 0

  const resize = () => {
    const rect = stage.getBoundingClientRect()
    width = Math.max(1, rect.width)
    height = Math.max(1, rect.height)
    canvas.width = Math.round(width * dpr)
    canvas.height = Math.round(height * dpr)
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  }
  resize()
  window.addEventListener('resize', resize, { passive: true })

  stage.addEventListener('pointermove', (event) => {
    const rect = stage.getBoundingClientRect()
    mouse.x = event.clientX - rect.left
    mouse.y = event.clientY - rect.top
    mouse.active = true
  })
  stage.addEventListener('pointerleave', () => { mouse.active = false })
  stage.addEventListener('pointerdown', (event) => {
    const rect = stage.getBoundingClientRect()
    ripples.push({ x: event.clientX - rect.left, y: event.clientY - rect.top, r: 4, alpha: 0.45 })
  })

  if ('IntersectionObserver' in window) {
    new IntersectionObserver((entries) => {
      visible = entries[0]?.isIntersecting ?? true
    }, { threshold: 0.05 }).observe(stage)
  }

  const pts = nodes.map((n) => ({ x: n.x * width, y: n.y * height, vx: n.vx, vy: n.vy, r: n.r }))
  const draw = () => {
    rafId = requestAnimationFrame(draw)
    if (!visible) return
    ctx.clearRect(0, 0, width, height)
    for (let i = 0; i < pts.length; i += 1) {
      const p = pts[i]
      p.x += p.vx
      p.y += p.vy
      if (p.x < 0 || p.x > width) p.vx *= -1
      if (p.y < 0 || p.y > height) p.vy *= -1
      if (mouse.active) {
        const dx = p.x - mouse.x
        const dy = p.y - mouse.y
        const d2 = dx * dx + dy * dy
        if (d2 > 1 && d2 < 12000) {
          const push = (1 - Math.sqrt(d2) / 110) * 0.9
          p.x += (dx / Math.sqrt(d2)) * push
          p.y += (dy / Math.sqrt(d2)) * push
        }
      }
      p.x = Math.max(2, Math.min(width - 2, p.x))
      p.y = Math.max(2, Math.min(height - 2, p.y))
    }

    ctx.lineWidth = 1
    for (let i = 0; i < pts.length; i += 1) {
      for (let j = i + 1; j < pts.length; j += 1) {
        const dx = pts[i].x - pts[j].x
        const dy = pts[i].y - pts[j].y
        const dist = Math.hypot(dx, dy)
        if (dist < 115) {
          ctx.strokeStyle = `rgba(237, 237, 237, ${((1 - dist / 115) * 0.14).toFixed(3)})`
          ctx.beginPath()
          ctx.moveTo(pts[i].x, pts[i].y)
          ctx.lineTo(pts[j].x, pts[j].y)
          ctx.stroke()
        }
      }
      ctx.fillStyle = 'rgba(237, 237, 237, 0.42)'
      ctx.beginPath()
      ctx.arc(pts[i].x, pts[i].y, pts[i].r, 0, Math.PI * 2)
      ctx.fill()
    }

    for (let i = ripples.length - 1; i >= 0; i -= 1) {
      const rp = ripples[i]
      rp.r += 3.2
      rp.alpha *= 0.93
      if (rp.alpha < 0.02) { ripples.splice(i, 1); continue }
      ctx.strokeStyle = `rgba(237, 237, 237, ${rp.alpha.toFixed(3)})`
      ctx.beginPath()
      ctx.arc(rp.x, rp.y, rp.r, 0, Math.PI * 2)
      ctx.stroke()
    }
  }
  rafId = requestAnimationFrame(draw)
  window.addEventListener('pagehide', () => cancelAnimationFrame(rafId), { once: true })
}

function wireAmbientStage(stage, gsap, ScrollTrigger, lenis, sparkCount = 10) {
  if (!stage) return
  wireNavPill(gsap)
  wireKineticRoles(stage, gsap)
  wireConstellation(stage)

  const glow = stage.querySelector('.hero-glow')
  const ghostHost = stage.querySelector('.hero-ghost')
  const leadText = stage.querySelector('.hero-tagline, .lead')
  if (finePointer()) {
    const xGlow = glow ? gsap.quickTo(glow, 'x', { duration: 0.45, ease: 'power3' }) : null
    const yGlow = glow ? gsap.quickTo(glow, 'y', { duration: 0.45, ease: 'power3' }) : null
    const xGhost = ghostHost ? gsap.quickTo(ghostHost, 'x', { duration: 0.7, ease: 'power2.out' }) : null
    const yGhost = ghostHost ? gsap.quickTo(ghostHost, 'y', { duration: 0.7, ease: 'power2.out' }) : null
    const markEl = stage.querySelector('.hero-mark-host')
    const xMark = markEl ? gsap.quickTo(markEl, 'x', { duration: 0.5, ease: 'power3' }) : null
    const yMark = markEl ? gsap.quickTo(markEl, 'y', { duration: 0.5, ease: 'power3' }) : null
    stage.addEventListener('pointermove', (event) => {
      const rect = stage.getBoundingClientRect()
      const rx = event.clientX - rect.left
      const ry = event.clientY - rect.top
      const nx = rx / rect.width - 0.5
      const ny = ry / rect.height - 0.5
      xGlow?.(rx - 210)
      yGlow?.(ry - 210)
      xGhost?.(-nx * 18)
      yGhost?.(-ny * 10)
      xMark?.(nx * 14)
      yMark?.(ny * 10)
    })
    stage.addEventListener('pointerleave', () => {
      xMark?.(0); yMark?.(0); xGhost?.(0); yGhost?.(0)
    })
    if (leadText) {
      leadText.addEventListener('pointerenter', () => leadText.classList.add('is-lit'))
      leadText.addEventListener('pointerleave', () => leadText.classList.remove('is-lit'))
    }
  }

  // Upgrade ghost lines into seamless 60fps CSS GPU streams (zero conflicting GSAP xPercent tweens)
  // + smooth Lenis scroll-velocity playback boost.
  const streams = [...stage.querySelectorAll('.ghost-line')]
  streams.forEach((line) => {
    if (line.dataset.streamed) return
    const text = (line.textContent || '').trim()
    if (!text) return
    line.dataset.streamed = '1'
    const seq = `${esc(text)} · ${esc(text)} · ${esc(text)} · `
    line.innerHTML = `<span class="ghost-seq">${seq}</span><span class="ghost-seq" aria-hidden="true">${seq}</span>`
    line.classList.add('is-stream')
  })
  if (lenis && streams.length && typeof streams[0].getAnimations === 'function') {
    let resetTimer = 0
    lenis.on('scroll', ({ velocity = 0 }) => {
      const rate = Math.min(3.2, 1 + Math.abs(velocity) * 0.08)
      streams.forEach((el) => el.getAnimations().forEach((anim) => { anim.playbackRate = rate }))
      window.clearTimeout(resetTimer)
      resetTimer = window.setTimeout(() => {
        streams.forEach((el) => el.getAnimations().forEach((anim) => { anim.playbackRate = 1 }))
      }, 160)
    })
  }

  const sparkHost = stage.querySelector('.hero-sparks')
  if (sparkHost && !sparkHost.childElementCount) {
    for (let i = 0; i < sparkCount; i += 1) {
      const dot = document.createElement('span')
      dot.className = 'hero-spark'
      dot.style.left = `${(i * 9.3 + 5) % 92}%`
      dot.style.top = `${(i * 21.7 + 10) % 84}%`
      sparkHost.appendChild(dot)
      gsap.fromTo(dot,
        { opacity: 0.12, scale: 0.65, y: 0, x: 0 },
        {
          opacity: 0.72, scale: 1.3,
          y: (i % 2 === 0 ? -1 : 1) * (16 + (i % 4) * 7),
          x: (i % 3 === 0 ? 1 : -1) * (10 + (i % 3) * 6),
          duration: 2.8 + (i % 5) * 0.6,
          delay: (i % 4) * 0.3,
          repeat: -1, yoyo: true, ease: 'sine.inOut',
        },
      )
    }
  }

  const eyebrow = stage.querySelector('.label')
  scrambleText(eyebrow, 600)
  if (eyebrow && !eyebrow.dataset.scrambleHover) {
    eyebrow.dataset.scrambleHover = '1'
    eyebrow.addEventListener('pointerenter', () => scrambleText(eyebrow, 420))
  }
  const navWord = document.querySelector('.nav-word')
  if (navWord && !navWord.dataset.scrambleWired) {
    navWord.dataset.scrambleWired = '1'
    navWord.addEventListener('pointerenter', () => scrambleText(navWord, 360))
  }
  const footer = document.querySelector('.footer-grid')
  if (footer && !footer.dataset.revealWired && document.body.dataset.page !== 'home') {
    footer.dataset.revealWired = '1'
    gsap.set(footer.children, { opacity: 0, y: -24 })
    gsap.to(footer.children, {
      y: 0, opacity: 1, duration: 0.44, stagger: 0.08, ease: 'back.out(1.3)', clearProps: 'transform,opacity',
      scrollTrigger: { trigger: footer, start: 'top 95%', once: true },
    })
  }
}

function wireFluidCursor(gsap) {
  if (!finePointer() || isReduced() || document.querySelector('.fluid-cursor')) return
  const dot = document.createElement('div')
  dot.className = 'fluid-cursor-dot'
  dot.setAttribute('aria-hidden', 'true')
  const ring = document.createElement('div')
  ring.className = 'fluid-cursor'
  ring.setAttribute('aria-hidden', 'true')
  document.body.append(dot, ring)

  const xDot = gsap.quickTo(dot, 'x', { duration: 0.08, ease: 'power3.out' })
  const yDot = gsap.quickTo(dot, 'y', { duration: 0.08, ease: 'power3.out' })
  const xRing = gsap.quickTo(ring, 'x', { duration: 0.24, ease: 'power3.out' })
  const yRing = gsap.quickTo(ring, 'y', { duration: 0.24, ease: 'power3.out' })

  let shown = false
  window.addEventListener('pointermove', (e) => {
    xDot(e.clientX); yDot(e.clientY)
    xRing(e.clientX); yRing(e.clientY)
    if (!shown) {
      shown = true
      dot.style.opacity = '1'
      ring.style.opacity = '1'
    }
    const target = e.target instanceof Element ? e.target : null
    const webCard = target?.closest('.web-card, a[target="_blank"]')
    const tileCard = target?.closest('.tile, [data-detail-link]')
    const interactive = target?.closest('.btn, .nav-link, .kinetic-role, summary, select')
    if (webCard) {
      ring.textContent = 'LIVE ↗'
      ring.classList.add('is-label')
      ring.classList.remove('is-hover')
      dot.style.opacity = '0'
    } else if (tileCard) {
      ring.textContent = 'DETAIL'
      ring.classList.add('is-label')
      ring.classList.remove('is-hover')
      dot.style.opacity = '0'
    } else if (interactive) {
      ring.textContent = ''
      ring.classList.remove('is-label')
      ring.classList.add('is-hover')
      dot.style.opacity = '1'
    } else {
      ring.textContent = ''
      ring.classList.remove('is-label', 'is-hover')
      dot.style.opacity = '1'
    }
  }, { passive: true })
  document.addEventListener('pointerleave', () => {
    shown = false
    dot.style.opacity = '0'
    ring.style.opacity = '0'
  })
}

function wireElasticMagnetic(gsap) {
  if (!finePointer() || isReduced()) return
  document.querySelectorAll('[data-magnetic], .btn-primary, .tile .btn-secondary, .web-card .btn').forEach((node) => {
    if (node.dataset.elasticWired || node.disabled) return
    node.dataset.elasticWired = '1'
    node.addEventListener('pointermove', (e) => {
      const rect = node.getBoundingClientRect()
      const dx = Math.max(-14, Math.min(14, (e.clientX - rect.left - rect.width / 2) * 0.28))
      const dy = Math.max(-10, Math.min(10, (e.clientY - rect.top - rect.height / 2) * 0.28))
      gsap.to(node, { x: dx, y: dy, duration: 0.22, ease: 'power2.out', overwrite: 'auto' })
    })
    node.addEventListener('pointerleave', () => {
      gsap.to(node, { x: 0, y: 0, duration: 0.65, ease: 'elastic.out(1, 0.35)', overwrite: 'auto', clearProps: 'transform' })
    })
  })
}

function wireLogoPreloader(gsap, ScrollTrigger, svgMarkup, onIntroDismissed) {
  const stage = document.getElementById('logo-stage')
  const svgHost = document.getElementById('intro-svg-host')
  const pctEl = document.getElementById('loader-pct')
  const barEl = document.getElementById('loader-bar')
  if (!stage || !svgHost) {
    onIntroDismissed?.()
    return
  }

  const runPageEntrance = () => {
    const drop = gsap.timeline({ defaults: { ease: 'back.out(1.45)' } })
    drop
      .from('.nav-word, .nav-link', {
        y: -40, opacity: 0, duration: 0.48, stagger: 0.07, clearProps: 'transform,opacity',
      })
      .from('.hero-mark-host', {
        y: -32, scale: 0.9, opacity: 0, duration: 0.48, clearProps: 'transform,opacity',
      }, '-=0.28')
      .from('.hero-type .eyebrow-row, .hero-word, .hero-tagline, .hero-type .btn-row', {
        y: -24, opacity: 0, duration: 0.44, stagger: 0.08, clearProps: 'transform,opacity',
      }, '-=0.3')
  }

  let alreadySeen = false
  try { alreadySeen = sessionStorage.getItem('raxehub_preloader_seen') === '1' } catch {}
  if (isReduced() || !svgMarkup || alreadySeen) {
    document.body.classList.add('intro-done')
    stage.classList.add('is-gone')
    if (!isReduced()) runPageEntrance()
    onIntroDismissed?.()
    return
  }

  // Unique gradient IDs so display:none never breaks Hero's SVG gradients.
  svgHost.innerHTML = svgMarkup
    .replace(/\bid="([^"]+)"/g, 'id="intro-$1"')
    .replace(/url\(#([^)]+)\)/g, 'url(#intro-$1)')
  svgHost.querySelectorAll('rect').forEach((r) => r.remove())

  const stem = svgHost.querySelector('#intro-stem')
  const bowl = svgHost.querySelector('#intro-bowl')
  const leg = svgHost.querySelector('#intro-leg')
  const rings = [...svgHost.querySelectorAll('circle')]
  const orbit = stage.querySelector('.intro-orbit')
  const counter = { val: 0 }

  if (rings.length) {
    rings.forEach((c) => {
      const len = 2 * Math.PI * Number(c.getAttribute('r') || 212)
      gsap.set(c, { strokeDasharray: len, strokeDashoffset: len, opacity: 0.9 })
    })
  }

  const tl = gsap.timeline({
    onComplete: () => {
      try { sessionStorage.setItem('raxehub_preloader_seen', '1') } catch {}
      stage.classList.add('is-gone')
      svgHost.innerHTML = ''
      ScrollTrigger.refresh()
    },
  })

  if (rings.length) tl.to(rings, { strokeDashoffset: 0, duration: 0.78, stagger: 0.08, ease: 'power3.inOut' }, 0)
  if (stem) tl.from(stem, { x: -56, y: 34, opacity: 0, duration: 0.56, ease: 'expo.out' }, 0.04)
  if (bowl) tl.from(bowl, { x: 56, y: -34, opacity: 0, duration: 0.56, ease: 'expo.out' }, 0.1)
  if (leg) tl.from(leg, { x: 44, y: 50, opacity: 0, duration: 0.56, ease: 'expo.out' }, 0.16)
  if (orbit) tl.from(orbit, { scale: 0.78, opacity: 0, duration: 0.6, ease: 'expo.out' }, 0.12)

  tl.to(counter, {
    val: 100, duration: 1.05, ease: 'power3.inOut',
    onUpdate: () => {
      const v = Math.round(counter.val)
      if (pctEl) pctEl.textContent = `${String(v).padStart(2, '0')}%`
    },
  }, 0)
  if (barEl) tl.to(barEl, { scaleX: 1, duration: 1.05, ease: 'power3.inOut' }, 0)

  // Lift curtain cleanly up (Awwwards expo.inOut) and immediately drop in Navbar + Hero!
  tl.to('.intro-hud', { y: -24, opacity: 0, duration: 0.28, ease: 'power2.in' }, '+=0.08')
    .add(() => {
      document.body.classList.add('intro-done')
      onIntroDismissed?.()
    })
    .to(stage, { yPercent: -100, duration: 0.72, ease: 'expo.inOut' }, '-=0.04')
    .add(() => runPageEntrance(), '-=0.42')
}

function setupHomeScrollDrops(gsap, ScrollTrigger) {
  const aboutItems = gsap.utils.toArray('.tentang .label, .tentang .h2, .tentang .tentang-line, .tentang p')
  const rilisHead = gsap.utils.toArray('section[aria-labelledby="rilis-title"] > div > div:first-child > *')
  const rilisShelf = document.getElementById('tiles')
  const rilisCards = gsap.utils.toArray('#tiles .marquee-group:not(.marquee-clone) .tile')
  const webHead = gsap.utils.toArray('section[aria-labelledby="web-home-title"] > div > div:first-child > *')
  const webCards = gsap.utils.toArray('#home-web .web-card')
  const footItems = gsap.utils.toArray('.footer-grid > *')

  const hiddenTargets = [...aboutItems, ...rilisHead, rilisShelf, ...webHead, ...webCards, ...footItems].filter(Boolean)
  if (hiddenTargets.length) gsap.set(hiddenTargets, { opacity: 0, y: -40 })
  if (rilisCards.length) gsap.set(rilisCards, { opacity: 0, y: -32 })

  let armed = false
  const armTriggers = () => {
    if (armed) return
    armed = true

    const about = document.querySelector('.tentang')
    if (about && aboutItems.length) {
      gsap.to(aboutItems, {
        y: 0, opacity: 1, duration: 0.48, stagger: 0.09, ease: 'back.out(1.35)',
        clearProps: 'transform,opacity',
        scrollTrigger: { trigger: about, start: 'top 84%', once: true },
      })
      // Scroll-linked word-by-word illumination (Apple / Awwwards scrub effect).
      const paras = [...about.querySelectorAll('p')]
      const words = []
      paras.forEach((p) => {
        if (p.dataset.wordsSplit) return
        const text = p.textContent || ''
        p.setAttribute('aria-label', text)
        p.dataset.wordsSplit = '1'
        p.innerHTML = text.split(/(\s+)/).map((tok) => (
          /\s+/.test(tok) ? tok : `<span class="word-lit" aria-hidden="true">${esc(tok)}</span>`
        )).join('')
        words.push(...p.querySelectorAll('.word-lit'))
      })
      if (words.length) {
        gsap.fromTo(words, { opacity: 0.24 }, {
          opacity: 1, stagger: 0.08, ease: 'none',
          scrollTrigger: { trigger: about, start: 'top 82%', end: 'bottom 52%', scrub: 0.5 },
        })
      }
    }

    const rilisSection = document.querySelector('section[aria-labelledby="rilis-title"]')
    if (rilisSection) {
      const rilisTl = gsap.timeline({
        scrollTrigger: { trigger: rilisSection, start: 'top 84%', once: true },
      })
      if (rilisHead.length) {
        rilisTl.to(rilisHead, {
          y: 0, opacity: 1, duration: 0.44, stagger: 0.08, ease: 'back.out(1.35)', clearProps: 'transform,opacity',
        })
      }
      if (rilisShelf) {
        rilisTl.to(rilisShelf, {
          y: 0, opacity: 1, duration: 0.4, ease: 'power3.out', clearProps: 'transform,opacity',
        }, '-=0.24')
      }
      if (rilisCards.length) {
        rilisTl.to(rilisCards, {
          y: 0, opacity: 1, duration: 0.48, stagger: 0.09, ease: 'back.out(1.35)', clearProps: 'transform,opacity',
        }, '<')
      }
    }

    const webSection = document.querySelector('section[aria-labelledby="web-home-title"]')
    if (webSection) {
      const webTl = gsap.timeline({
        scrollTrigger: { trigger: webSection, start: 'top 84%', once: true },
      })
      if (webHead.length) {
        webTl.to(webHead, {
          y: 0, opacity: 1, duration: 0.44, stagger: 0.08, ease: 'back.out(1.35)', clearProps: 'transform,opacity',
        })
      }
      if (webCards.length) {
        webTl.to(webCards, {
          y: 0, opacity: 1, duration: 0.52, stagger: 0.12, ease: 'back.out(1.35)', clearProps: 'transform,opacity',
        }, '-=0.2')
      }
      const thumbs = webSection.querySelectorAll('.web-thumb')
      if (thumbs.length) {
        webTl.fromTo(thumbs, { clipPath: 'inset(10% 0% 10% 0%)' }, {
          clipPath: 'inset(0% 0% 0% 0%)', duration: 0.5, stagger: 0.09, ease: 'power3.out', clearProps: 'clipPath',
        }, '<0.08')
      }
    }

    const footer = document.querySelector('.footer')
    if (footer && footItems.length) {
      gsap.to(footItems, {
        y: 0, opacity: 1, duration: 0.44, stagger: 0.08, ease: 'back.out(1.3)', clearProps: 'transform,opacity',
        scrollTrigger: { trigger: footer, start: 'top 94%', once: true },
      })
    }

    ScrollTrigger.refresh()
  }

  return () => {
    const canScroll = document.documentElement.scrollHeight > window.innerHeight + 24
    if (!canScroll || window.scrollY > 12) {
      armTriggers()
      return
    }
    const cleanup = () => {
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('wheel', onIntent)
      window.removeEventListener('touchmove', onIntent)
      window.removeEventListener('keydown', onKey)
    }
    const onIntent = () => { cleanup(); armTriggers() }
    const onScroll = () => { if (window.scrollY > 8) onIntent() }
    const onKey = (e) => { if (['ArrowDown', 'PageDown', 'Space', ' '].includes(e.key)) onIntent() }
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('wheel', onIntent, { passive: true })
    window.addEventListener('touchmove', onIntent, { passive: true })
    window.addEventListener('keydown', onKey)
  }
}

export async function initLandingMotion() {
  const host = document.querySelector('[data-mark]')
  let svgMarkup = ''
  try {
    svgMarkup = await (await fetch('/assets/mark.svg')).text()
    if (host) host.innerHTML = svgMarkup
  } catch { /* mark missing: chrome still renders */ }
  const mark = document.querySelector('.mark-in')
  if (isReduced()) {
    document.body.classList.add('intro-done')
    mark?.classList.add('is-in')
    return
  }
  try {
    await Promise.all([
      loadScript('https://cdn.jsdelivr.net/npm/gsap@3.13.0/dist/gsap.min.js'),
      loadScript('https://cdn.jsdelivr.net/npm/gsap@3.13.0/dist/ScrollTrigger.min.js'),
      loadScript('https://cdn.jsdelivr.net/npm/lenis@1.3.11/dist/lenis.min.js'),
    ])
  } catch {
    document.body.classList.add('intro-done')
    mark?.classList.add('is-in')
    return
  }

  const { gsap, ScrollTrigger, Lenis } = window
  gsap.registerPlugin(ScrollTrigger)
  const lenis = new Lenis({ lerp: 0.12 })
  lenis.on('scroll', ScrollTrigger.update)
  gsap.ticker.add((time) => lenis.raf(time * 1000))
  gsap.ticker.lagSmoothing(0)

  const onIntroDismissed = setupHomeScrollDrops(gsap, ScrollTrigger)
  wireLogoPreloader(gsap, ScrollTrigger, svgMarkup, onIntroDismissed)
  wireFluidCursor(gsap)
  wireElasticMagnetic(gsap)

  // Editorial split-character mask reveal on hero word (keeps aria-label intact).
  const heroWord = document.querySelector('.hero-word')
  if (heroWord && !heroWord.dataset.split) {
    const raw = heroWord.textContent || ''
    heroWord.setAttribute('aria-label', raw)
    heroWord.dataset.split = '1'
    heroWord.innerHTML = [...raw]
      .map((ch) => `<span class="char-mask" aria-hidden="true"><span class="char-in">${ch === ' ' ? '&nbsp;' : esc(ch)}</span></span>`)
      .join('')
  }

  mark?.classList.add('is-in')

  // Scroll progress hairline: native CSS scroll-driven animation runs on the compositor;
  // only attach GSAP fallback in browsers without animation-timeline: scroll().
  if (!CSS.supports('animation-timeline', 'scroll()')) {
    gsap.to('.scroll-progress', {
      scaleX: 1, ease: 'none',
      scrollTrigger: { trigger: document.documentElement, start: 'top top', end: 'bottom bottom', scrub: true },
    })
  }

  // Kinetic scrubbed parallax on hero mark & plates.
  gsap.to('.hero-mark-host', {
    yPercent: 10, ease: 'none',
    scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true },
  })
  gsap.to('.plate-a', {
    yPercent: 18, ease: 'none',
    scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true },
  })
  gsap.to('.plate-b', {
    yPercent: -18, ease: 'none',
    scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true },
  })

  wireAmbientStage(document.querySelector('.hero'), gsap, ScrollTrigger, lenis, 10)
  wireInteractiveChars(document.querySelector('.hero-word'), gsap)

  // Gentle ambient breath on background plates & floating hero mark (pure transform).
  gsap.to('.plate-a', { rotation: 16, y: -14, duration: 5.2, repeat: -1, yoyo: true, ease: 'sine.inOut' })
  gsap.to('.plate-b', { rotation: -13, y: 14, duration: 5.8, repeat: -1, yoyo: true, ease: 'sine.inOut' })
  gsap.to('.hero-mark-host svg', { y: -6, duration: 2.8, repeat: -1, yoyo: true, ease: 'sine.inOut' })

  window.addEventListener('load', () => ScrollTrigger.refresh(), { once: true })
}

export async function initDetailMotion() {
  if (isReduced()) return
  try {
    await Promise.all([
      loadScript('https://cdn.jsdelivr.net/npm/gsap@3.13.0/dist/gsap.min.js'),
      loadScript('https://cdn.jsdelivr.net/npm/gsap@3.13.0/dist/ScrollTrigger.min.js'),
      loadScript('https://cdn.jsdelivr.net/npm/lenis@1.3.11/dist/lenis.min.js'),
    ])
  } catch { return }

  const { gsap, ScrollTrigger, Lenis } = window
  gsap.registerPlugin(ScrollTrigger)
  const lenis = new Lenis({ lerp: 0.12 })
  lenis.on('scroll', ScrollTrigger.update)
  gsap.ticker.add((time) => lenis.raf(time * 1000))
  gsap.ticker.lagSmoothing(0)

  wireFluidCursor(gsap)
  wireElasticMagnetic(gsap)

  const head = document.querySelector('.detail-head')
  if (head) {
    const tl = gsap.timeline({ defaults: { ease: 'power3.out' } })
    tl.from(head.querySelector('.detail-icon'), { scale: 0.9, y: 10, duration: 0.42 })
      .from(head.querySelectorAll('.badge, .h1, .lead'), { y: 14, duration: 0.4, stagger: 0.05 }, '<0.06')
  }
  const detailDrops = gsap.utils.toArray('.shot, .version-row')
  if (detailDrops.length) gsap.set(detailDrops, { opacity: 0, y: -30 })
  ScrollTrigger.batch('.shot', {
    start: 'top 90%',
    once: true,
    onEnter: (batch) => {
      gsap.to(batch, {
        y: 0, opacity: 1, duration: 0.45, stagger: 0.07, ease: 'back.out(1.3)',
        overwrite: 'auto', clearProps: 'transform,opacity',
      })
    },
  })
  ScrollTrigger.batch('.version-row', {
    start: 'top 92%',
    once: true,
    onEnter: (batch) => {
      gsap.to(batch, {
        y: 0, opacity: 1, duration: 0.45, stagger: 0.07, ease: 'back.out(1.3)',
        overwrite: 'auto', clearProps: 'transform,opacity',
      })
    },
  })
}

export async function initCatalogMotion() {
  if (isReduced()) return
  try {
    await Promise.all([
      loadScript('https://cdn.jsdelivr.net/npm/gsap@3.13.0/dist/gsap.min.js'),
      loadScript('https://cdn.jsdelivr.net/npm/gsap@3.13.0/dist/ScrollTrigger.min.js'),
      loadScript('https://cdn.jsdelivr.net/npm/lenis@1.3.11/dist/lenis.min.js'),
    ])
  } catch { return }

  const { gsap, ScrollTrigger, Lenis } = window
  gsap.registerPlugin(ScrollTrigger)
  const lenis = new Lenis({ lerp: 0.12 })
  lenis.on('scroll', ScrollTrigger.update)
  gsap.ticker.add((time) => lenis.raf(time * 1000))
  gsap.ticker.lagSmoothing(0)

  wireAmbientStage(document.querySelector('.page-hero'), gsap, ScrollTrigger, lenis, 8)
  wireFluidCursor(gsap)
  wireElasticMagnetic(gsap)

  const title = document.querySelector('main h1.h1')
  const intro = gsap.timeline({ defaults: { ease: 'power4.out' } })
  if (title && !title.dataset.split) {
    const raw = title.textContent || ''
    title.setAttribute('aria-label', raw)
    title.dataset.split = '1'
    title.innerHTML = [...raw]
      .map((ch) => `<span class="char-mask" aria-hidden="true"><span class="char-in">${ch === ' ' ? '&nbsp;' : esc(ch)}</span></span>`)
      .join('')
    intro.from('main h1.h1 .char-in', { yPercent: 110, duration: 0.48, stagger: 0.03 })
    wireInteractiveChars(title, gsap)
  }
  const line = document.querySelector('.page-hero .tentang-line')
  if (line) intro.from(line, { scaleX: 0, duration: 0.42 }, '-=0.26')
  if (document.querySelector('main .lead')) {
    intro.from('main .lead', { y: 12, duration: 0.4, ease: 'power3.out' }, '-=0.28')
  }
  const catalogCards = gsap.utils.toArray('#catalog .tile, #catalog .web-card')
  if (catalogCards.length) gsap.set(catalogCards, { opacity: 0, y: -38 })
  ScrollTrigger.batch('#catalog .tile, #catalog .web-card', {
    start: 'top 88%',
    once: true,
    onEnter: (batch) => {
      gsap.to(batch, {
        opacity: 1, y: 0, duration: 0.5, stagger: 0.09, ease: 'back.out(1.35)',
        overwrite: 'auto', clearProps: 'transform,opacity',
      })
    },
  })
  if (document.querySelectorAll('#catalog .web-thumb').length) {
    gsap.fromTo('#catalog .web-thumb', { clipPath: 'inset(10% 0% 10% 0%)' }, {
      clipPath: 'inset(0% 0% 0% 0%)', duration: 0.5, stagger: 0.09, ease: 'power3.out', clearProps: 'clipPath',
      scrollTrigger: { trigger: '#catalog', start: 'top 90%', once: true },
    })
  }
}

const HEADING_RE = /^(fitur baru|perbaikan(?: & penyempurnaan)?|penyempurnaan|perubahan|bug\s*fix(?:es)?|catatan|peningkatan|added|fixed|changed|improved|removed|update[sd]?|whats? new)$/i

export function formatChangelog(raw) {
  const input = String(raw || '').replace(/\r\n?/g, '\n').trim()
  if (!input) return ''
  let lines = input.split('\n').map((l) => l.replace(/[ \t]+/g, ' ').trim()).filter(Boolean)
  if (lines.length === 1 && lines[0].includes(';')) {
    const parts = lines[0].split(/\s*;\s*/).map((s) => s.trim()).filter(Boolean)
    if (parts.length > 1) lines = parts
  }
  const out = []
  const bulletRe = /^(?:[-–—*•▪▸]+|\d+[.)])\s*/
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i]
    const hasBullet = bulletRe.test(line)
    const stripped = line.replace(bulletRe, '').trim()
    if (!stripped) continue
    const noColon = stripped.replace(/:$/, '').trim()
    const isHeading = !hasBullet && noColon.length <= 42 && (
      HEADING_RE.test(noColon) ||
      (stripped.endsWith(':') && !noColon.includes(':'))
    )
    if (isHeading) {
      if (out.length && out[out.length - 1] !== '') out.push('')
      out.push(`${noColon.charAt(0).toUpperCase()}${noColon.slice(1)}:`)
    } else {
      const cap = stripped.charAt(0).toUpperCase() + stripped.slice(1)
      out.push(`- ${cap}`)
    }
  }
  return out.join('\n')
}

function linkifyText(raw) {
  const urlRe = /(?:https?:\/\/[^\s<>"']+|(?<![@\w/.])(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:com|net|org|io|dev|app|co\.id|web\.id|my\.id|ac\.id|or\.id|id|xyz|me|gg|ai|tech|site|online|cloud|pages\.dev|vercel\.app|netlify\.app|github\.io)(?:\/[^\s<>"']*)?(?![\w-]))/gi
  let out = ''
  let last = 0
  for (const match of String(raw || '').matchAll(urlRe)) {
    const start = match.index ?? 0
    out += esc(raw.slice(last, start))
    let url = match[0]
    let trail = ''
    while (url.length && /[.,;:!?)]$/.test(url)) {
      if (url.endsWith(')') && (url.match(/\(/g) || []).length >= (url.match(/\)/g) || []).length) break
      trail = url.slice(-1) + trail
      url = url.slice(0, -1)
    }
    const href = /^https?:\/\//i.test(url) ? url : `https://${url}`
    out += `<a class="changelog-link" href="${esc(href)}" target="_blank" rel="noopener noreferrer">${esc(url)}</a>${esc(trail)}`
    last = start + match[0].length
  }
  out += esc(raw.slice(last))
  return out
}

export function renderChangelogHtml(raw) {
  const formatted = formatChangelog(raw)
  if (!formatted) return '<p class="body muted">Tanpa catatan rilis.</p>'
  const lines = formatted.split('\n')
  const blocks = []
  let items = []
  const flush = () => {
    if (!items.length) return
    blocks.push(`<ul class="changelog-list">${items.join('')}</ul>`)
    items = []
  }
  for (const line of lines) {
    if (!line.trim()) continue
    if (line.startsWith('- ')) {
      const body = line.slice(2).trim()
      const idx = body.indexOf(':')
      const hasLead = idx > 1 && idx <= 64 && body.slice(idx + 1).trim().length > 0 && !/^https?$/i.test(body.slice(0, idx))
      const content = hasLead
        ? `<strong class="changelog-lead">${esc(body.slice(0, idx))}</strong>: ${linkifyText(body.slice(idx + 1).trim())}`
        : linkifyText(body)
      items.push(`<li>${content}</li>`)
    } else {
      flush()
      blocks.push(`<h4 class="changelog-heading">${esc(line.replace(/:$/, ''))}</h4>`)
    }
  }
  flush()
  return `<div class="changelog-block">${blocks.join('')}</div>`
}

export function copyButton(text) {
  return `<button class="btn btn-secondary" type="button" data-copy="${esc(text)}" style="height:36px;padding:6px 12px;font-size:0.8125rem">Salin</button>`
}

export function wireCopy() {
  document.querySelectorAll('[data-copy]').forEach((button) => {
    button.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(button.dataset.copy)
        const original = button.textContent
        button.textContent = 'Tersalin'
        setTimeout(() => { button.textContent = original }, 1200)
      } catch {
        button.textContent = 'Gagal'
      }
    })
  })
}
