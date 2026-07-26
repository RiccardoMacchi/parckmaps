/**
 * Fix viewport per iOS (Safari e PWA installata).
 *
 * Quando la tastiera si apre, iOS ridimensiona/trasla il viewport per
 * mostrare l'input; alla chiusura spesso NON lo ripristina: il layout
 * viewport resta "incastrato" all'altezza ridotta e il documento (o i
 * contenitori con overflow hidden) restano scrollati. Risultato: l'app
 * appare schiacciata, con una striscia vuota sotto la bottom nav.
 *
 * Rimedio: l'altezza reale visibile arriva sempre dal visualViewport (unica
 * fonte affidabile su iOS) e viene esposta come --app-height, usata da
 * .app-shell al posto di 100dvh. Alla chiusura della tastiera si azzera
 * anche ogni scroll residuo lasciato dal sistema.
 */
export function installViewportFix(): void {
  const vv = window.visualViewport;

  const syncHeight = () => {
    // Durante il pinch-zoom vv.height si riduce: non è la tastiera,
    // il layout non va toccato.
    if (vv && vv.scale !== 1) return;
    const h = Math.round(vv?.height ?? window.innerHeight);
    document.documentElement.style.setProperty('--app-height', `${h}px`);
  };

  const resetScroll = () => {
    // iOS può lasciare scrollati sia il documento sia contenitori con
    // overflow hidden (root/shell): vanno riazzerati tutti.
    window.scrollTo(0, 0);
    const containers = [
      document.documentElement,
      document.body,
      document.getElementById('root'),
      document.querySelector<HTMLElement>('.app-shell'),
    ];
    for (const el of containers) {
      if (el && el.scrollTop !== 0) el.scrollTop = 0;
    }
  };

  // Tastiera chiusa = visual viewport tornato a piena altezza.
  const keyboardClosed = () => !vv || vv.height >= window.innerHeight - 1;

  const onViewportChange = () => {
    syncHeight();
    if (keyboardClosed()) resetScroll();
  };

  // Rete di sicurezza: su alcune versioni di iOS il resize del visual
  // viewport non scatta alla chiusura; il blur dell'input sì.
  const onFocusOut = (e: FocusEvent) => {
    const el = e.target as HTMLElement | null;
    if (!el || !/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)) return;
    window.setTimeout(() => {
      if (keyboardClosed()) {
        syncHeight();
        resetScroll();
      }
    }, 250);
  };

  vv?.addEventListener('resize', onViewportChange);
  window.addEventListener('orientationchange', () => {
    // L'altezza si stabilizza qualche frame dopo la rotazione.
    window.setTimeout(onViewportChange, 120);
  });
  window.addEventListener('focusout', onFocusOut);

  syncHeight();
}
