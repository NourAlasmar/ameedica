// مشغّل Kinescope عبر IFrame Player API: يُنشأ بالكود حتى نمرّر رمز التفويض (DRM) والعلامة المائية باسم الطالب
// دون أن يظهرا في رابط يمكن تعديله، ونغلّفه بكائن يشبه عنصر الفيديو (currentTime و play والأحداث).
let factory;
const loadFactory = () => (factory ??= new Promise((resolve, reject) => {
    if (window.Kinescope?.IframePlayer) return resolve(window.Kinescope.IframePlayer);
    const previous = window.onKinescopeIframeAPIReady;
    window.onKinescopeIframeAPIReady = (f) => { previous?.(f); resolve(f); };
    const script = document.createElement('script');
    script.src = 'https://player.kinescope.io/latest/iframe.player.js';
    script.async = true;
    script.onerror = () => { factory = null; reject(new Error('Kinescope player failed to load')); };
    document.head.appendChild(script);
}));

let seq = 0;

/** ينشئ المشغّل داخل العنصر element ويعيد { player, video } */
export async function createKinescope(element, { play, auth, watermark }) {
    const f = await loadFactory();
    const id = `kinescope-${++seq}`;
    const holder = document.createElement('div');
    holder.id = id;
    holder.style.cssText = 'width:100%;height:100%';
    element.replaceChildren(holder);
    const player = await f.create(id, {
        url: play,
        size: { width: '100%', height: '100%' },
        // الآيفون: ملء النافذة بدل مشغّل النظام حتى تبقى العلامة المائية ظاهرة
        behavior: { fullscreenFallback: 'pseudo', playsInline: true, preload: 'metadata', localStorage: { time: false } },
        ui: watermark ? { watermark: { text: watermark, mode: 'random', scale: 0.25 } } : undefined,
        playlist: [{ drm: { auth: { token: auth } } }],
    });
    return { player, video: kinescopeVideo(player) };
}

function kinescopeVideo(player) {
    const listeners = {};
    const st = { currentTime: 0, duration: 0, paused: true, muted: false, volume: 1, rate: 1 };
    const E = player.Events;
    const v = {
        get currentTime() { return st.currentTime; },
        set currentTime(s) { st.currentTime = s; player.seekTo(s); },
        get duration() { return st.duration; },
        get paused() { return st.paused; },
        get muted() { return st.muted; },
        set muted(m) { st.muted = m; m ? player.mute() : player.unmute(); },
        get volume() { return st.volume; },
        set volume(x) { st.volume = x; player.setVolume(x); },
        get playbackRate() { return st.rate; },
        set playbackRate(r) { st.rate = r; player.setPlaybackRate(r); },
        buffered: { length: 0 },
        play() { return player.play(); },
        pause() { return player.pause(); },
        addEventListener(type, fn) { (listeners[type] ??= []).push(fn); },
        removeEventListener(type, fn) { listeners[type] = (listeners[type] || []).filter((x) => x !== fn); },
    };
    const emit = (type) => (listeners[type] || []).forEach((fn) => fn({ type, currentTarget: v }));
    const setDuration = (d) => {
        if (!d || d === st.duration) return;
        const first = !st.duration;
        st.duration = d;
        if (first) emit('loadedmetadata');
    };
    player.on(E.Loaded, ({ data }) => { st.currentTime = data?.currentTime ?? 0; setDuration(data?.duration); });
    player.on(E.DurationChange, ({ data }) => setDuration(data?.duration));
    player.on(E.TimeUpdate, ({ data }) => { st.currentTime = data?.currentTime ?? st.currentTime; emit('timeupdate'); });
    player.on(E.Playing, () => { st.paused = false; emit('play'); });
    player.on(E.Pause, () => { st.paused = true; emit('pause'); });
    player.on(E.Ended, () => { st.paused = true; emit('ended'); });
    player.getDuration().then(setDuration).catch(() => {});
    return v;
}
