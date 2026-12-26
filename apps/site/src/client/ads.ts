declare global {
  interface Window {
    adsbygoogle?: object[];
  }
}

/** Asks for one ad per place. The queue also works when Google's script loads later or never. */
export function setUpAds() {
  document.querySelectorAll("ins.adsbygoogle").forEach(() => {
    (window.adsbygoogle ??= []).push({});
  });
}
