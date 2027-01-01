// Writes the ride's date on the Instagram picture, like "Thursday, December 31st, 2026".
{
  const iso = new URLSearchParams(location.search).get('date') ?? '';
  const day = new Date(`${iso}T12:00:00Z`);
  // A bad date, or a font that won't load, leaves the page without data-ready, so no picture is taken of it.
  if (/^\d{4}-\d\d-\d\d$/.test(iso) && !Number.isNaN(day.getTime())) {
    const part = (options) => day.toLocaleDateString('en-US', { timeZone: 'UTC', ...options });
    const n = day.getUTCDate();
    const suffix = { one: 'st', two: 'nd', few: 'rd', other: 'th' }[new Intl.PluralRules('en-US', { type: 'ordinal' }).select(n)];
    document.getElementById('date').textContent = `${part({ weekday: 'long' })}, ${part({ month: 'long' })} ${n}${suffix}, ${day.getUTCFullYear()}`;
    Promise.all([document.fonts.load('48px Caprasimo'), document.fonts.load('700 42px Figtree')]).then((fonts) => {
      if (fonts.every((f) => f.length)) document.body.dataset.ready = '';
    });
  }
}
