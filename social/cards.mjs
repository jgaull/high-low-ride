// Turns sections of the site into 1080 by 1350 pictures. Used by slides.mjs and intro.mjs. Needs Google Chrome.
import { writeFileSync } from 'node:fs';
import { withPage } from './chrome.mjs';

// Half of 1080 by 1350, drawn at double size, which is about how big it looks on a phone.
const WIDE = 540, HIGH = 675;
const css = `
  body > :not(main), section { display:none !important; }
  main { margin:0; padding:0; }
  a { text-decoration:none; }
  .slide { display:flex !important; flex-direction:column; justify-content:center; align-items:stretch; gap:0; width:${WIDE}px; height:${HIGH}px; padding:34px 38px !important; }
  .slide h2 { font-size:57px; }
  .slide h2 + p { margin-top:14px; font-size:21px; line-height:1.35; font-weight:600; }
  .slide .cards { gap:12px; margin-top:24px; }
  .slide .cards > div { grid-template-columns:148px minmax(0,1fr); gap:16px; padding:13px 20px; }
  .slide .cards b { font-size:35px; }
  .slide .cards p { text-wrap:balance; font-size:19px; line-height:1.35; }
  .slide .cards strong { font-size:23px; }
  .slide.ride { padding-inline:34px !important; }
  .slide.ride h2 { font-size:56px; }
  .slide.ride h2 + p { margin-top:10px; font-size:20px; }
  .slide.ride .cards { gap:9px; margin-top:18px; }
  .slide.ride .cards > div { grid-template-columns:128px minmax(0,1fr); gap:14px; padding:9px 16px; }
  .slide.ride .cards b { font-size:31px; }
  .slide.ride .cards p { font-size:17px; }
  .slide.ride .cards strong { font-size:22px; }
  .slide.ride .cards strong ~ a { padding:0; }
  .slide.what h2 + p { font-size:23px; }
  .slide.what .cards { gap:14px; margin-top:28px; }
  .slide.what .cards > div { grid-template-columns:130px minmax(0,1fr); padding:22px; }
  .slide.what .cards b { font-size:40px; }
  .slide.what .cards p { font-size:23px; font-weight:700; }
  .slide.rare h2 + p { font-size:23px; }
  .slide.rare figure { margin-top:34px; }
  .slide.rare figcaption { font-size:20px; margin-bottom:10px; }
  .slide.rare .bars { height:270px; gap:5px; }
  .slide.rare .bars div { font-size:16px; font-weight:700; }
  .slide.rare .source { margin-top:24px; font-size:13px; line-height:1.4; }
  .slide.rare .source a { display:none; } /* links in posts can't be tapped */
  .slide.next { background:#b93227; color:#fff6ea; } /* matches the signup section */
  .slide.next .cards > div { display:block; padding:28px 24px 32px; background:#ffe3b8; border-color:#ffe3b8; color:#331631; }
  .slide.next .cards p { font-size:23px; font-weight:700; }
  .slide.next .cards b { display:block; margin-top:12px; font-size:59px; }`;
// The red page, the only one that isn't on the site.
const next = ({ title, line, label }) => `<section class="next"><h2>${title}</h2><p>${line}</p><div class="cards"><div><p>${label}</p><b>highlow.bike</b></div></div></section>`;

// `slides` maps the class of each section to the file to write. `last` has the words of the red page.
export async function makeCards({ site, slides, last }) {
  await withPage({ url: site, width: WIDE, height: HIGH, scale: 2, ready: "document.readyState === 'complete'" }, async ({ page, run }) => {
    await run(`document.head.insertAdjacentHTML('beforeend', ${JSON.stringify(`<style>${css}</style>`)})`);
    await run(`document.querySelector('main').insertAdjacentHTML('beforeend', ${JSON.stringify(next(last))})`);
    for (const [name, file] of Object.entries(slides)) {
      const problem = await run(`(async () => {
        document.querySelector('.slide')?.classList.remove('slide');
        const s = document.querySelector('section.${name}');
        s.classList.add('slide');
        scrollTo(0, 0);
        await document.fonts.ready;
        if (![...document.fonts].some((f) => f.family.includes('Caprasimo') && f.status === 'loaded')) return 'the fonts did not load';
        const box = s.getBoundingClientRect(), pad = 30;
        const out = [...s.querySelectorAll('h2, p, .bars > div, .cards > div, .cards b')].filter((e) => {
          const r = e.getBoundingClientRect();
          return r.width && (r.top < box.top + pad || r.bottom > box.bottom - pad || r.right > box.right - pad || e.scrollWidth > e.clientWidth + 1);
        });
        return out.length ? 'this does not fit: ' + out[0].textContent : '';
      })()`);
      if (problem) throw new Error(`${name}: ${problem}`);
      const { data } = await page('Page.captureScreenshot', { format: 'jpeg', quality: 90, clip: { x: 0, y: 0, width: WIDE, height: HIGH, scale: 1 } });
      writeFileSync(file, Buffer.from(data, 'base64'));
      console.log(file);
    }
  });
}
