// App Store and Google Play buttons. Until the apps are live, the links are
// unset and the buttons say "coming soon".
const APP_STORE = process.env.NEXT_PUBLIC_APP_STORE_URL;
const PLAY_STORE = process.env.NEXT_PUBLIC_PLAY_STORE_URL;

function StoreButton({ href, store, cta }: { href?: string; store: string; cta: string }) {
  const base = "flex min-h-14 flex-1 items-center justify-center rounded-xl px-5 text-base font-semibold";
  return href ? (
    <a href={href} className={`${base} bg-slate-900 text-white hover:bg-slate-800`}>
      {cta}
    </a>
  ) : (
    <span className={`${base} border border-slate-300 bg-white text-slate-600`} aria-disabled="true">
      {store}: coming soon
    </span>
  );
}

export function DownloadButtons() {
  return (
    <div className="flex flex-col gap-3 sm:flex-row">
      <StoreButton href={APP_STORE} store="App Store" cta="Download on the App Store" />
      <StoreButton href={PLAY_STORE} store="Google Play" cta="Get it on Google Play" />
    </div>
  );
}
