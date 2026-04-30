// Utilities to resolve image URLs (help with Imgur page links vs direct image links)
export async function resolveImageUrl(inputUrl) {
  if (!inputUrl) throw new Error('No URL provided');
  const tried = [];

  function pushUnique(u) { if (u && !tried.includes(u)) tried.push(u); }

  try {
    const u = new URL(inputUrl, location.href);
    // Imgur special handling
    if (u.hostname.endsWith('imgur.com')) {
      // If it's already i.imgur.com with extension, use it
      if (u.hostname === 'i.imgur.com' && /\.(jpg|jpeg|png|gif)$/i.test(u.pathname)) {
        pushUnique(u.href);
      } else {
        const parts = u.pathname.split('/').filter(Boolean);
        if (parts.length) {
          const last = parts[parts.length - 1];
          if (/\.(jpg|jpeg|png|gif)$/i.test(last)) pushUnique(`https://i.imgur.com/${last}`);
          else {
            const id = last;
            ['png','jpg','jpeg','gif'].forEach(ext => pushUnique(`https://i.imgur.com/${id}.${ext}`));
          }
        }
      }
    }
    // also try the original URL last
    pushUnique(u.href);
  } catch (e) {
    pushUnique(inputUrl);
  }

  // Try candidates sequentially until one loads
  return new Promise((resolve, reject) => {
    let i = 0;
    const placeholderTimeout = 6000;
    function tryNext() {
      if (i >= tried.length) return reject(new Error('No se pudo cargar la imagen'));
      const candidate = tried[i++];
      const img = new Image();
      let done = false;
      const timer = setTimeout(() => {
        if (done) return; done = true; img.src = ''; tryNext();
      }, placeholderTimeout);
      img.onload = () => { if (done) return; done = true; clearTimeout(timer); resolve(candidate); };
      img.onerror = () => { if (done) return; done = true; clearTimeout(timer); tryNext(); };
      img.src = candidate;
    }
    tryNext();
  });
}
