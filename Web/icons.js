globalThis.Graphics = (() => {
  const paths = {
    add: 'M12 5v14M5 12h14',
    minus: 'M5 12h14',
    close: 'M6 6l12 12M6 18 18 6',
    left: 'm14.5 6-6 6 6 6',
    right: 'm9.5 6 6 6-6 6',
    down: 'm6 9 6 6 6-6',
    up: 'm6 15 6-6 6 6',
    back: 'M20 12H4m7-7-7 7 7 7',
    next: 'M4 12h16m-7-7 7 7-7 7',
    click: 'm5 4 14 7-6.2 1.8L10 19 5 4Zm8 9 6 6',
    pointer:
      'm8.2 8.2 11.6 4.2-5 2.4-2.4 5L8.2 8.2ZM5 5 3 3m5.4 1V1.5M4 8.4H1.5m11.2-3.1 1.8-1.8M5.2 12.9l-1.7 1.7',
    cross: 'M12 2v5m0 10v5M2 12h5m10 0h5M4 12a8 8 0 1 1 16 0 8 8 0 0 1-16 0ZM11 12h2',
    view: 'M2 12S6 5 12 5s10 7 10 7-4 7-10 7S2 12 2 12Zm7 0a3 3 0 1 1 6 0 3 3 0 1 1-6 0Z',
    hide: 'M3 3l18 18M10 5.2A10 10 0 0 1 12 5c6 0 10 7 10 7s-.9 1.6-2.8 3.4M6.2 6.9A21 21 0 0 0 2 12s4 7 10 7a10 10 0 0 0 5-1.4M10 10a3 3 0 0 0 4 4',
    lock: 'M6 10h12a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2ZM8 10V7a4 4 0 0 1 8 0v3m-4 4v3',
    export: 'M12 16V3m-5 5 5-5 5 5M4 13v6a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-6',
    load: 'M12 3v13m-5-5 5 5 5-5M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4',
    play: 'M7 4.8a1 1 0 0 1 1.53-.84l11 7.2a1 1 0 0 1 0 1.68L8.53 20A1 1 0 0 1 7 19.2Z',
    hand: 'M9 10V5a1.5 1.5 0 1 1 3 0v6m0-3a1.5 1.5 0 1 1 3 0v4m0-3a1.5 1.5 0 1 1 3 0v4m0-2a1.5 1.5 0 1 1 3 0v4a6 6 0 0 1-6 6h-3c-3 0-5-3-7-5l-2-3c-1-2 1-3 2-2l4 4v-5',
    undo: 'M3 9h11a6 6 0 0 1 0 12h-2M3 9l5-5M3 9l5 5',
    redo: 'M21 9H10a6 6 0 0 0 0 12h2m9-12-5-5m5 5-5 5',
    retry: 'M4 11a8 8 0 1 1 1 5M4 5v6h6',
    search: 'M3 10a7 7 0 1 1 14 0 7 7 0 1 1-14 0ZM15 15l6 6',
    zoom: 'M3 10a7 7 0 1 1 14 0 7 7 0 1 1-14 0ZM15 15l6 6M7 10h6m-3-3v6',
    shrink: 'M3 10a7 7 0 1 1 14 0 7 7 0 1 1-14 0ZM15 15l6 6M7 10h6',
    fit: 'M4 9V4h5m6 0h5v5M4 15v5h5m6 0h5v-5',
    ok: 'm4 12 5 5L20 6',
    info: 'M3 12a9 9 0 1 0 18 0 9 9 0 0 0-18 0ZM12 11v5m0-9v.4',
    help: 'M3 12a9 9 0 1 0 18 0 9 9 0 0 0-18 0Zm6.3-3a2.8 2.8 0 1 1 4.4 2.6C12.3 12.5 12 13 12 14m0 2.7v.2',
    bulb: 'M9 17c0-3-4-4.1-4-8a7 7 0 1 1 14 0c0 3.9-4 5-4 8H9Zm1 4h4',
    menu: 'M4 6h16M4 12h16M4 18h16',
    list: 'M9 6h12M9 12h12M9 18h12M3 6h1m-1 6h1m-1 6h1',
    file: 'M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9Zm0 0v6h6M8 13h8m-8 4h5',
    folder: 'M4 6h6l2 2h8a2 2 0 0 1 2 2l-1 8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2L2 8a2 2 0 0 1 2-2Z',
    save: 'M5 3h10l6 6v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2ZM8 3v6h7V3M7 21v-7h10v7',
    edit: 'm4 15 12-12a2 2 0 0 1 3 0l2 2a2 2 0 0 1 0 3L9 20l-6 1 1-6Zm10-9 5 5',
    copy: 'M10 9h9a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-9a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2Zm6-4a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2',
    trash: 'M3 6h18M9 6V3h6v3m-9 0 1 14h10l1-14m-8 4v6m4-6v6',
    picture:
      'M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2ZM3 17l5-5 4 4 3-3 6 6M13 8a1.5 1.5 0 1 1 3 0 1.5 1.5 0 0 1-3 0Z',
    movie:
      'M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Zm2 0v18M17 3v18M3 8h4m-4 8h4m10-8h4m-4 8h4M7 12h10',
    magnet: 'M4 4h5v9a3 3 0 0 0 6 0V4h5v9a8 8 0 1 1-16 0V4Zm0 5h5m6 0h5',
    pause: 'M8 5v14m8-14v14',
    window: 'M3 5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2ZM3 9h18M7 6h.25m2.8 0h.25',
    print: 'M6 8V3h12v5M6 17H3V8h18v9h-3M6 13h12v8H6Zm11-2h1',
    type: 'M4 18 9 5l5 13m-8-4h6m10 4v-7h-5m5 3h-4a2 2 0 0 0 0 4h4',
    message: 'M4 18V6a3 3 0 0 1 3-3h10a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3H9l-5 4v-3ZM8 8h8m-8 4h5',
    flag: 'M5 21V4c5-4 9 4 15 0v10c-6 4-10-4-15 0',
    more: 'M5 12h.2m6.7 0h.2m6.7 0h.2',
    book: 'M12 6C8 3 5 4 2 4v15c3-1 6-1 10 1 4-2 7-2 10-1V4c-3 0-6-1-10 2Zm0 0v14',
    sound: 'M3 9h4l5-4v14l-5-4H3Zm13 0q3 3 0 6m3-9q6 6 0 12',
    silent: 'M3 9h4l5-4v14l-5-4H3Zm13 1 5 5m0-5-5 5',
    target: 'M3 12a9 9 0 1 0 18 0 9 9 0 0 0-18 0Zm5 0a4 4 0 1 0 8 0 4 4 0 1 0-8 0ZM12 12h.1',
    time: 'M3 12a9 9 0 1 0 18 0 9 9 0 0 0-18 0ZM12 7v5l3 2',
    screen: 'M3 4h18v13H3Zm9 13v4m-4 0h8',
    move: 'M12 2v20M2 12h20M9 5l3-3 3 3M5 9l-3 3 3 3m14-6 3 3-3 3m-4 4-3 3-3-3',
    key: 'M2 6h20v13H2ZM6 10h.2m3.7 0h.2m3.7 0h.2m3.7 0h.2M8 15h8',
    skip: 'M6 5l10 7-10 7ZM19 5v14',
    check: 'M3 12a9 9 0 1 0 18 0 9 9 0 0 0-18 0Zm5 0 3 3 5-6'
  }
  function icon(name, size = 18) {
    return `<svg aria-hidden="true" class="ico ico-${name}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="${name === 'play' ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="${name === 'more' ? 3.5 : 1.75}" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[name]}"/></svg>`
  }
  function logo() {
    return `<svg viewBox="0 0 44 44" class="mark" aria-hidden="true"><rect width="44" height="44" rx="13" fill="#D1F969"/><g stroke="#152018" stroke-linecap="round" stroke-linejoin="round"><path stroke-width="2.8" d="M16 15.5 35 23l-8.3 3.5-3.3 8.3Z" fill="#152018"/><path stroke-width="3.1" d="m8.8 8.9 3.1 3.2M18.5 6v4.1M6.2 18.6h4m12.9-6.1 3.2-3.1M12 23l-3 3"/></g></svg>`
  }
  const esc = (text) =>
    String(text)
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
      .replaceAll("'", '&#39;')
  const pos = (b) => `left:${100 * b.x}%;top:${100 * b.y}%;width:${100 * b.w}%;height:${100 * b.h}%`
  const pad = (n) => String(n).padStart(2, '0')
  function trace(a, b, src) {
    const x = a.x + a.w / 2,
      y = a.y + a.h / 2,
      dx = b.x + b.w / 2 - x,
      dy = b.y + b.h / 2 - y
    const length = Math.hypot(dx * src.w, dy * src.h)
    if (length < 1) return ''
    const crossing = (r) => Math.min(Math.abs(r.w / (2 * dx)), Math.abs(r.h / (2 * dy)))
    const start = crossing(a),
      end = 1 - crossing(b)
    if (end <= start) return ''
    const angle = Math.atan2(dy * src.h, dx * src.w)
    return `<i aria-hidden="true" class="gesture-line" style="left:${100 * (x + start * dx)}%;top:${100 * (y + start * dy)}%;width:${(100 * length * (end - start)) / src.w}%;transform:rotate(${angle}rad)"></i>`
  }
  return { icon, logo, esc, pos, pad, trace }
})()
