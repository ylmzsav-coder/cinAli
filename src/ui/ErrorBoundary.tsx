import { Component, type ReactNode } from "react";
import { reportError } from "../crash";
import { t } from "../i18n";

/**
 * Ekran çizilirken hata olursa beyaz ekran yerine kısa bir uyarı ve "Yeniden başlat" düğmesi gösterir,
 * hatayı da hata bildirimine yollar (kullanıcının isteği, 24.12.2026).
 */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: unknown) {
    reportError(error, "render");
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="page crash-screen" role="alert">
        <p className="crash-title">😕 {t("crashTitle")}</p>
        <p className="muted">{t("crashHint")}</p>
        <button type="button" className="primary big" onClick={() => location.reload()}>{t("crashRestart")}</button>
      </div>
    );
  }
}
