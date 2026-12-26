// Turns public/ into the finished site in _site/, with one real HTML page per post.
//
// The pages in public/ draw posts with JavaScript, so link previews and some search
// engines see them empty. This writes the same content straight into the HTML instead.
// GitHub runs it on every push. To preview it yourself: node build.js, then open _site/.
//
// To add a post, edit public/posts.json and push, the same as always.
// The About, Contact and Privacy pages come from pages/. One that still says TODO is left out.

const fs = require('fs');
const path = require('path');

const SITE_URL = 'https://college-chronicles.com';
const SITE_NAME = 'College Chronicles';
const SITE_DESCRIPTION =
  'A student journal of discoveries, recollections, and wisdom from the college admissions process.';
const SITE_IMAGE = 'college-chronicles.png';

const SOURCE = path.join(__dirname, 'public');
const OUTPUT = path.join(__dirname, '_site');
const PAGES = path.join(__dirname, 'pages');

// Tells Google which AdSense account this site belongs to. Must match public/ads.txt.
const ADSENSE_ID = 'pub-7542447702171530';

const INFO_PAGES = [
  { file: 'about.html', title: 'About', description: 'Who writes College Chronicles, and why.' },
  { file: 'contact.html', title: 'Contact', description: 'How to get in touch with College Chronicles.' },
  { file: 'privacy.html', title: 'Privacy Policy', description: 'What College Chronicles collects when you visit, and who collects it.' },
];
const RESERVED = ['index', 'archive', 'post', 'about', 'contact', 'privacy'];

// ---------- Helpers ----------

function escapeHtml(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// Swaps one piece of a page, and stops the build if that piece isn't there exactly once.
function swap(html, page, find, replacement) {
  const pieces = html.split(find);
  if (pieces.length !== 2) {
    throw new Error(`Expected to find this once in public/${page}, but found it ${pieces.length - 1} times: ${find}`);
  }
  return pieces.join(replacement);
}

const RENDER_SCRIPT = /<script id="render-posts">[\s\S]*?<\/script>/;
const TITLE = /<title>[^<]*<\/title>/;

const pageFor = post => `${encodeURIComponent(post.slug)}.html`;
const absolute = file => new URL(file, `${SITE_URL}/`).href;

// Dates in posts.json count as midnight UTC, so US visitors see the day before.
// The page still shows each visitor their own local date (see LOCAL_DATES). This is
// the version for readers without JavaScript, in US Eastern time.
const shownDate = post =>
  new Date(post.date).toLocaleDateString('en-US', { timeZone: 'America/New_York' });
const shownDateIso = post =>
  new Date(post.date).toLocaleDateString('en-CA', { timeZone: 'America/New_York' });

function previewTags({ title, description, url, image, type, published }) {
  const tags = [
    `<meta name="description" content="${escapeHtml(description)}">`,
    `<link rel="canonical" href="${escapeHtml(url)}">`,
    `<meta property="og:site_name" content="${escapeHtml(SITE_NAME)}">`,
    `<meta property="og:type" content="${type}">`,
    `<meta property="og:title" content="${escapeHtml(title)}">`,
    `<meta property="og:description" content="${escapeHtml(description)}">`,
    `<meta property="og:url" content="${escapeHtml(url)}">`,
    `<meta property="og:image" content="${escapeHtml(absolute(image))}">`,
    `<meta name="twitter:card" content="summary_large_image">`,
  ];
  if (published) tags.push(`<meta property="article:published_time" content="${published}">`);
  return tags.join('\n');
}

// ---------- Scripts that go in the finished pages ----------

const LOCAL_DATES = `
  document.querySelectorAll('[data-date]').forEach(el => {
    el.textContent = new Date(el.dataset.date).toLocaleDateString();
  });`;

const FADE_IN = `
  const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.classList.add('visible');
        observer.unobserve(entry.target);
      }
    });
  }, { threshold: 0.1 });

  document.querySelectorAll('.post-container').forEach(container => {
    observer.observe(container);
  });`;

// ---------- Pages ----------

function homePage(html, posts) {
  const cards = posts.map(post => `
    <div class="post-container">
      <h2 class="post-title"><a href="${pageFor(post)}">${escapeHtml(post.title)}</a></h2>
      <div class="post-date" data-date="${escapeHtml(post.date)}">${shownDate(post)}</div>${post.image ? `
      <img src="${escapeHtml(post.image)}" alt="${escapeHtml(post.title)}" class="post-image">` : ''}
      <div class="post-snippet">${escapeHtml(post.snippet || '')}</div>
    </div>`).join('');

  const tags = previewTags({
    title: SITE_NAME, description: SITE_DESCRIPTION, url: `${SITE_URL}/`, image: SITE_IMAGE, type: 'website',
  });
  // Cards start invisible and fade in, so show them right away if JavaScript is off.
  const noFade = '<noscript><style>.post-container { opacity: 1; transform: none; }</style></noscript>';

  html = swap(html, 'index.html', '</head>', `${tags}\n${noFade}\n</head>`);
  html = swap(html, 'index.html', '<div id="posts-wrapper"></div>', `<div id="posts-wrapper">${cards}\n  </div>`);
  return swap(html, 'index.html', RENDER_SCRIPT, `<script>${LOCAL_DATES}\n${FADE_IN}\n</script>`);
}

function archivePage(html, posts) {
  const rows = posts.map(post => `
      <div class="archive-post">
        <div class="archive-post-title"><a href="${pageFor(post)}">${escapeHtml(post.title)}</a></div>
        <div class="archive-post-date" data-date="${escapeHtml(post.date)}">${shownDate(post)}</div>
        <div class="archive-post-snippet">${escapeHtml(post.snippet || '')}</div>
      </div>`).join('');

  const tags = previewTags({
    title: `Archive - ${SITE_NAME}`, description: SITE_DESCRIPTION, url: absolute('archive.html'),
    image: SITE_IMAGE, type: 'website',
  });

  html = swap(html, 'archive.html', '</head>', `${tags}\n</head>`);
  html = swap(html, 'archive.html', '<div id="archive-list"></div>', `<div id="archive-list">${rows}\n    </div>`);
  return swap(html, 'archive.html', RENDER_SCRIPT, `<script>${LOCAL_DATES}\n</script>`);
}

function postPage(html, post) {
  const image = post.image
    ? `<img src="${escapeHtml(post.image)}" alt="${escapeHtml(post.title)}" class="post-image">\n  `
    : '';
  const tags = previewTags({
    title: post.title, description: post.snippet || SITE_DESCRIPTION, url: absolute(pageFor(post)),
    image: post.image || SITE_IMAGE, type: 'article', published: shownDateIso(post),
  });

  html = swap(html, 'post.html', TITLE, `<title>${escapeHtml(post.title)} - ${SITE_NAME}</title>\n${tags}`);
  html = swap(html, 'post.html', '<h1 class="post-title" id="post-title"></h1>',
    `<h1 class="post-title" id="post-title">${escapeHtml(post.title)}</h1>`);
  html = swap(html, 'post.html', '<div class="post-date" id="post-date"></div>',
    `<div class="post-date" id="post-date" data-date="${escapeHtml(post.date)}">${shownDate(post)}</div>`);
  html = swap(html, 'post.html', RENDER_SCRIPT, `<script>${LOCAL_DATES}\n</script>`);
  // Goes last, so nothing written in a post can be mistaken for a piece of the page.
  return swap(html, 'post.html', '<div class="post-content" id="post-content"></div>',
    `${image}<div class="post-content" id="post-content">${post.content || ''}</div>`);
}

// Links shared before this existed look like post.html?slug=road-to-act.
// This sends them to the new page and keeps any extra tracking bits, like utm_source.
function oldLinkPage(html, posts) {
  const pages = JSON.stringify(Object.fromEntries(posts.map(p => [p.slug, pageFor(p)]))).replace(/</g, '\\u003c');
  const redirect = `<script>
  (function () {
    const pages = new Map(Object.entries(${pages}));
    const params = new URLSearchParams(location.search);
    const page = pages.get(params.get('slug'));
    if (!page) return;
    params.delete('slug');
    const rest = params.toString();
    location.replace(page + (rest ? '?' + rest : '') + location.hash);
  })();
</script>`;
  const tags = [
    `<meta name="description" content="${escapeHtml(SITE_DESCRIPTION)}">`,
    `<meta property="og:site_name" content="${escapeHtml(SITE_NAME)}">`,
    `<meta property="og:type" content="website">`,
    `<meta property="og:title" content="${escapeHtml(SITE_NAME)}">`,
    `<meta property="og:description" content="${escapeHtml(SITE_DESCRIPTION)}">`,
    `<meta property="og:image" content="${escapeHtml(absolute(SITE_IMAGE))}">`,
    `<meta name="twitter:card" content="summary_large_image">`,
  ].join('\n');

  // The redirect goes first, so Google Analytics counts the visit once, on the new page.
  html = swap(html, 'post.html', '<head>', `<head>\n${redirect}`);
  return swap(html, 'post.html', TITLE, `<title>${SITE_NAME}</title>\n${tags}`);
}

function infoPage(html, page) {
  const tags = previewTags({
    title: `${page.title} - ${SITE_NAME}`, description: page.description, url: absolute(page.file),
    image: SITE_IMAGE, type: 'website',
  });
  html = swap(html, 'post.html', TITLE, `<title>${page.title} - ${SITE_NAME}</title>\n${tags}`);
  html = swap(html, 'post.html', '<h1 class="post-title" id="post-title"></h1>',
    `<h1 class="post-title" id="post-title">${page.title}</h1>`);
  html = swap(html, 'post.html', '<div class="post-date" id="post-date"></div>', '');
  html = swap(html, 'post.html', RENDER_SCRIPT, '');
  return swap(html, 'post.html', '<div class="post-content" id="post-content"></div>',
    `<div class="post-content" id="post-content">${page.content}</div>`);
}

// Adds what every page shares: the AdSense tag, and links to the finished info pages.
function withSharedParts(html, file, infoPages) {
  html = swap(html, file, '<meta charset="UTF-8"/>',
    `<meta charset="UTF-8"/>\n<meta name="google-adsense-account" content="ca-${ADSENSE_ID}">`);
  if (infoPages.length === 0) return html;
  const links = infoPages.map(page => `<a href="${page.file}">${page.title}</a>`);
  const style = `<style>
  .footer-links { margin-top: 20px; font-size: 0.9rem; }
  .footer-links a { color: #555; margin: 0 10px; }
</style>`;
  html = swap(html, file, '</head>', `${style}\n</head>`);
  const about = infoPages.find(page => page.file === 'about.html');
  if (about) {
    html = swap(html, file, /(?<=<a href="archive\.html">Archive<\/a>)(?=\s*<\/nav>)/, `\n      ${links[infoPages.indexOf(about)]}`);
  }
  return swap(html, file, '</footer>', `  <div class="footer-links">${links.join('')}</div>\n</footer>`);
}

// ---------- Build ----------

function readInfoPages() {
  const finished = INFO_PAGES
    .map(page => ({ ...page, content: fs.readFileSync(path.join(PAGES, page.file), 'utf8') }))
    .filter(page => {
      if (!page.content.includes('TODO')) return true;
      console.warn(`Left out ${page.file}, because pages/${page.file} still has a TODO in it.`);
      return false;
    });
  // A finished page can't link to one that was left out.
  const missing = INFO_PAGES.map(page => page.file).filter(file => !finished.some(page => page.file === file));
  for (const page of finished) {
    const dead = missing.find(file => page.content.includes(`href="${file}"`));
    if (dead) throw new Error(`pages/${page.file} links to ${dead}, so finish pages/${dead} first.`);
  }
  return finished;
}

function checkAdsTxt(text) {
  if (!text.includes(ADSENSE_ID)) throw new Error(`public/ads.txt doesn't have the ID from build.js in it: ${ADSENSE_ID}`);
}

function checkPosts(posts) {
  const seen = new Set();
  posts.forEach((post, i) => {
    const name = `Post ${i + 1} in posts.json (${post.title || 'no title'})`;
    for (const field of ['title', 'slug', 'date']) {
      if (!post[field]) throw new Error(`${name} needs a ${field}.`);
    }
    if (Number.isNaN(new Date(post.date).getTime())) throw new Error(`${name} has a date I can't read: ${post.date}`);
    if (/[\/\\]/.test(post.slug)) throw new Error(`${name} has a slash in its slug: ${post.slug}`);
    const key = post.slug.toLowerCase();
    if (RESERVED.includes(key)) throw new Error(`${name} can't use the slug "${post.slug}", because the site already has that page.`);
    if (seen.has(key)) throw new Error(`${name} has the same slug as another post: ${post.slug}`);
    seen.add(key);
  });
}

function build() {
  const read = file => fs.readFileSync(path.join(SOURCE, file), 'utf8');
  const posts = JSON.parse(read('posts.json'));
  checkPosts(posts);
  posts.sort((a, b) => new Date(b.date) - new Date(a.date));
  checkAdsTxt(read('ads.txt'));
  const infoPages = readInfoPages();

  fs.rmSync(OUTPUT, { recursive: true, force: true });
  fs.cpSync(SOURCE, OUTPUT, { recursive: true });
  const write = (file, html) => fs.writeFileSync(path.join(OUTPUT, file), html);
  const share = file => withSharedParts(read(file), file, infoPages);

  const template = share('post.html');
  write('index.html', homePage(share('index.html'), posts));
  write('archive.html', archivePage(share('archive.html'), posts));
  write('post.html', oldLinkPage(template, posts));
  posts.forEach(post => write(`${post.slug}.html`, postPage(template, post)));
  infoPages.forEach(page => write(page.file, infoPage(template, page)));

  console.log(`Built ${posts.length} post pages and ${infoPages.length} info pages into _site/`);
}

try {
  build();
} catch (err) {
  console.error(`Build stopped: ${err.message}`);
  process.exit(1);
}
