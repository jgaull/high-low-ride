// The animated first page of the Instagram post. Cloudflare can't make videos, so GitHub does: see
// .github/workflows/video.yml.
const REPO = 'jgaull/high-low-ride';

export const videoUrl = (date) => `https://github.com/${REPO}/releases/download/instagram/${date}.mp4`;

// Starts the job that makes it, which takes a few minutes.
export async function startVideo(env, date) {
  const r = await fetch(`https://api.github.com/repos/${REPO}/actions/workflows/video.yml/dispatches`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.GITHUB_TOKEN}`, Accept: 'application/vnd.github+json', 'User-Agent': 'high-low-ride' },
    body: JSON.stringify({ ref: 'main', inputs: { date } }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!r.ok) throw new Error(`GitHub wouldn't start the video: ${r.status}`);
}

// Whether the finished file is there. GitHub only lists a file once all of it has been uploaded.
export async function videoReady(date) {
  const r = await fetch(videoUrl(date), { method: 'HEAD', signal: AbortSignal.timeout(15_000) });
  return r.ok;
}
