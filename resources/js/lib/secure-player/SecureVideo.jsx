import { useCallback, useEffect, useRef, useState } from 'react';
import Hls from 'hls.js';
import { addListener, launch, removeListener, stop as stopDetector } from 'devtools-detector';
import { ArrowClockwise, ArrowCounterClockwise, CornersIn, CornersOut, Pause, Play, SpeakerHigh, SpeakerSlash, ShieldWarning, Devices, Hourglass, CameraSlash } from '@phosphor-icons/react';
import { api } from '../api';
import { createKinescope } from '../kinescope';
import { t } from '../i18n';

/**
 * المشغّل المحمي (هذا الملف يُشوَّش عند البناء):
 * - HLS مشفّر AES-128 بمفاتيح متغيّرة، تُطلب عبر جلسة مشاهدة قصيرة العمر.
 * - الفيديو يُرسم على Canvas مع العلامة المائية في كل إطار، فلا طبقة يمكن حذفها من الصفحة.
 * - علامة ظاهرة متنقلة (الاسم، البريد، الرمز) + علامة خفية شبه شفافة تغطي الإطار كله.
 * - نبض كل بضع ثوانٍ: يوقف التشغيل إن فُتح الفيديو على جهاز آخر أو أُنهيت الجلسة.
 * - إيقاف الفيديو عند فتح أدوات المطوّر (للطلاب).
 */
const SPEEDS = [0.75, 1, 1.25, 1.5, 1.75, 2];
const clock = (s) => {
    if (!Number.isFinite(s)) return '0:00';
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const sec = String(Math.floor(s % 60)).padStart(2, '0');
    return h ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`;
};
const rand = (a, b) => a + Math.random() * (b - a);

/** مشغّل Kinescope (DRM): يُنشأ بالـ API مع رمز التفويض والعلامة المائية */
function KinescopeFrame({ session, onReady, hidden }) {
    const box = useRef(null);
    useEffect(() => {
        let alive = true;
        let player;
        createKinescope(box.current, { play: session.play, auth: session.auth, watermark: `${session.watermark.name} · ${session.watermark.email} · ${session.watermark.code}` })
            .then((r) => { player = r.player; if (alive) onReady(r.video); else player.destroy?.(); })
            .catch(() => {});
        return () => { alive = false; player?.destroy?.(); };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [session.auth]);
    return <div ref={box} className={`size-full ${hidden ? 'invisible' : ''}`} />;
}

export default function SecureVideo({ ref, lectureId, onLoadedMetadata, onTimeUpdate, onEnded }) {
    const box = useRef(null);
    const video = useRef(null);
    const canvas = useRef(null);
    const hlsRef = useRef(null);
    const sessionRef = useRef(null);
    const markRef = useRef({ x: 0.1, y: 0.1, from: 0, until: 0 });
    const hideTimer = useRef(null);

    const [phase, setPhase] = useState('loading'); // loading | ready | processing | blocked | error
    const [notice, setNotice] = useState(null); // { icon, text, action }
    const [playing, setPlaying] = useState(false);
    const [buffering, setBuffering] = useState(false);
    const [time, setTime] = useState(0);
    const [duration, setDuration] = useState(0);
    const [buffered, setBuffered] = useState(0);
    const [muted, setMuted] = useState(false);
    const [volume, setVolume] = useState(1);
    const [speed, setSpeed] = useState(1);
    const [speedMenu, setSpeedMenu] = useState(false);
    const [full, setFull] = useState(false);
    const [pseudoFull, setPseudoFull] = useState(false);
    const [portrait, setPortrait] = useState(() => window.innerHeight > window.innerWidth);
    const [controls, setControls] = useState(true);
    const [attempt, setAttempt] = useState(0);
    const [vdo, setVdo] = useState(null); // جلسة مشغّل خارجي محمي (Kinescope…) إن كان هو المزوّد
    const [captureAlert, setCaptureAlert] = useState(null);
    const [shield, setShield] = useState(false);

    // الأب (صفحة المحاضرة) يتعامل مع عنصر الفيديو مباشرة: currentTime و duration و play()
    const setVideo = useCallback((el) => {
        video.current = el;
        if (typeof ref === 'function') ref(el);
        else if (ref) ref.current = el;
    }, [ref]);

    const block = useCallback((icon, text, action) => {
        video.current?.pause();
        hlsRef.current?.stopLoad();
        setPhase('blocked');
        setNotice({ icon, text, action });
    }, []);

    const reasonOf = (err) => (err?.status === 409 ? err.message : err?.status === 403 ? err.message : null);

    // ---------- بدء الجلسة وتحميل البث ----------
    useEffect(() => {
        let cancelled = false;
        let beat;
        const el = video.current;
        const resumeAt = attempt > 0 ? el?.currentTime || 0 : 0;
        setPhase('loading');
        setNotice(null);
        setVdo(null);
        const startBeat = (res) => {
            beat = setInterval(() => {
                api.post(`/playback/${res.token}/ping`, { position: Math.floor(video.current?.currentTime || 0) }, { quiet: true }).catch((err) => {
                    if (err.status === 409 || err.status === 403 || err.status === 402) block(err.status === 409 ? Devices : ShieldWarning, reasonOf(err) ?? t('انتهت جلسة المشاهدة'), true);
                });
            }, (res.heartbeat || 20) * 1000);
        };

        api.post(`/lectures/${lectureId}/play`, { provider: new URLSearchParams(window.location.search).get('player') || undefined }, { quiet: true }).then((res) => {
            if (cancelled) return;
            if (res.mode === 'processing') {
                setPhase('processing');
                return;
            }
            sessionRef.current = res;
            if (res.mode === 'kinescope') {
                setVdo(res);
                setPhase('ready');
                startBeat(res);
                return;
            }
            const src = res.mode === 'hls' ? res.playlist : res.url;
            if (res.mode === 'hls' && Hls.isSupported()) {
                const hls = new Hls({
                    // مخزون محدود مسبقاً: التشغيل الطبيعي لا يحتاج أكثر من دقيقة للأمام
                    maxBufferLength: 30, maxMaxBufferLength: 60, backBufferLength: 30, enableWorker: true,
                    xhrSetup: (xhr) => { xhr.withCredentials = true; },
                });
                hlsRef.current = hls;
                hls.on(Hls.Events.ERROR, (_, data) => {
                    const code = data.response?.code;
                    if (code === 403 || code === 409 || code === 402) {
                        // نسأل الخادم عن السبب عبر النبض ليظهر للطالب بلغته
                        api.post(`/playback/${res.token}/ping`, { position: Math.floor(el.currentTime) }, { quiet: true })
                            .then(() => block(ShieldWarning, t('تعذّر متابعة البث. أعد المحاولة.'), true))
                            .catch((err) => block(err.status === 409 ? Devices : ShieldWarning, reasonOf(err) ?? t('تعذّر متابعة البث.'), true));
                        return;
                    }
                    if (!data.fatal) return;
                    if (data.type === Hls.ErrorTypes.NETWORK_ERROR) hls.startLoad();
                    else if (data.type === Hls.ErrorTypes.MEDIA_ERROR) hls.recoverMediaError();
                    else { setPhase('error'); setNotice({ icon: ShieldWarning, text: t('تعذّر تشغيل الفيديو.'), action: true }); }
                });
                hls.loadSource(src);
                hls.attachMedia(el);
            } else {
                // Safari على الآيفون القديم يشغّل HLS المشفّر مباشرة
                el.src = src;
            }
            if (resumeAt) el.addEventListener('loadedmetadata', () => { el.currentTime = resumeAt; el.play().catch(() => {}); }, { once: true });
            setPhase('ready');

            if (res.mode === 'hls') startBeat(res);
        }).catch((err) => {
            if (cancelled) return;
            setPhase('error');
            setNotice({ icon: ShieldWarning, text: err.message || t('تعذّر تشغيل الفيديو.'), action: true });
        });

        return () => {
            cancelled = true;
            clearInterval(beat);
            hlsRef.current?.destroy();
            hlsRef.current = null;
            const s = sessionRef.current;
            if (s?.token) api.post(`/playback/${s.token}/stop`, {}, { quiet: true }).catch(() => {});
            sessionRef.current = null;
        };
    }, [lectureId, attempt, block]);

    // ---------- أدوات المطوّر (للطلاب على الكمبيوتر) ----------
    useEffect(() => {
        if (phase !== 'ready' || !sessionRef.current?.guard || navigator.maxTouchPoints > 0) return;
        const onChange = (open) => {
            if (!open) return;
            const s = sessionRef.current;
            if (s?.token) api.post(`/playback/${s.token}/ping`, { devtools: true }, { quiet: true }).catch(() => {});
            block(ShieldWarning, t('أُوقف الفيديو لأن أدوات المطوّر مفتوحة. أغلقها ثم تابع.'), true);
        };
        addListener(onChange);
        launch();
        return () => { removeListener(onChange); stopDetector(); };
    }, [phase, block]);

    // ---------- اختصارات تصوير الشاشة: تنبيه «ممنوع التصوير» + إيقاف + تسجيل المحاولة ----------
    // نظام الماك يلتقط Cmd+Shift+3/4/5 قبل أن يصل الرقم للصفحة، لذا نُخفي الفيديو فور ضغط Cmd+Shift معاً
    // (قبل الرقم)، فتخرج الصورة فارغة. إن تبعها حرف عادي (اختصار متصفح مثل Cmd+Shift+T) يعود الفيديو فوراً.
    useEffect(() => {
        if (phase !== 'ready') return;
        let suspect = false;
        let timer;
        const caught = (shortcut) => {
            suspect = false;
            clearTimeout(timer);
            video.current?.pause();
            setShield(true);
            setCaptureAlert(shortcut);
            // PrintScreen على ويندوز ينسخ الشاشة للحافظة؛ نحاول استبدالها
            if (shortcut === 'PrintScreen') navigator.clipboard?.writeText(' ').catch(() => {});
            const s = sessionRef.current;
            if (s?.token) api.post(`/playback/${s.token}/capture`, { shortcut }, { quiet: true }).catch(() => {});
        };
        const clear = () => { suspect = false; clearTimeout(timer); setShield(false); };
        const isModifier = (key) => ['meta', 'os', 'shift', 'control', 'alt'].includes(key);
        const onDown = (e) => {
            const key = (e.key || '').toLowerCase();
            if (key === 'printscreen' || e.code === 'PrintScreen') return caught('PrintScreen');
            if (e.metaKey && e.shiftKey) {
                if (['Digit3', 'Digit4', 'Digit5', 'Digit6'].includes(e.code)) return caught(`Cmd+Shift+${e.code.slice(-1)}`);
                if (e.code === 'KeyS') return caught('Win+Shift+S');
                if (isModifier(key)) {
                    // Cmd/Win + Shift معاً: نُخفي الفيديو احتياطاً قبل أن يلتقط النظام الصورة
                    suspect = true;
                    setShield(true);
                    clearTimeout(timer);
                    timer = setTimeout(() => suspect && caught('Cmd+Shift'), 1500);
                    return;
                }
            }
            // حرف عادي بعد Cmd+Shift = اختصار متصفح وليس تصويراً
            if (suspect && !isModifier(key)) clear();
        };
        const onUp = (e) => {
            const key = (e.key || '').toLowerCase();
            if (key === 'printscreen' || e.code === 'PrintScreen') return caught('PrintScreen');
            // رُفعت Cmd/Shift دون أي حرف وصل للصفحة: النظام أخذ الرقم ⇐ محاولة تصوير
            if (suspect && isModifier(key)) caught('Cmd+Shift+3/4/5');
        };
        const onBlur = () => { if (suspect) caught('Cmd/Win+Shift'); };
        window.addEventListener('keydown', onDown, true);
        window.addEventListener('keyup', onUp, true);
        window.addEventListener('blur', onBlur);
        return () => {
            clearTimeout(timer);
            window.removeEventListener('keydown', onDown, true);
            window.removeEventListener('keyup', onUp, true);
            window.removeEventListener('blur', onBlur);
        };
    }, [phase]);

    // ---------- الرسم على Canvas مع العلامة المائية ----------
    useEffect(() => {
        if ((phase !== 'ready' && phase !== 'blocked') || vdo) return;
        const c = canvas.current;
        const ctx = c.getContext('2d', { alpha: false });
        const wm = sessionRef.current?.watermark;
        let raf;
        const draw = (now) => {
            const v = video.current;
            if (v && v.videoWidth) {
                const w = Math.min(v.videoWidth, 1920);
                const h = Math.round((w * v.videoHeight) / v.videoWidth);
                if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
                if (v.readyState >= 2) ctx.drawImage(v, 0, 0, w, h);
                if (wm) marks(ctx, w, h, wm, now);
            }
            raf = requestAnimationFrame(draw);
        };
        raf = requestAnimationFrame(draw);
        return () => cancelAnimationFrame(raf);
    }, [phase]);

    const marks = (ctx, w, h, wm, now) => {
        // 1) علامة خفية شبه شفافة تغطي الإطار كله (تبقى حتى لو قُصّ الفيديو أو غُطّيت العلامة الظاهرة)
        ctx.save();
        ctx.translate(w / 2, h / 2);
        ctx.rotate(-0.35);
        ctx.font = `600 ${Math.round(h * 0.024)}px system-ui, sans-serif`;
        const step = ctx.measureText(wm.code).width + h * 0.12;
        for (let y = -h, row = 0; y < h; y += h * 0.11, row++) {
            ctx.fillStyle = row % 2 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.05)';
            for (let x = -w + (row % 2) * step * 0.5; x < w; x += step) ctx.fillText(wm.code, x, y);
        }
        ctx.restore();

        // 2) علامة ظاهرة تتنقل في أماكن وأوقات عشوائية مع تلاشٍ ناعم
        const m = markRef.current;
        if (now > m.until) {
            m.x = rand(0.04, 0.6);
            m.y = rand(0.1, 0.88);
            m.from = now;
            m.until = now + rand(7000, 18000);
        }
        const fade = Math.min(1, (now - m.from) / 600, (m.until - now) / 600);
        const size = Math.max(12, Math.round(h * 0.03));
        ctx.save();
        ctx.globalAlpha = 0.6 * Math.max(0, fade);
        ctx.font = `600 ${size}px system-ui, sans-serif`;
        ctx.lineWidth = Math.max(2, size / 6);
        ctx.strokeStyle = 'rgba(0,0,0,0.35)';
        ctx.fillStyle = 'rgba(255,255,255,0.9)';
        const lines = [`${wm.name} · ${wm.email}`, wm.code];
        lines.forEach((text, i) => {
            const y = m.y * h + i * size * 1.3;
            ctx.strokeText(text, m.x * w, y);
            ctx.fillText(text, m.x * w, y);
        });
        ctx.restore();
    };

    // ---------- أحداث الفيديو ----------
    const onTime = (e) => {
        setTime(e.currentTarget.currentTime);
        const b = e.currentTarget.buffered;
        if (b.length) setBuffered(b.end(b.length - 1));
        onTimeUpdate?.(e);
    };

    // ---------- أدوات التحكم ----------
    const toggle = () => {
        const v = video.current;
        if (!v || phase !== 'ready') return;
        v.paused ? v.play().catch(() => {}) : v.pause();
    };
    const [seekFlash, setSeekFlash] = useState(null); // { side, amount, key }
    const seekBy = (s) => {
        const v = video.current;
        if (!v) return;
        v.currentTime = Math.min(Math.max(0, v.currentTime + s), v.duration || 0);
        setTime(v.currentTime);
    };
    // نقرة واحدة: تشغيل/إيقاف. نقرتان: يسار = رجوع 10، يمين = تقديم 10، الوسط = ملء الشاشة (مثل يوتيوب)
    const tapTimer = useRef(null);
    const tapCount = useRef(0);
    const onSurfaceTap = (e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        const x = (e.clientX - rect.left) / rect.width;
        tapCount.current += 1;
        clearTimeout(tapTimer.current);
        if (tapCount.current >= 2) {
            tapCount.current = 0;
            if (x < 0.35) { seekBy(-10); setSeekFlash({ side: 'left', amount: -10, key: Date.now() }); }
            else if (x > 0.65) { seekBy(10); setSeekFlash({ side: 'right', amount: 10, key: Date.now() }); }
            else toggleFull();
            poke();
            return;
        }
        tapTimer.current = setTimeout(() => { tapCount.current = 0; toggle(); poke(); }, 260);
    };
    useEffect(() => {
        if (!seekFlash) return;
        const timer = setTimeout(() => setSeekFlash(null), 650);
        return () => clearTimeout(timer);
    }, [seekFlash]);
    const isFull = () => document.fullscreenElement === box.current || document.webkitFullscreenElement === box.current;
    const toggleFull = () => {
        const el = box.current;
        if (pseudoFull) return setPseudoFull(false);
        if (isFull()) {
            screen.orientation?.unlock?.();
            return (document.exitFullscreen || document.webkitExitFullscreen)?.call(document);
        }
        const req = el.requestFullscreen || el.webkitRequestFullscreen;
        // الآيفون لا يدعم ملء الشاشة للعناصر؛ نملأ النافذة بدلاً من مشغّله الأصلي (الذي لا يحمل العلامة)
        if (!req) return setPseudoFull(true);
        Promise.resolve(req.call(el))
            // أندرويد: تدوير الشاشة أفقياً تلقائياً في وضع ملء الشاشة
            .then(() => screen.orientation?.lock?.('landscape').catch(() => {}))
            .catch(() => setPseudoFull(true));
    };
    // ملء النافذة (آيفون): منع تمرير الصفحة خلفه، وتتبّع اتجاه الهاتف لتدوير الفيديو أفقياً
    useEffect(() => {
        if (!pseudoFull) return;
        const onResize = () => setPortrait(window.innerHeight > window.innerWidth);
        onResize();
        const html = document.documentElement;
        const prev = html.style.overflow;
        html.style.overflow = 'hidden';
        window.addEventListener('resize', onResize);
        window.addEventListener('orientationchange', onResize);
        return () => {
            html.style.overflow = prev;
            window.removeEventListener('resize', onResize);
            window.removeEventListener('orientationchange', onResize);
        };
    }, [pseudoFull]);
    // الهاتف عمودي: ندير المشغّل 90° ليملأ الشاشة بالعرض مثل يوتيوب
    const fullStyle = pseudoFull
        ? portrait
            ? { position: 'fixed', top: 0, left: 0, width: '100dvh', height: '100vw', transform: 'rotate(90deg) translateY(-100%)', transformOrigin: 'top left', zIndex: 80 }
            : { position: 'fixed', inset: 0, width: '100vw', height: '100dvh', zIndex: 80 }
        : undefined;
    useEffect(() => {
        const sync = () => setFull(isFull());
        document.addEventListener('fullscreenchange', sync);
        document.addEventListener('webkitfullscreenchange', sync);
        return () => { document.removeEventListener('fullscreenchange', sync); document.removeEventListener('webkitfullscreenchange', sync); };
    }, []);
    const poke = () => {
        setControls(true);
        clearTimeout(hideTimer.current);
        hideTimer.current = setTimeout(() => !video.current?.paused && setControls(false), 2600);
    };
    const onKey = (e) => {
        const k = e.key.toLowerCase();
        if (k === ' ' || k === 'k') { e.preventDefault(); toggle(); }
        else if (k === 'arrowright') seekBy(document.dir === 'rtl' ? -5 : 5);
        else if (k === 'arrowleft') seekBy(document.dir === 'rtl' ? 5 : -5);
        else if (k === 'f') toggleFull();
        else if (k === 'm') { video.current.muted = !video.current.muted; setMuted(video.current.muted); }
        poke();
    };

    const onVdoReady = (v) => {
        setVideo(v);
        const ev = () => ({ currentTarget: v });
        v.addEventListener('loadedmetadata', () => { setDuration(v.duration); onLoadedMetadata?.(ev()); });
        v.addEventListener('timeupdate', () => { setTime(v.currentTime); onTimeUpdate?.(ev()); });
        v.addEventListener('ended', () => { setPlaying(false); onEnded?.(ev()); });
        v.addEventListener('play', () => setPlaying(true));
        v.addEventListener('pause', () => setPlaying(false));
    };

    const pct = duration ? (time / duration) * 100 : 0;
    const bufPct = duration ? (buffered / duration) * 100 : 0;

    return (
        <div ref={box} tabIndex={0} onKeyDown={onKey} onMouseMove={poke} onTouchStart={poke} style={fullStyle}
            onContextMenu={(e) => e.preventDefault()} onDragStart={(e) => e.preventDefault()}
            className={`group/sv overflow-hidden bg-black outline-none select-none ${pseudoFull ? '' : 'relative size-full'} ${controls || !playing ? '' : 'cursor-none'}`}>
            {vdo?.mode === 'kinescope' && <KinescopeFrame session={vdo} onReady={onVdoReady} hidden={captureAlert || shield} />}
            {/* عنصر الفيديو الحقيقي مخفي؛ ما يراه الطالب هو الـ Canvas */}
            {!vdo && <video ref={setVideo} playsInline disablePictureInPicture disableRemotePlayback controlsList="nodownload noplaybackrate noremoteplayback"
                className="pointer-events-none absolute top-0 left-0 h-px w-px opacity-[0.02]" aria-hidden
                onLoadedMetadata={(e) => { setDuration(e.currentTarget.duration); onLoadedMetadata?.(e); }}
                onDurationChange={(e) => setDuration(e.currentTarget.duration)}
                onTimeUpdate={onTime} onEnded={(e) => { setPlaying(false); onEnded?.(e); }}
                onPlay={() => { setPlaying(true); poke(); }} onPause={() => { setPlaying(false); setControls(true); }}
                onWaiting={() => setBuffering(true)} onPlaying={() => setBuffering(false)} onCanPlay={() => setBuffering(false)}
                onVolumeChange={(e) => { setMuted(e.currentTarget.muted); setVolume(e.currentTarget.volume); }} />}
            {!vdo && <canvas ref={canvas} onClick={onSurfaceTap} className={`block size-full object-contain ${captureAlert || shield ? 'invisible' : ''}`} />}
            {shield && !captureAlert && <div className="absolute inset-0 z-20 bg-white" aria-hidden />}

            {seekFlash && (
                <div key={seekFlash.key} aria-hidden className={`pointer-events-none absolute inset-y-0 grid w-1/3 place-items-center bg-white/10 ${seekFlash.side === 'left' ? 'left-0 rounded-r-[50%]' : 'right-0 rounded-l-[50%]'}`}>
                    <span className="flex flex-col items-center gap-1 text-white drop-shadow">
                        {seekFlash.amount < 0 ? <ArrowCounterClockwise size={30} weight="bold" /> : <ArrowClockwise size={30} weight="bold" />}
                        <b className="text-sm tabular-nums" dir="ltr">{seekFlash.amount > 0 ? '+10' : '−10'}</b>
                    </span>
                </div>
            )}

            {captureAlert && (
                <div role="alertdialog" aria-modal="true" className="absolute inset-0 z-20 grid place-items-center bg-white p-6 text-center">
                    <div className="max-w-sm">
                        <span className="mx-auto grid size-16 place-items-center rounded-full bg-red-50 text-red-600 ring-8 ring-red-50/60"><CameraSlash size={34} /></span>
                        <p className="mt-4 text-lg font-bold text-slate-900">{t('ممنوع تصوير الشاشة')}</p>
                        <p className="mt-2 text-sm leading-relaxed text-slate-600">{t('رُصدت محاولة تصوير وسُجّلت باسمك. هذا الفيديو محمي ويحمل اسمك وبريدك، ونشره مخالف لشروط الاستخدام.')}</p>
                        <button className="btn btn-primary btn-sm mt-5" onClick={() => { setCaptureAlert(null); setShield(false); box.current?.focus(); }}>{t('فهمت، تابع المشاهدة')}</button>
                    </div>
                </div>
            )}

            {(phase === 'loading' || (phase === 'ready' && !vdo && buffering)) && (
                <span className="pointer-events-none absolute inset-0 grid place-items-center"><span className="size-11 animate-spin rounded-full border-4 border-white/25 border-t-white" /></span>
            )}

            {phase === 'processing' && (
                <div className="absolute inset-0 grid place-items-center bg-sky-50 p-6 text-center">
                    <div>
                        <Hourglass size={44} weight="thin" className="mx-auto text-sky-600" />
                        <p className="mt-3 font-semibold text-slate-800">{t('يجري تجهيز النسخة المحمية من هذا الفيديو')}</p>
                        <p className="mt-1 text-sm text-slate-500">{t('عادةً يستغرق ذلك دقائق. أعد المحاولة بعد قليل.')}</p>
                        <button className="btn btn-primary btn-sm mt-4" onClick={() => setAttempt((a) => a + 1)}><ArrowClockwise /> {t('إعادة المحاولة')}</button>
                    </div>
                </div>
            )}

            {notice && (
                <div className="absolute inset-0 grid place-items-center bg-white/95 p-6 text-center">
                    <div className="max-w-sm">
                        <notice.icon size={44} weight="thin" className="mx-auto text-sky-600" />
                        <p className="mt-3 font-semibold text-slate-800">{notice.text}</p>
                        {notice.action && <button className="btn btn-primary btn-sm mt-4" onClick={() => setAttempt((a) => a + 1)}><Play weight="fill" /> {t('تابع المشاهدة هنا')}</button>}
                    </div>
                </div>
            )}

            {phase === 'ready' && !vdo && !playing && !buffering && (
                <button onClick={toggle} className="absolute inset-0 m-auto grid size-16 place-items-center rounded-full bg-white/90 text-sky-700 shadow-xl transition hover:scale-105" aria-label={t('تشغيل')}>
                    <Play size={28} weight="fill" />
                </button>
            )}

            {phase === 'ready' && !vdo && (
                <div dir="ltr" className={`absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 via-black/30 to-transparent px-3 pt-10 pb-2 text-white transition-opacity duration-300 sm:px-4 ${controls || !playing ? 'opacity-100' : 'pointer-events-none opacity-0'}`}>
                    <div className="group/bar relative h-4 cursor-pointer">
                        <div className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-white/25 transition-all group-hover/bar:h-1.5">
                            <div className="absolute inset-y-0 left-0 rounded-full bg-white/40" style={{ width: `${bufPct}%` }} />
                            <div className="absolute inset-y-0 left-0 rounded-full bg-sky-400" style={{ width: `${pct}%` }} />
                        </div>
                        <input type="range" min={0} max={duration || 0} step="0.1" value={time} aria-label={t('موضع التشغيل')}
                            onChange={(e) => { video.current.currentTime = Number(e.target.value); setTime(Number(e.target.value)); }}
                            className="absolute inset-0 w-full cursor-pointer opacity-0" />
                    </div>
                    <div className="mt-1 flex items-center gap-1 sm:gap-2">
                        <button onClick={toggle} className="grid size-9 place-items-center rounded-full hover:bg-white/15" aria-label={playing ? t('إيقاف مؤقت') : t('تشغيل')}>
                            {playing ? <Pause size={20} weight="fill" /> : <Play size={20} weight="fill" />}
                        </button>
                        <button onClick={() => { seekBy(-10); poke(); }} className="relative grid size-9 place-items-center rounded-full hover:bg-white/15" aria-label={t('رجوع 10 ثوانٍ')} title={t('رجوع 10 ثوانٍ')}>
                            <ArrowCounterClockwise size={24} />
                            <span className="absolute inset-0 grid place-items-center pt-0.5 text-[8.5px] font-bold">10</span>
                        </button>
                        <button onClick={() => { seekBy(10); poke(); }} className="relative grid size-9 place-items-center rounded-full hover:bg-white/15" aria-label={t('تقديم 10 ثوانٍ')} title={t('تقديم 10 ثوانٍ')}>
                            <ArrowClockwise size={24} />
                            <span className="absolute inset-0 grid place-items-center pt-0.5 text-[8.5px] font-bold">10</span>
                        </button>
                        <button onClick={() => { video.current.muted = !video.current.muted; }} className="grid size-9 place-items-center rounded-full hover:bg-white/15" aria-label={t('كتم الصوت')}>
                            {muted || volume === 0 ? <SpeakerSlash size={20} /> : <SpeakerHigh size={20} />}
                        </button>
                        <input type="range" min={0} max={1} step="0.05" value={muted ? 0 : volume} aria-label={t('مستوى الصوت')}
                            onChange={(e) => { video.current.volume = Number(e.target.value); video.current.muted = Number(e.target.value) === 0; }}
                            className="hidden w-20 accent-sky-400 sm:block" />
                        <span className="ms-1 text-xs tabular-nums text-white/85">{clock(time)} / {clock(duration)}</span>
                        <span className="flex-1" />
                        <div className="relative">
                            <button onClick={() => setSpeedMenu((o) => !o)} className="h-9 rounded-full px-2.5 text-xs font-bold tabular-nums hover:bg-white/15" aria-label={t('سرعة التشغيل')}>{speed}x</button>
                            {speedMenu && (
                                <ul className="absolute right-0 bottom-11 overflow-hidden rounded-xl bg-white py-1 text-sm text-slate-800 shadow-xl">
                                    {SPEEDS.map((s) => (
                                        <li key={s}><button onClick={() => { video.current.playbackRate = s; setSpeed(s); setSpeedMenu(false); }} className={`block w-full px-5 py-1.5 text-left tabular-nums hover:bg-sky-50 ${s === speed ? 'font-bold text-sky-700' : ''}`}>{s}x</button></li>
                                    ))}
                                </ul>
                            )}
                        </div>
                        <button onClick={toggleFull} className="grid size-9 place-items-center rounded-full hover:bg-white/15" aria-label={t('ملء الشاشة')}>
                            {full || pseudoFull ? <CornersIn size={20} /> : <CornersOut size={20} />}
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
}
